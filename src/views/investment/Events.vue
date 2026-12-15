<!--
 * 关注事件列表
 * 展示用户关注的事件及 AI 影响评估结果
-->
<template>
  <ListPage title="关注事件">
    <template #toolbar>
      <el-button type="primary" plain size="small" @click="importVisible = true">批量导入</el-button>
      <el-button type="primary" size="small" @click="openCreate">新增事件</el-button>
    </template>

    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <template #table>
      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        stripe
        show-actions
        :action-width="300"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-title="{ row }">
          <el-tooltip
            v-if="row.title"
            :content="row.content || row.title"
            placement="top"
            :show-after="400"
          >
            <span class="title-cell">{{ row.title }}</span>
          </el-tooltip>
          <span v-else>-</span>
          <el-tag v-if="row.analysisStale" size="small" type="warning" effect="plain" class="stale-tag">
            原文已变更
          </el-tag>
        </template>
        <template #col-factStatus="{ row }">
          <el-tag size="small" :type="factStatusTagType(row.factStatus)">{{ factStatusLabel(row.factStatus) }}</el-tag>
        </template>
        <template #col-impact="{ row }">
          <el-tag size="small" :type="impactDirectionTagType(row.impactDirection)">
            {{ impactDirectionLabel(row.impactDirection) }}
          </el-tag>
          <el-tag size="small" :type="impactStrengthTagType(row.impactStrength)" effect="plain" class="impact-strength-tag">
            {{ impactStrengthLabel(row.impactStrength) }}
          </el-tag>
        </template>
        <template #col-impactPeriod="{ row }">
          {{ formatImpactPeriod(row.impactStartDate, row.impactEndDate, row.longTerm) }}
        </template>
        <template #col-sectors="{ row }">
          <template v-if="row.sectors?.length">
            <el-tag
              v-for="s in row.sectors.slice(0, 2)"
              :key="`${row.id}-${s.sectorCode || s.sectorName}`"
              size="small"
              effect="plain"
              class="stock-tag"
            >
              {{ s.sectorName }}
            </el-tag>
            <el-tooltip
              v-if="row.sectors.length > 2"
              :content="row.sectors.map((s: any) => s.sectorName).join('、')"
              placement="top"
              :show-after="400"
            >
              <el-tag size="small" type="info" effect="plain">+{{ row.sectors.length - 2 }}</el-tag>
            </el-tooltip>
          </template>
          <span v-else>-</span>
        </template>
        <template #col-occurredAt="{ row }">
          {{ formatDateTime(row.occurredAt) }}
        </template>
        <template #col-followedAt="{ row }">
          {{ formatDateTime(row.followedAt) }}
        </template>
        <template #col-followExpireAt="{ row }">
          <el-tag size="small" :type="followExpireCell(row).tagType as any">
            {{ followExpireCell(row).text }}
          </el-tag>
        </template>
        <template #col-level="{ row }">
          <el-tag size="small" :type="levelTagType(row.level)">{{ levelLabel(row.level) }}</el-tag>
        </template>
        <template #col-status="{ row }">
          <el-tag size="small" :type="statusTagType(row.status)">{{ statusLabel(row.status) }}</el-tag>
        </template>
        <template #col-aiEvalStatus="{ row }">
          <el-tag size="small" :type="aiEvalTagType(row.aiEvalStatus)">
            <span v-if="row.aiEvalStatus === 'AI_RUNNING'" class="eval-running">
              <el-icon class="is-loading"><Loading /></el-icon>
            </span>
            {{ aiEvalLabel(row.aiEvalStatus) }}
          </el-tag>
        </template>
        <template #col-aiSuggest="{ row }">
          <el-tooltip v-if="row.aiSuggest" :content="row.aiSuggest" placement="top" :show-after="400">
            <span class="suggest-cell">{{ row.aiSuggest }}</span>
          </el-tooltip>
          <span v-else>-</span>
        </template>
        <template #col-stocks="{ row }">
          <template v-if="row.stocks?.length">
            <el-tag
              v-for="(s, i) in row.stocks.slice(0, 3)"
              :key="`${row.id}-${s.id}`"
              size="small"
              effect="plain"
              class="stock-tag"
            >
              {{ s.stockName || s.stockCode }}
            </el-tag>
            <el-tooltip
              v-if="row.stocks.length > 3"
              :content="stockNamesText(row.stocks)"
              placement="top"
              :show-after="400"
            >
              <el-tag size="small" type="info" effect="plain">+{{ row.stocks.length - 3 }}</el-tag>
            </el-tooltip>
          </template>
          <span v-else>-</span>
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleView(row)">查看</el-button>
          <el-button size="small" type="primary" link @click="handleEdit(row)">编辑</el-button>
          <!-- 是否关注：复用 status，不关注(IGNORED) ↔ 关注(FOLLOWING) -->
          <el-button
            v-if="row.status === 'IGNORED'"
            size="small"
            type="success"
            link
            :loading="togglingId === row.id"
            @click="handleToggleFollow(row)"
          >
            关注
          </el-button>
          <el-button
            v-else
            size="small"
            type="info"
            link
            :loading="togglingId === row.id"
            @click="handleToggleFollow(row)"
          >
            不再关注
          </el-button>
          <el-button
            size="small"
            type="warning"
            link
            :disabled="row.aiEvalStatus === 'AI_RUNNING'"
            :loading="reevaluatingId === row.id"
            @click="handleReEval(row)"
          >
            重新评估
          </el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>
  </ListPage>

  <EventFormDialog
    v-model="formVisible"
    :is-edit="formIsEdit"
    :event="formTarget"
    @saved="handleFormSaved"
  />

  <EventBatchImportDialog v-model="importVisible" @imported="handleFormSaved" />

  <EventDetailDrawer v-model="detailVisible" :event="detailTarget" @updated="handleDrawerUpdated" />

  <EventFollowExpireDialog v-model="expireVisible" :events="expiredList" @refreshed="fetchList" />

  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentEvents' })

import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Loading } from '@element-plus/icons-vue'
import { ListPage, SearchBar, BaseTable, ConfirmDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import EventFormDialog from '@/components/investment/EventFormDialog.vue'
import EventBatchImportDialog from '@/components/investment/EventBatchImportDialog.vue'
import EventDetailDrawer from '@/components/investment/EventDetailDrawer.vue'
import EventFollowExpireDialog from '@/components/investment/EventFollowExpireDialog.vue'
import {
  getInvestmentEvents,
  getInvestmentEvent,
  deleteInvestmentEvent,
  runInvestmentEventAiEval,
  updateInvestmentEvent,
} from '@/api/investmentEvent'
import type { InvestmentEvent } from '@/types'
import { formatDateTime } from '@/utils/format'
import {
  levelLabel,
  levelTagType,
  statusLabel,
  statusTagType,
  aiEvalLabel,
  aiEvalTagType,
  isFollowExpired,
  followExpireCell,
  factStatusLabel,
  factStatusTagType,
  impactDirectionLabel,
  impactDirectionTagType,
  impactStrengthLabel,
  impactStrengthTagType,
  formatImpactPeriod,
} from '@/utils/investmentEvent'

const loading = ref(false)
const list = ref<InvestmentEvent[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const reevaluatingId = ref<number | null>(null)

const filters = reactive({
  keyword: '',
  status: '',
  level: '',
  aiEvalStatus: '',
  factStatus: '',
  impactDirection: '',
  sector: '',
  effectiveDate: '',
})

const searchFields: FieldConfig[] = [
  { prop: 'keyword', label: '事件', type: 'input', width: '180px', placeholder: '标题或内容关键词' },
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    width: '120px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '关注', value: 'FOLLOWING' },
      { label: '紧急', value: 'URGENT' },
      { label: '不关注', value: 'IGNORED' },
      { label: '押后', value: 'DEFERRED' },
    ],
  },
  {
    prop: 'level',
    label: '等级',
    type: 'select',
    width: '100px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '高', value: 'HIGH' },
      { label: '中', value: 'MEDIUM' },
      { label: '低', value: 'LOW' },
    ],
  },
  {
    prop: 'aiEvalStatus',
    label: 'AI评估',
    type: 'select',
    width: '120px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '待评估', value: 'PENDING' },
      { label: '正在评估', value: 'AI_RUNNING' },
      { label: '已评估', value: 'AI_DONE' },
      { label: '部分完成', value: 'AI_PARTIAL' },
      { label: '评估失败', value: 'AI_ERROR' },
    ],
  },
  {
    prop: 'factStatus',
    label: '核验',
    type: 'select',
    width: '120px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '已证实', value: 'VERIFIED' },
      { label: '部分证实', value: 'PARTIALLY_VERIFIED' },
      { label: '已证伪', value: 'REFUTED' },
      { label: '存在争议', value: 'DISPUTED' },
      { label: '无法证实', value: 'UNVERIFIABLE' },
      { label: '未核验', value: 'NOT_CHECKED' },
    ],
  },
  {
    prop: 'impactDirection',
    label: '影响方向',
    type: 'select',
    width: '110px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '利好', value: 'POSITIVE' },
      { label: '利空', value: 'NEGATIVE' },
      { label: '中性', value: 'NEUTRAL' },
      { label: '分化', value: 'MIXED' },
      { label: '未明确', value: 'UNKNOWN' },
    ],
  },
  { prop: 'sector', label: '板块', type: 'input', width: '140px', placeholder: '板块名称/代码' },
  { prop: 'effectiveDate', label: '有效日期', type: 'date', width: '150px', valueFormat: 'YYYY-MM-DD' },
]

const columns: ColumnConfig[] = [
  { prop: 'id', label: 'ID', width: 72 },
  { prop: 'title', label: '事件', minWidth: 180 },
  { prop: 'factStatus', label: '核验', width: 96 },
  { prop: 'impact', label: '影响', width: 130 },
  { prop: 'impactPeriod', label: '影响有效期', width: 150 },
  { prop: 'sectors', label: '涉及板块', minWidth: 140 },
  { prop: 'occurredAt', label: '发生时间', width: 150 },
  { prop: 'followedAt', label: '关注时间', width: 150 },
  { prop: 'followExpireAt', label: '持续关注', width: 110 },
  { prop: 'level', label: '等级', width: 80 },
  { prop: 'status', label: '状态', width: 88 },
  { prop: 'aiEvalStatus', label: 'AI评估状态', width: 120 },
  { prop: 'aiSuggest', label: 'AI摘要', minWidth: 200 },
  { prop: 'stocks', label: '关联股票', minWidth: 140 },
]

const hasRunningEval = computed(() => list.value.some((item) => item.aiEvalStatus === 'AI_RUNNING'))

let pollTimer: ReturnType<typeof setInterval> | null = null

function startPolling() {
  stopPolling()
  if (!hasRunningEval.value) return
  pollTimer = setInterval(() => {
    fetchList({ silent: true })
  }, 3000)
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function fetchList(options?: { silent?: boolean }) {
  if (!options?.silent) loading.value = true
  try {
    const res = await getInvestmentEvents({
      page: page.value,
      pageSize: pageSize.value,
      keyword: filters.keyword || undefined,
      status: (filters.status || undefined) as InvestmentEvent['status'] | undefined,
      level: (filters.level || undefined) as InvestmentEvent['level'] | undefined,
      aiEvalStatus: (filters.aiEvalStatus || undefined) as InvestmentEvent['aiEvalStatus'] | undefined,
      factStatus: (filters.factStatus || undefined) as any,
      impactDirection: (filters.impactDirection || undefined) as any,
      sector: filters.sector || undefined,
      effectiveDate: filters.effectiveDate || undefined,
    })
    const data = res.data
    list.value = data?.list || []
    total.value = data?.total || 0
    if (hasRunningEval.value) {
      startPolling()
    } else {
      stopPolling()
    }
    // 进页面/刷新时检查当前页是否有到期事件，弹出延续提醒
    checkExpiredEvents()
  } catch {
    if (!options?.silent) {
      list.value = []
      total.value = 0
    }
  } finally {
    if (!options?.silent) loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  fetchList()
}

function handleReset() {
  filters.keyword = ''
  filters.status = ''
  filters.level = ''
  filters.aiEvalStatus = ''
  filters.factStatus = ''
  filters.impactDirection = ''
  filters.sector = ''
  filters.effectiveDate = ''
  page.value = 1
  fetchList()
}

function handlePageChange(p: number) {
  page.value = p
  fetchList()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  fetchList()
}

/** 关注到期提醒弹窗 */
const expireVisible = ref(false)
const expiredList = ref<InvestmentEvent[]>([])

/** 检查当前页是否有关注到期的事件，有则弹窗提醒 */
function checkExpiredEvents() {
  expiredList.value = list.value.filter(isFollowExpired)
  if (expiredList.value.length > 0) expireVisible.value = true
}

/** 是否关注切换（复用 status：不关注 IGNORED ↔ 关注 FOLLOWING） */
const togglingId = ref<number | null>(null)

async function handleToggleFollow(row: InvestmentEvent) {
  togglingId.value = row.id
  try {
    const nextStatus = row.status === 'IGNORED' ? 'FOLLOWING' : 'IGNORED'
    await updateInvestmentEvent(row.id, { status: nextStatus })
    ElMessage.success(nextStatus === 'IGNORED' ? '已切换为不关注' : '已恢复关注')
    await fetchList()
  } catch {
    /* 拦截器已提示 */
  } finally {
    togglingId.value = null
  }
}

const formVisible = ref(false)
const formIsEdit = ref(false)
const formTarget = ref<InvestmentEvent | null>(null)
const importVisible = ref(false)

function openCreate() {
  formIsEdit.value = false
  formTarget.value = null
  formVisible.value = true
}

function handleEdit(row: InvestmentEvent) {
  formIsEdit.value = true
  formTarget.value = row
  formVisible.value = true
}

function handleFormSaved() {
  fetchList()
}

const detailVisible = ref(false)
const detailTarget = ref<InvestmentEvent | null>(null)

function handleView(row: InvestmentEvent) {
  detailTarget.value = row
  detailVisible.value = true
}

/** 详情抽屉内「从受影响股票加入」等操作后刷新列表与详情目标 */
async function handleDrawerUpdated() {
  await fetchList()
  if (detailTarget.value?.id) {
    try {
      const res = await getInvestmentEvent(detailTarget.value.id)
      if (res.data) detailTarget.value = res.data
    } catch {
      /* 忽略详情刷新失败 */
    }
  }
}

/** 关联股票名称文本（列表「+N」tooltip 展示用） */
function stockNamesText(stocks: any[]): string {
  return (stocks || []).map((s) => s?.stockName || s?.stockCode).join('、')
}

async function handleReEval(row: InvestmentEvent) {
  if (row.aiEvalStatus === 'AI_RUNNING') return
  reevaluatingId.value = row.id
  try {
    await runInvestmentEventAiEval(row.id)
    ElMessage.success('AI 评估已启动')
    await fetchList()
  } catch {
    /* 拦截器已提示 */
  } finally {
    reevaluatingId.value = null
  }
}

const deleteDialogVisible = ref(false)
const deleteTarget = ref<InvestmentEvent | null>(null)
const deleteMessage = computed(() => {
  const row = deleteTarget.value
  if (!row) return '确认删除该关注事件？'
  return `确认删除事件「${row.title}」？`
})

function handleDelete(row: InvestmentEvent) {
  deleteTarget.value = row
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  const row = deleteTarget.value
  if (!row) return
  try {
    await deleteInvestmentEvent(row.id)
    ElMessage.success('已删除')
    await fetchList()
  } catch {
    /* 拦截器已提示 */
  } finally {
    deleteDialogVisible.value = false
    deleteTarget.value = null
  }
}

onMounted(() => {
  fetchList()
})

onUnmounted(() => {
  stopPolling()
})
</script>

<style scoped>
.title-cell,
.suggest-cell {
  display: inline-block;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

.eval-running {
  margin-right: 4px;
  vertical-align: middle;
}

.stock-tag {
  margin-right: 4px;
}

.stale-tag {
  margin-left: 4px;
}

.impact-strength-tag {
  margin-left: 4px;
}
</style>
