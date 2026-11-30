<!--
 * 做T 只读明细弹窗（P0）
 * 展示首腿、成交明细、价格锚点、条件单与最近操作流水；无表单。
 * 操作按钮只 emit，由宿主打开抽屉对应动作；不请求 P1 的行情/适合度/AI 接口。
-->
<template>
  <el-dialog v-model="visible" title="做T 明细" width="720px" append-to-body destroy-on-close>
    <div v-loading="loadingRef" class="dot-detail">
      <template v-if="record">
        <DoTProfitBar :record="record" :quote="quote" />

        <!-- 实时行情：数据来自列表行（后端仅列表接口回填行情），详情接口本身不取价 -->
        <section class="dot-detail__section">
          <div class="dot-detail__section-title">实时行情</div>
          <div v-if="quotePrice != null" class="dot-detail__quote">
            <span>现价 <span class="num dot-detail__quote-price">{{ formatPrice(quotePrice, record.stockCode) }}</span></span>
            <span :class="['num', priceDirectionClass(quote?.priceDirection ?? null)]">
              {{ formatChangePct(quote?.changePct ?? null) }}
            </span>
            <span v-if="floatProfit != null">
              浮盈
              <span :class="['num', profitClass(floatProfit)]">{{ formatMoney(floatProfit) }}</span>
              <span v-if="floatProfitRate != null" :class="['num', profitClass(floatProfit)]">（{{ formatPercent(floatProfitRate) }}）</span>
            </span>
            <span v-else class="dot-detail__quote-missing">浮盈 -（剩余腿缺失）</span>
            <span v-if="quote?.quoteTime" class="dot-detail__time">{{ quote.quoteTime.slice(11, 16) }} 更新</span>
          </div>
          <div v-else class="dot-detail__quote-missing" :title="quoteReasonFull">
            现价 - / 涨跌幅 - / 浮盈 -
            <span v-if="quoteReasonLabel" class="dot-detail__reason">（{{ quoteReasonLabel }}）</span>
          </div>
          <div v-if="floatProfit != null && floatProfitRate != null" class="dot-detail__sub">
            浮盈率按「浮盈 / 首腿成交额」计算，仅作参考。
          </div>
        </section>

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
          <div v-if="formatDoTTrigger(record)" class="dot-detail__row">
            <span class="dot-detail__text">条件单：{{ formatDoTTrigger(record) }}</span>
          </div>
        </section>

        <div class="dot-detail__hint">行情超过 90 秒未更新即视为过期；非交易时段不取价，此时现价与浮盈显示「-」并标注原因。</div>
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
  DOT_QUOTE_REASON_SHORT,
  DOT_QUOTE_REASON_TEXT,
  dotConditionLabel,
  dotConditionTagType,
  isActiveStatus,
} from '@/constants/doT'
import { formatMoney, formatPercent, formatPrice } from '@/utils/format'
import { formatDoTTrigger } from '@/constants/doTEntry'
import { formatChangePct, priceDirectionClass } from '@/utils/doTEntryDisplay'
import type { DoTDetailQuote, DoTRecord } from '@/types/doT'

/**
 * 详情弹窗的行情快照（由宿主页面从列表行传入）
 * 为什么用 prop 而不新发请求：后端只在列表接口回填行情（含 90s stale 判定），
 * 详情接口没有取价通道，前端再用同一份快照既能保证口径一致，也不会多打一次行情。
 */
const props = withDefaults(defineProps<{
  modelValue: boolean
  recordId?: number | null
  showActions?: boolean
  quote?: DoTDetailQuote | null
}>(), { recordId: null, showActions: true, quote: null })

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

const quotePrice = computed(() => props.quote?.currentPrice ?? null)
const floatProfit = computed(() => props.quote?.floatProfit ?? null)
/** 浮盈率 = 浮盈 / 首腿成交额（与后端「按现价平掉剩余腿」的浮盈口径配套） */
const floatProfitRate = computed(() => {
  if (floatProfit.value == null || !record.value?.openAmount) return null
  return (floatProfit.value / record.value.openAmount) * 100
})
const quoteReasonLabel = computed(() => {
  if (!props.quote) return ''
  return DOT_QUOTE_REASON_SHORT[props.quote.reason] || DOT_QUOTE_REASON_SHORT.failed
})
const quoteReasonFull = computed(() => {
  if (!props.quote) return '未获取到列表行情快照，请刷新列表后重试'
  return DOT_QUOTE_REASON_TEXT[props.quote.reason] || DOT_QUOTE_REASON_TEXT.failed
})

/** A股口诀红涨绿跌：浮盈为正用涨色、浮亏为负用跌色 */
function profitClass(value: number): string {
  if (value > 0) return 'dot-detail__rise'
  if (value < 0) return 'dot-detail__fall'
  return ''
}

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

.dot-detail__quote {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  font-size: 13px;
  color: var(--text-secondary);
}

.dot-detail__quote-price {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.dot-detail__quote-missing {
  font-size: 12px;
  color: var(--text-tertiary);
}

.dot-detail__reason {
  color: var(--text-tertiary);
}

.dot-detail__sub {
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-detail__rise {
  color: var(--rise);
}

.dot-detail__fall {
  color: var(--fall);
}
</style>
