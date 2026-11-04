<template>
  <div class="dot-batch">
    <el-alert
      v-if="overLimit"
      class="dot-batch__alert"
      type="error"
      :closable="false"
      show-icon
      :title="`一次最多登记 ${limit} 笔（当前 ${records.length} 笔），请拆分后再提交`"
    />
    <el-alert
      v-else-if="preview && !preview.feasible && preview.reason"
      class="dot-batch__alert"
      type="warning"
      :closable="false"
      show-icon
      :title="preview.reason"
    />

    <div class="dot-batch__summary">
      <span>{{ records[0]?.stockName || '未命名' }}（{{ records[0]?.stockCode || '待补充' }}）</span>
      <el-tag size="small" :type="isSellFirst ? 'warning' : 'success'">{{ directionLabel }}</el-tag>
      <span class="dot-batch__summary-count">{{ records.length }} 笔</span>
      <span class="dot-batch__summary-date">登记日期 {{ dateText }}</span>
    </div>

    <table class="dot-batch__table">
      <thead>
        <tr>
          <th class="dot-batch__col-index">#</th>
          <th>{{ priceLabel }}</th>
          <th>数量（股）</th>
          <th>首腿费用</th>
          <th>不亏回{{ isSellFirst ? '买' : '卖' }}价</th>
          <th>目标回{{ isSellFirst ? '买' : '卖' }}价</th>
          <th>{{ isSellFirst ? '卖出' : '买入' }}金额</th>
          <th class="dot-batch__col-op">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(record, index) in records"
          :key="index"
          class="dot-batch__row"
          :class="{ 'dot-batch__row--invalid': !itemAt(index).feasible }"
        >
          <td class="dot-batch__col-index">{{ index + 1 }}</td>
          <td>
            <el-input-number
              :model-value="record.openPrice ?? undefined"
              size="small"
              :precision="2"
              :step="0.01"
              :min="0.01"
              :max="9999"
              :disabled="busy"
              controls-position="right"
              class="dot-batch__num"
              @update:model-value="(v: number | undefined) => emit('update-record', index, { openPrice: v ?? null })"
            />
          </td>
          <td>
            <el-input-number
              :model-value="record.openQty ?? undefined"
              size="small"
              :precision="0"
              :step="100"
              :min="0"
              :max="1000000"
              :disabled="busy"
              controls-position="right"
              class="dot-batch__num"
              @update:model-value="(v: number | undefined) => emit('update-record', index, { openQty: v ?? null })"
            />
          </td>
          <td>{{ money(itemAt(index).openFee?.total) }}</td>
          <td class="dot-batch__cell--strong">{{ price(itemAt(index).breakevenClosePrice) }}</td>
          <td class="dot-batch__cell--strong">{{ price(itemAt(index).targetClosePrice) }}</td>
          <td>{{ money(itemAt(index).openAmount) }}</td>
          <td class="dot-batch__col-op">
            <el-button
              link
              size="small"
              type="danger"
              :disabled="busy || records.length <= 1"
              @click="emit('remove-record', index)"
            >删除</el-button>
          </td>
        </tr>
        <tr v-if="invalidIndexes.length" class="dot-batch__reasons">
          <td :colspan="8">
            <span v-for="idx in invalidIndexes" :key="idx" class="dot-batch__reason">
              第 {{ idx + 1 }} 笔：{{ itemAt(idx).reason || '不可行' }}
            </span>
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td class="dot-batch__col-index">合计</td>
          <td colspan="2">{{ totalQty }} 股</td>
          <td>{{ money(totalFee) }}</td>
          <td colspan="2" class="dot-batch__cell--dim">逐行见上</td>
          <td class="dot-batch__cell--strong">{{ money(totalAmount) }}</td>
          <td class="dot-batch__col-op" />
        </tr>
      </tfoot>
    </table>
    <div class="dot-batch__hint">首腿只登记日期（当天零时），可逐行改价格/数量或删除某行；改动后自动重新算价，不可行行会标红并禁止确认</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DoTChatBatchPreviewItem, DoTChatBatchPreviewResult, DoTChatDraft } from '@/types/doT'

/**
 * 做T 聊天批量明细表（一句话多笔）
 * 只负责展示与逐行编辑/删除，算价由后端 preview 返回；合计优先用后端 summary。
 */
defineOptions({ name: 'DoTChatBatchTable' })

const props = defineProps<{
  records: DoTChatDraft[]
  preview: DoTChatBatchPreviewResult | null
  busy: boolean
  overLimit: boolean
  limit: number
}>()

const emit = defineEmits<{
  (e: 'update-record', index: number, patch: Partial<DoTChatDraft>): void
  (e: 'remove-record', index: number): void
}>()

const isSellFirst = computed(() => props.records[0]?.direction === 'SELL_FIRST')
const directionLabel = computed(() => (isSellFirst.value ? '反T（先卖后买）' : '正T（先买后卖）'))
const priceLabel = computed(() => (isSellFirst.value ? '卖出价' : '买入价'))

/** 按行号取预览结果（index 从 1 开始），缺失时给空对象避免模板报错 */
function itemAt(index: number): Partial<DoTChatBatchPreviewItem> {
  return props.preview?.items?.find((item) => item.index === index + 1) ?? {}
}

const invalidIndexes = computed(() =>
  props.records.map((_, index) => index).filter((index) => itemAt(index).feasible === false),
)

/** 首腿只登记日期：取第一笔的日期部分（各行同批同日） */
const dateText = computed(() => props.records[0]?.openTime?.slice(0, 10) || '当天')

const totalQty = computed(() => props.preview?.summary?.totalQty ?? 0)
const totalAmount = computed(() => props.preview?.summary?.totalAmount ?? 0)
const totalFee = computed(() => props.preview?.summary?.totalFee ?? 0)

function price(v: number | null | undefined): string {
  return v == null ? '—' : Number(v).toFixed(2)
}
function money(v: number | null | undefined): string {
  return v == null ? '—' : `¥${Number(v).toFixed(2)}`
}
</script>

<style scoped>
.dot-batch {
  margin: 4px 0 8px;
}
.dot-batch__alert {
  margin-bottom: 6px;
}
.dot-batch__alert :deep(.el-alert__title) {
  font-size: 12px;
}
.dot-batch__summary {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #2b3244;
  margin-bottom: 6px;
}
.dot-batch__summary-count {
  color: #8a93a6;
}
.dot-batch__summary-date {
  color: #8a93a6;
}
.dot-batch__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  color: #2b3244;
}
.dot-batch__table th {
  font-weight: 500;
  color: #8a93a6;
  text-align: right;
  padding: 2px 4px;
  white-space: nowrap;
}
.dot-batch__table td {
  text-align: right;
  padding: 2px 4px;
  white-space: nowrap;
}
.dot-batch__table th:first-child,
.dot-batch__table td:first-child {
  text-align: left;
}
.dot-batch__col-index {
  width: 24px;
}
.dot-batch__col-op {
  width: 44px;
}
.dot-batch__num {
  width: 92px;
}
.dot-batch__cell--strong {
  font-weight: 600;
  color: #d48806;
}
.dot-batch__cell--dim {
  color: #b9bfca;
}
.dot-batch__row--invalid td {
  color: #d9534f;
  background: #fff6f5;
}
.dot-batch__reasons td {
  text-align: left;
  white-space: normal;
  padding-top: 4px;
}
.dot-batch__reason {
  display: block;
  font-size: 11px;
  color: #d9534f;
  line-height: 1.5;
}
.dot-batch__hint {
  font-size: 11px;
  color: #b9bfca;
  margin-top: 4px;
}
</style>
