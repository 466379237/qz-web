<!--
 * ConditionOrderRow 条件单行
 * 按状态字段矩阵（待成交/部分成交/已成交/已撤销）控制字段显隐与强弱；
 * 触发详情复用 doTEntry 的 formatDoTTriggerDetail，避免与类型 tag 文案重复。
-->
<template>
  <div class="co-row" :class="rowClass">
    <div class="co-row__main">
      <div class="co-row__line1">
        <el-tag size="small" :type="typeTagType" effect="light">{{ typeText }}</el-tag>
        <el-tag size="small" :type="statusTagType" effect="plain">{{ statusLabel }}</el-tag>
        <span class="co-row__summary" :class="summaryClass">{{ summaryText || '—' }}</span>
        <span class="co-row__remaining">剩余 {{ vm.remainingQty }} 股</span>
      </div>

      <div class="co-row__line2">
        <span class="co-row__qty" :class="qtyClass">已成交 {{ vm.executedQty }} / 计划 {{ vm.planQty }} 股</span>
        <span v-if="vm.anomaly" class="co-row__anomaly">数量异常</span>
        <span v-if="showValid" class="co-row__valid" :class="validClass">
          至 {{ validShort }}
          <el-tag
            v-if="vm.expireLevel !== 'none'"
            size="small"
            :type="expireTagType"
            effect="dark"
            class="co-row__valid-badge"
          >{{ expireLabel }}</el-tag>
        </span>
      </div>
    </div>

    <div v-if="hasActions" class="co-row__actions">
      <el-button
        v-if="primaryAction"
        size="small"
        text
        :type="primaryAction.type"
        :loading="primaryAction.loading"
        @click="runAction(primaryAction.command)"
      >{{ primaryAction.label }}</el-button>
      <el-dropdown trigger="click" @command="runAction">
        <el-button size="small" text>更多</el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item v-for="action in moreActions" :key="action.command" :command="action.command">
              {{ action.label }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatDoTTriggerDetail } from '@/constants/doTEntry'
import { CONDITION_BUCKET_META, type ConditionOrderVM } from '../composables/useConditionOrders'

defineOptions({ name: 'ConditionOrderRow' })

const props = defineProps<{
  vm: ConditionOrderVM
  deleting?: boolean
  converting?: boolean
  extending?: boolean
}>()

const emit = defineEmits<{ delete: [id: number]; convert: [id: number]; extend: [id: number] }>()

const summaryText = computed(() => formatDoTTriggerDetail(props.vm.record))

const statusLabel = computed(() => CONDITION_BUCKET_META[props.vm.bucket].label)
const statusTagType = computed(() => CONDITION_BUCKET_META[props.vm.bucket].tagType)

/** 类型 tag 颜色：不同类型一眼可辨；历史「上涨卖出」灰显 */
const typeTagType = computed(() => {
  if (props.vm.isLegacy) return 'info'
  switch (props.vm.mode) {
    case 'GRID': return 'primary'
    case 'TP_SL': return 'warning'
    case 'PULLBACK_SELL': return 'danger'
    case 'DIP_BUY': return 'success'
    default: return 'info'
  }
})
const typeText = computed(() => (props.vm.isLegacy ? `${props.vm.typeLabel}（已下线）` : props.vm.typeLabel))

type RowActionCommand = 'extend' | 'convert' | 'delete'
interface RowAction {
  command: RowActionCommand
  label: string
  type: 'primary' | 'danger'
  loading: boolean
}

const showValid = computed(() => props.vm.bucket !== 'cancelled' && !!props.vm.validUntil)
const validShort = computed(() => String(props.vm.validUntil || '').slice(5))
const expireTagType = computed(() => (props.vm.expireLevel === 'soon1' ? 'danger' : 'warning'))
const expireLabel = computed(() => (props.vm.expireLevel === 'soon1' ? '临期' : '2日内'))

const showDelete = computed(() => props.vm.bucket === 'pending' || props.vm.bucket === 'partial')

/** 延期 = 把有效期往后推；已结束/已撤销、本来没有有效期的都不给入口 */
const showExtend = computed(() => showDelete.value && !!props.vm.validUntil)

/** 转换 = 把这笔未完成的做T数并入基数；已成交/已撤销、剩余为 0、已转过的都没得转 */
const showConvert = computed(() => (
  showDelete.value && props.vm.remainingQty > 0 && !props.vm.converted
))

const actionLoading = computed(() => props.deleting || props.converting || props.extending)
const extendAction = computed<RowAction>(() => ({ command: 'extend', label: '延期', type: 'primary', loading: !!props.extending }))
const convertAction = computed<RowAction>(() => ({ command: 'convert', label: '转换', type: 'primary', loading: !!props.converting }))
const deleteAction = computed<RowAction>(() => ({ command: 'delete', label: '删除', type: 'danger', loading: !!props.deleting }))

/** 一行只保留一个主操作，其余操作收进更多菜单。 */
const primaryAction = computed<RowAction | null>(() => {
  if (showExtend.value) return extendAction.value
  if (showConvert.value) return convertAction.value
  return null
})
const moreActions = computed<RowAction[]>(() => {
  const actions: RowAction[] = []
  if (showConvert.value && primaryAction.value?.command !== 'convert') actions.push(convertAction.value)
  if (showDelete.value) actions.push(deleteAction.value)
  return actions
})
const hasActions = computed(() => !!primaryAction.value || moreActions.value.length > 0)

function runAction(command: RowActionCommand) {
  if (actionLoading.value) return
  if (command === 'extend') emit('extend', props.vm.record.id)
  if (command === 'convert') emit('convert', props.vm.record.id)
  if (command === 'delete') emit('delete', props.vm.record.id)
}

/** 行样式：按状态弱化 + 异常高亮（叠加） */
const rowClass = computed(() => [
  `co-row--${props.vm.bucket}`,
  { 'co-row--legacy': props.vm.isLegacy, 'co-row--anomaly': props.vm.anomaly },
])

const summaryClass = computed(() => `co-row__summary--${props.vm.bucket}`)
const qtyClass = computed(() => `co-row__qty--${props.vm.bucket}`)
const validClass = computed(() => [
  `co-row__valid--${props.vm.bucket}`,
  { 'co-row__valid--soon1': props.vm.expireLevel === 'soon1', 'co-row__valid--soon2': props.vm.expireLevel === 'soon2' },
])
</script>

<style scoped>
.co-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  margin-bottom: 6px;
  border: 1px solid var(--border-lighter, #ebeef5);
  border-radius: 4px;
  background: #fff;
}
.co-row__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.co-row__line1 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.co-row__line2 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.co-row__summary {
  flex: 1;
  min-width: 180px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-primary, #303133);
}
.co-row__summary--pending { font-weight: 600; color: var(--text-primary, #303133); }
.co-row__summary--partial { color: var(--text-primary, #303133); }
.co-row__summary--filled { color: var(--text-secondary, #909399); }
.co-row__summary--cancelled { color: var(--text-placeholder, #c0c4cc); }
.co-row__remaining {
  flex-shrink: 0;
  color: var(--text-primary, #303133);
  font-size: 12px;
  font-weight: 600;
}
.co-row__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.co-row__anomaly {
  color: var(--el-color-danger, #f56c6c);
  font-size: 11px;
}

.co-row__qty { font-size: 12px; }
.co-row__qty--pending { color: var(--text-primary, #303133); font-weight: 600; }
.co-row__qty--partial { color: var(--text-primary, #303133); }
.co-row__qty--filled { color: var(--text-secondary, #909399); }
.co-row__qty--cancelled { color: var(--text-placeholder, #c0c4cc); }
.co-row__qty-done { color: var(--el-color-success, #67c23a); font-weight: 600; }
.co-row__qty-sep { color: var(--text-placeholder, #c0c4cc); margin: 0 1px; }
.co-row__qty-sub { color: var(--text-secondary, #909399); }
.co-row__qty-sub--muted { color: var(--text-placeholder, #c0c4cc); }

.co-row__bar {
  width: 80px;
  height: 4px;
  border-radius: 2px;
  background: var(--fill-color, #e4e7ed);
  overflow: hidden;
}
.co-row__bar-inner {
  height: 100%;
  background: var(--el-color-primary, #409eff);
}
.co-row__exec { color: var(--text-secondary, #909399); }
.co-row__valid { color: var(--text-secondary, #909399); }
.co-row__valid--pending { color: var(--text-primary, #303133); font-weight: 600; }
.co-row__valid--soon1 { color: var(--el-color-danger, #f56c6c); }
.co-row__valid--soon2 { color: var(--el-color-warning, #e6a23c); }
.co-row__valid-badge { margin-left: 4px; }

.co-row__anomaly-tag {
  font-size: 11px;
  color: var(--el-color-danger, #f56c6c);
}

/* 已成交：浅灰底 + 字弱化 */
.co-row--filled { background: var(--fill-color-lighter, #fafafa); }
/* 已撤销：灰底整体弱化 */
.co-row--cancelled {
  background: var(--fill-color-light, #f5f7fa);
  color: var(--text-placeholder, #c0c4cc);
}
.co-row--cancelled .co-row__line2 { color: var(--text-placeholder, #c0c4cc); }
/* 历史上涨卖出：进一步灰显 */
.co-row--legacy { opacity: 0.75; }
/* 异常：浅红底纹 + 左边框，与状态色叠加 */
.co-row--anomaly {
  background: var(--el-color-danger-light-9, #fef0f0);
  border-left: 3px solid var(--el-color-danger, #f56c6c);
}
</style>
