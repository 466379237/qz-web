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
        <el-tag v-if="vm.converted" size="small" type="info" effect="plain">已转基数</el-tag>
        <span v-if="vm.anomaly" class="co-row__anomaly-tag">数量异常</span>
        <span class="co-row__summary" :class="summaryClass">{{ summaryText || '—' }}</span>
      </div>

      <div class="co-row__line2">
        <span class="co-row__qty" :class="qtyClass">
          <template v-if="vm.bucket === 'partial'">
            <span class="co-row__qty-done">{{ vm.executedQty }}</span>
            <span class="co-row__qty-sep">/</span>
            <span>{{ vm.planQty }} 股</span>
          </template>
          <template v-else-if="vm.bucket === 'filled'">
            已成交 <span class="co-row__qty-done">{{ vm.executedQty }}</span> 股
            <span class="co-row__qty-sub">（计划 {{ vm.planQty }}）</span>
          </template>
          <template v-else>
            {{ vm.planQty }} 股
            <span class="co-row__qty-sub" :class="{ 'co-row__qty-sub--muted': vm.bucket === 'cancelled' }">
              · 已成交 {{ vm.executedQty }}
            </span>
          </template>
        </span>

        <div v-if="vm.bucket === 'partial'" class="co-row__bar" :title="`已成交 ${vm.executedQty}/${vm.planQty}`">
          <div class="co-row__bar-inner" :style="{ width: `${progressPct}%` }" />
        </div>

        <span v-if="showExecStatus" class="co-row__exec">{{ execStatusLabel }}</span>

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

    <el-button
      v-if="showConvert"
      size="small"
      text
      type="primary"
      :loading="converting"
      :title="`把这笔未完成的 ${vm.remainingQty} 股做T数并入基数`"
      @click="emit('convert', vm.record.id)"
    >转换</el-button>
    <el-button
      v-if="showDelete"
      size="small"
      text
      type="danger"
      :loading="deleting"
      @click="emit('delete', vm.record.id)"
    >删除</el-button>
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
}>()

const emit = defineEmits<{ delete: [id: number]; convert: [id: number] }>()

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

const progressPct = computed(() => {
  if (props.vm.planQty <= 0) return 0
  return Math.min(100, Math.round((props.vm.executedQty / props.vm.planQty) * 100))
})

const showExecStatus = computed(() => props.vm.bucket !== 'cancelled')
const execStatusLabel = computed(() => {
  switch (props.vm.bucket) {
    case 'partial': return '部分成交'
    case 'filled': return '全部成交'
    default: return '未成交'
  }
})

/** 已撤销不显示有效期；无有效期（训练结束前有效）也不显示 */
const showValid = computed(() => props.vm.bucket !== 'cancelled' && !!props.vm.validUntil)
const validShort = computed(() => String(props.vm.validUntil || '').slice(5))
const expireTagType = computed(() => (props.vm.expireLevel === 'soon1' ? 'danger' : 'warning'))
const expireLabel = computed(() => (props.vm.expireLevel === 'soon1' ? '临期' : '2日内'))

const showDelete = computed(() => props.vm.bucket === 'pending' || props.vm.bucket === 'partial')

/** 转换 = 把这笔未完成的做T数并入基数；已成交/已撤销、剩余为 0、已转过的都没得转 */
const showConvert = computed(() => (
  showDelete.value && props.vm.remainingQty > 0 && !props.vm.converted
))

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
.co-row__summary--cancelled { color: var(--text-placeholder, #c0c4cc); text-decoration: line-through; }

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
