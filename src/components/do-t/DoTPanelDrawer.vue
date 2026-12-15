<!--
 * 日内做T 抽屉（640px）
 * 结构：方向切换 → 收益条 → 表单（首腿创建/编辑 或 第二腿）→ 今日/未完成/历史记录列表
 * 状态机与后端一致：仅 OPEN/PARTIAL 可登记第二腿、编辑、结束；FILLED/ABANDONED 只读。
-->
<template>
  <el-drawer
    v-model="visible"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
    destroy-on-close
  >
    <template #header>
      <div class="dot-drawer__header">
        <span class="dot-drawer__title">日内做T</span>
        <span class="dot-drawer__stock">{{ stockName || '-' }} {{ stockCode }}</span>
      </div>
    </template>

    <div v-if="!stockCode" class="dot-drawer__empty">请从持仓看板或持仓详情页的「做T」入口打开。</div>

    <template v-else>
      <section class="dot-drawer__section">
        <DoTDirectionSwitch v-model="directionRef" :disabled="modeRef !== 'create'" />
      </section>

      <DoTProfitBar v-if="displayRecord" :record="displayRecord" />

      <section class="dot-drawer__form-head">
        <span class="dot-drawer__form-title">{{ formTitle }}</span>
        <el-button v-if="modeRef !== 'create'" size="small" link type="primary" @click="resetCreate">
          新建首腿
        </el-button>
      </section>

      <template v-if="modeRef === 'create' || modeRef === 'edit'">
        <DoTOpenLegForm
          :key="'open-' + formKeyRef"
          :direction="formDirection"
          :stock-code="stockCode"
          :stock-name="stockName"
          :record="modeRef === 'edit' ? selectedRecord : null"
          :loading="submittingRef"
          @submit="handleOpenSubmit"
          @cancel="handleCancel"
        />
      </template>
      <template v-else-if="modeRef === 'close' && selectedRecord">
        <DoTCloseLegForm
          :key="'close-' + selectedRecord.id + '-' + selectedRecord.closeQty"
          :record="selectedRecord"
          :loading="submittingRef"
          @submit="handleFillSubmit"
          @cancel="handleCancel"
        />
      </template>

      <el-tabs v-model="tabRef" class="dot-drawer__tabs">
        <el-tab-pane label="今日" name="today" />
        <el-tab-pane label="未完成" name="active" />
        <el-tab-pane label="历史" name="history" />
      </el-tabs>

      <DoTRecordList
        :records="visibleRecords"
        :loading="loadingRef"
        @select="handleSelect"
        @fill="handleSelect"
        @edit="handleEdit"
        @close="handleCloseRecord"
        @remove="handleRemove"
      />

      <div class="dot-drawer__footer">
        P0 暂未接入实时行情：现价 / 浮动盈亏显示「-」；不亏价与目标价均由后端按费率精确计算。
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTPanelDrawer' })

import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { nowBeijing as dayjs } from '@/utils/dayjs'
import DoTDirectionSwitch from './DoTDirectionSwitch.vue'
import DoTOpenLegForm from './DoTOpenLegForm.vue'
import DoTCloseLegForm from './DoTCloseLegForm.vue'
import DoTProfitBar from './DoTProfitBar.vue'
import DoTRecordList from './DoTRecordList.vue'
import { useDoTRecords } from '@/composables/useDoTRecords'
import { isActiveStatus } from '@/constants/doT'
import type { DoTAddFillPayload, DoTCreatePayload, DoTDirection, DoTRecord } from '@/types/doT'

type DrawerMode = 'create' | 'edit' | 'close' | 'view'

const props = withDefaults(defineProps<{
  modelValue: boolean
  stockCode?: string
  stockName?: string
  defaultDirection?: DoTDirection
  /** 列表页行内「登记第二腿」时直接聚焦到该记录并进入回补表单 */
  focusRecordId?: number | null
}>(), { stockCode: '', stockName: '', defaultDirection: 'SELL_FIRST', focusRecordId: null })

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  changed: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const {
  loadingRef,
  recordsRef,
  loadList,
  loadDetail,
  createRecord,
  updateRecord,
  addFill,
  closeRecord,
  removeRecord,
} = useDoTRecords()

const directionRef = ref<DoTDirection>(props.defaultDirection)
const tabRef = ref<'today' | 'active' | 'history'>('today')
const modeRef = ref<DrawerMode>('create')
const selectedRef = ref<DoTRecord | null>(null)
const resultRef = ref<DoTRecord | null>(null)
const submittingRef = ref(false)
const formKeyRef = ref(0)
/** 聚焦记录切换页签时抑制 watch(tabRef) 的重复加载 */
const suppressTabReloadRef = ref(false)

const displayRecord = computed(() => resultRef.value ?? selectedRef.value)
/** 模板内使用的选中记录（script setup 中模板无法直接拿到 ref 变量名） */
const selectedRecord = computed(() => selectedRef.value)
const formDirection = computed<DoTDirection>(() =>
  modeRef.value === 'edit' || modeRef.value === 'close'
    ? (selectedRef.value?.direction ?? directionRef.value)
    : directionRef.value,
)
const formTitle = computed(() => {
  if (modeRef.value === 'edit') return '编辑首腿'
  if (modeRef.value === 'close') return selectedRef.value?.direction === 'BUY_FIRST' ? '登记回卖' : '登记回买'
  if (modeRef.value === 'view') return '记录详情'
  return `登记首腿（${directionRef.value === 'BUY_FIRST' ? '正T' : '反T'}）`
})
/** 未完成 = 不按日期过滤，再按 OPEN/PARTIAL 过滤 */
const visibleRecords = computed(() =>
  tabRef.value === 'active' ? recordsRef.value.filter((item) => isActiveStatus(item.status)) : recordsRef.value,
)

/** 拉取当前页签的记录（单股票维度条数有限，pageSize=100 足够） */
async function loadRecords() {
  if (!props.stockCode) return
  const today = dayjs().format('YYYY-MM-DD')
  const query = {
    stockCode: props.stockCode,
    pageSize: 100,
    sortField: 'openTime' as const,
    sortOrder: 'desc' as const,
    dateFrom: tabRef.value === 'today' ? today : undefined,
    dateTo: tabRef.value === 'history' ? dayjs().subtract(1, 'day').format('YYYY-MM-DD') : undefined,
  }
  await loadList(query)
}

/** 打开/换股时重置内部状态，避免串股或残留上一次提交结果 */
async function resetOnOpen() {
  directionRef.value = props.defaultDirection
  tabRef.value = 'today'
  modeRef.value = 'create'
  selectedRef.value = null
  resultRef.value = null
  formKeyRef.value += 1
  if (props.focusRecordId) await focusRecord(props.focusRecordId)
  else await loadRecords()
}

/**
 * 聚焦指定记录（列表页行内「登记第二腿」入口）：
 * 先取详情确认方向与日期，再切到能看到该记录的页签并进入回补表单。
 */
async function focusRecord(id: number) {
  const detail = await loadDetail(id)
  if (!detail) {
    await loadRecords()
    return
  }
  const record = detail.record
  directionRef.value = record.direction
  selectedRef.value = record
  resultRef.value = null
  modeRef.value = isActiveStatus(record.status) ? 'close' : 'view'
  formKeyRef.value += 1
  const nextTab: 'today' | 'active' | 'history' = record.tradeDate === dayjs().format('YYYY-MM-DD')
    ? 'today'
    : (isActiveStatus(record.status) ? 'active' : 'history')
  if (tabRef.value !== nextTab) {
    suppressTabReloadRef.value = true
    tabRef.value = nextTab
    await nextTick()
    suppressTabReloadRef.value = false
  }
  await loadRecords()
}

watch(() => props.modelValue, (open) => { if (open) resetOnOpen() })
watch(
  () => [props.stockCode, props.defaultDirection, props.focusRecordId],
  () => { if (props.modelValue) resetOnOpen() },
)
watch(tabRef, () => {
  if (props.modelValue && !suppressTabReloadRef.value) loadRecords()
})

function resetCreate() {
  modeRef.value = 'create'
  selectedRef.value = null
  resultRef.value = null
  formKeyRef.value += 1
}

function handleCancel() {
  if (modeRef.value === 'create') {
    resetCreate()
    return
  }
  modeRef.value = selectedRef.value && isActiveStatus(selectedRef.value.status) ? 'close' : 'view'
}

/** 变更成功后切到「能看到该记录」的页签：今日优先，历史日期落未完成/历史 */
async function focusAfterMutation(record: DoTRecord) {
  const today = dayjs().format('YYYY-MM-DD')
  const nextTab: 'today' | 'active' | 'history' = record.tradeDate === today
    ? 'today'
    : (isActiveStatus(record.status) ? 'active' : 'history')
  if (tabRef.value === nextTab) await loadRecords()
  else tabRef.value = nextTab // watch(tabRef) 会自动重新加载
}

/** 创建/编辑首腿（同一表单，按 mode 分流） */
async function handleOpenSubmit(payload: DoTCreatePayload) {
  submittingRef.value = true
  try {
    const targetId = modeRef.value === 'edit' ? selectedRef.value?.id : undefined
    const detail = targetId ? await updateRecord(targetId, payload) : await createRecord(payload)
    if (!detail) return
    resultRef.value = detail.record
    selectedRef.value = null
    modeRef.value = 'view'
    formKeyRef.value += 1
    emit('changed')
    await focusAfterMutation(detail.record)
  } finally {
    submittingRef.value = false
  }
}

/** 登记第二腿（分笔） */
async function handleFillSubmit(payload: DoTAddFillPayload) {
  if (!selectedRef.value) return
  submittingRef.value = true
  try {
    const detail = await addFill(selectedRef.value.id, payload)
    if (!detail) return
    resultRef.value = detail.record
    selectedRef.value = isActiveStatus(detail.record.status) ? detail.record : null
    modeRef.value = isActiveStatus(detail.record.status) ? 'close' : 'view'
    emit('changed')
    await focusAfterMutation(detail.record)
  } finally {
    submittingRef.value = false
  }
}

function handleSelect(record: DoTRecord) {
  selectedRef.value = record
  resultRef.value = null
  modeRef.value = isActiveStatus(record.status) ? 'close' : 'view'
}

function handleEdit(record: DoTRecord) {
  selectedRef.value = record
  resultRef.value = null
  modeRef.value = 'edit'
  formKeyRef.value += 1
}

/** 结束未完成记录（P0 仅 ABANDONED） */
async function handleCloseRecord(record: DoTRecord) {
  try {
    await ElMessageBox.confirm(
      `确定结束「${record.stockName} ${record.stockCode}」这条做T 记录吗？结束后不可再登记第二腿。`,
      '结束做T',
      { type: 'warning', confirmButtonText: '结束', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  const detail = await closeRecord(record.id)
  if (!detail) return
  ElMessage.success('已结束该做T 记录')
  resultRef.value = detail.record
  selectedRef.value = null
  modeRef.value = 'view'
  emit('changed')
  await focusAfterMutation(detail.record)
}

/** 软删除（保持与后端软删语义一致） */
async function handleRemove(record: DoTRecord) {
  try {
    await ElMessageBox.confirm(
      `确定删除「${record.stockName} ${record.stockCode}」的做T 记录吗？删除后列表与详情不可见。`,
      '删除做T 记录',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  if (!(await removeRecord(record.id))) return
  ElMessage.success('已删除')
  if (selectedRef.value?.id === record.id) resetCreate()
  emit('changed')
  await loadRecords()
}
</script>

<style scoped>
.dot-drawer__header { display: flex; align-items: baseline; gap: 8px; }
.dot-drawer__title { font-size: 16px; font-weight: 600; }
.dot-drawer__stock { font-size: 13px; color: var(--text-secondary); }
.dot-drawer__empty { padding: 24px; text-align: center; color: var(--text-tertiary); }
.dot-drawer__section { margin-bottom: 8px; }
.dot-drawer__form-head { display: flex; align-items: center; justify-content: space-between; margin: 8px 0 6px; }
.dot-drawer__form-title { font-size: 13px; font-weight: 600; }
.dot-drawer__tabs { margin-top: 8px; }
.dot-drawer__footer { margin-top: 6px; font-size: 12px; color: var(--text-tertiary); }
</style>
