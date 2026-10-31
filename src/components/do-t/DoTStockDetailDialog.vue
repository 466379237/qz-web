<!--
 * 做T 只读明细弹窗（P0）
 * 展示首腿、成交明细、价格锚点、条件单与最近操作流水；无表单。
 * 操作按钮只 emit，由宿主打开抽屉对应动作；不请求 P1 的行情/适合度/AI 接口。
-->
<template>
  <el-dialog v-model="visible" title="做T 明细" width="720px" append-to-body destroy-on-close>
    <div v-loading="loadingRef" class="dot-detail">
      <template v-if="record">
        <DoTProfitBar :record="record" />

        <section class="dot-detail__section">
          <div class="dot-detail__section-title">成交明细（{{ fills.length }} 笔）</div>
          <el-table :data="fills" size="small" stripe empty-text="暂无成交明细">
            <el-table-column label="腿" width="64">
              <template #default="{ row }">{{ row.leg === 'OPEN' ? '首腿' : '第二腿' }}</template>
            </el-table-column>
            <el-table-column label="方向" width="64">
              <template #default="{ row }">
                <el-tag size="small" :type="row.side === 'BUY' ? 'success' : 'warning'">
                  {{ row.side === 'BUY' ? '买' : '卖' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="价格" width="90">
              <template #default="{ row }"><span class="num">{{ formatPrice(row.price, record?.stockCode) }}</span></template>
            </el-table-column>
            <el-table-column label="数量" width="80" prop="qty" />
            <el-table-column label="金额" min-width="100">
              <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
            </el-table-column>
            <el-table-column label="费用" width="90">
              <template #default="{ row }">{{ formatMoney(row.fee?.total ?? 0) }}</template>
            </el-table-column>
            <el-table-column label="成交时间" width="150">
              <template #default="{ row }">{{ row.filledAt || '-' }}</template>
            </el-table-column>
            <el-table-column label="来源" width="80">
              <template #default="{ row }">{{ row.source || '-' }}</template>
            </el-table-column>
          </el-table>
        </section>

        <section class="dot-detail__section">
          <div class="dot-detail__section-title">条件单</div>
          <div class="dot-detail__row">
            <el-tag size="small" :type="dotConditionTagType(record.conditionOrderStatus)">
              {{ dotConditionLabel(record.conditionOrderStatus) }}
            </el-tag>
            <span class="dot-detail__text">{{ record.conditionOrderNote || '无备注' }}</span>
            <span class="dot-detail__time">{{ record.conditionOrderUpdatedAt || '-' }}</span>
          </div>
          <div v-if="conditionLogs.length" class="dot-detail__logs">
            <div v-for="(log, index) in conditionLogs" :key="index" class="dot-detail__log">
              {{ log.operatedAt }} · {{ dotConditionLabel(log.fromStatus) }} → {{ dotConditionLabel(log.toStatus) }}
              <span v-if="log.batchId">（批次 {{ log.batchId }}）</span>
              <span v-if="log.note"> · {{ log.note }}</span>
            </div>
          </div>
        </section>

        <div class="dot-detail__hint">P0 暂未接入实时行情：现价 / 浮动盈亏显示「-」，不提供适合度与 AI 建议。</div>
      </template>
      <el-empty v-else-if="!loadingRef" description="暂无明细" :image-size="60" />
    </div>

    <template #footer>
      <el-button size="small" @click="visible = false">关闭</el-button>
      <el-button
        v-if="showActions && record && isActiveStatus(record.status)"
        size="small"
        type="primary"
        @click="handleAction('fill')"
      >
        登记{{ record.direction === 'BUY_FIRST' ? '回卖' : '回买' }}
      </el-button>
      <el-button
        v-if="showActions && record && isActiveStatus(record.status)"
        size="small"
        type="warning"
        @click="handleAction('close')"
      >
        结束记录
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTStockDetailDialog' })

import { computed, ref, watch } from 'vue'
import DoTProfitBar from './DoTProfitBar.vue'
import { useDoTRecords } from '@/composables/useDoTRecords'
import {
  dotConditionLabel,
  dotConditionTagType,
  isActiveStatus,
} from '@/constants/doT'
import { formatMoney, formatPrice } from '@/utils/format'
import type { DoTRecord } from '@/types/doT'

const props = withDefaults(defineProps<{
  modelValue: boolean
  recordId?: number | null
  showActions?: boolean
}>(), { recordId: null, showActions: true })

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  fill: [record: DoTRecord]
  close: [record: DoTRecord]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const { loadingRef, detailRef, loadDetail } = useDoTRecords()
const record = computed(() => detailRef.value?.record ?? null)
const fills = computed(() => detailRef.value?.fills ?? [])
const conditionLogs = computed(() => detailRef.value?.conditionLogs ?? [])

/** 打开且 recordId 变化时加载；关闭时保留上次数据（打开前会重新拉取） */
watch(
  () => [props.modelValue, props.recordId] as const,
  ([open, id]) => {
    if (open && id) loadDetail(Number(id))
  },
  { immediate: true },
)

function handleAction(type: 'fill' | 'close') {
  if (!record.value) return
  if (type === 'fill') emit('fill', record.value)
  else emit('close', record.value)
  visible.value = false
}
</script>

<style scoped>
.dot-detail__section {
  margin-top: 10px;
}

.dot-detail__section-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.dot-detail__row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-detail__text {
  flex: 1;
}

.dot-detail__time {
  color: var(--text-tertiary);
}

.dot-detail__logs {
  margin-top: 6px;
  border-top: 1px dashed var(--border-light);
  padding-top: 6px;
}

.dot-detail__log {
  font-size: 12px;
  color: var(--text-tertiary);
  line-height: 1.7;
}

.dot-detail__hint {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-tertiary);
}
</style>
