<!-- 战法测试结果面板：单测三张 KPI 卡 + 成交明细；对比表 -->
<template>
  <div>
    <template v-if="result">
      <el-row :gutter="12" class="test-result__metrics">
        <el-col :span="8">
          <div class="test-result__metric">
            <span>盈利</span>
            <strong :class="result.metrics.profit >= 0 ? 'up' : 'down'">{{ formatMoney(result.metrics.profit) }}</strong>
            <small>{{ pct(result.metrics.profitRate) }}</small>
          </div>
        </el-col>
        <el-col :span="8">
          <div class="test-result__metric">
            <span>最大回撤</span>
            <strong class="down">{{ formatMoney(-result.metrics.maxDrawdownAmount) }}</strong>
            <small>{{ pct(result.metrics.maxDrawdownRate) }}</small>
          </div>
        </el-col>
        <el-col :span="8">
          <div class="test-result__metric">
            <span>最大亏损</span>
            <strong class="down">{{ formatMoney(result.metrics.maxLoss) }}</strong>
            <small>单笔已实现</small>
          </div>
        </el-col>
      </el-row>
      <div class="test-result__summary">
        成交 {{ result.metrics.tradeCount }} 笔 · 胜率 {{ pct(result.metrics.winRate) }} · 费用
        {{ formatMoney(result.metrics.feeTotal) }} · 持仓 {{ result.metrics.finalPosition }} 股 · 规则 {{ result.ruleLabel }}
      </div>
      <StrategyPriceTrend
        :price-curve="result.priceCurve"
        :position-curve="result.positionCurve"
        :trades="result.trades"
        :strategy-name="result.strategyName"
      />
      <el-table :data="result.trades" size="small" max-height="260" stripe>
        <el-table-column prop="fillDate" label="成交日" width="110" />
        <el-table-column prop="side" label="方向" width="70" />
        <el-table-column label="价格" width="90" align="right">
          <template #default="{ row }">{{ row.price.toFixed(3) }}</template>
        </el-table-column>
        <el-table-column prop="qty" label="数量" width="80" align="right" />
        <el-table-column label="盈亏" width="100" align="right">
          <template #default="{ row }">{{ row.side === 'SELL' ? formatMoney(row.pnl) : '-' }}</template>
        </el-table-column>
        <el-table-column prop="reason" label="触发原因" min-width="200" show-overflow-tooltip />
      </el-table>
    </template>

    <template v-if="compare">
      <div class="test-result__chart-head">
        <span>股价走势、持有股数与买卖点</span>
        <el-select v-model="selectedStrategyIdRef" size="small" style="width: 220px">
          <el-option
            v-for="item in compare.results"
            :key="item.strategyId"
            :label="`${item.strategyName}（持仓 / 买卖点）`"
            :value="item.strategyId"
          />
        </el-select>
      </div>
      <StrategyPriceTrend
        v-if="selectedResult"
        :price-curve="compare.priceCurve"
        :position-curve="selectedResult.positionCurve"
        :trades="selectedResult.trades"
        :strategy-name="selectedResult.strategyName"
      />
      <el-table :data="compare.results" size="small" stripe>
        <el-table-column prop="strategyName" label="战法" min-width="140" />
        <el-table-column label="盈利" width="110" align="right">
          <template #default="{ row }">
            <span :class="row.metrics.profit >= 0 ? 'up' : 'down'">{{ formatMoney(row.metrics.profit) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="最大回撤" width="120" align="right">
          <template #default="{ row }">{{ formatMoney(-row.metrics.maxDrawdownAmount) }}</template>
        </el-table-column>
        <el-table-column label="最大亏损" width="110" align="right">
          <template #default="{ row }">{{ formatMoney(row.metrics.maxLoss) }}</template>
        </el-table-column>
        <el-table-column label="持仓数量" width="100" align="right">
          <template #default="{ row }">{{ row.metrics.finalPosition }} 股</template>
        </el-table-column>
        <el-table-column label="持仓市值" width="110" align="right">
          <template #default="{ row }">{{ formatMoney(row.metrics.finalPositionValue) }}</template>
        </el-table-column>
        <el-table-column label="成交" width="70" align="right">
          <template #default="{ row }">{{ row.metrics.tradeCount }}</template>
        </el-table-column>
        <el-table-column label="胜率" width="80" align="right">
          <template #default="{ row }">{{ pct(row.metrics.winRate) }}</template>
        </el-table-column>
        <el-table-column label="费用" width="100" align="right">
          <template #default="{ row }">{{ formatMoney(row.metrics.feeTotal) }}</template>
        </el-table-column>
      </el-table>
      <div class="test-result__summary">服务端纯计算 {{ compare.performanceMs }}ms · 页面耗时 {{ elapsed }} 秒</div>
    </template>

    <el-alert
      v-for="w in warnings"
      :key="w"
      :title="w"
      type="warning"
      :closable="false"
      show-icon
      class="test-result__warning"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { StrategyTestCompareResult, StrategyTestResult } from '@/types/strategy'
import { formatMoney } from '@/utils/format'
import StrategyPriceTrend from './StrategyPriceTrend.vue'

const props = defineProps<{
  result: StrategyTestResult | null
  compare: StrategyTestCompareResult | null
  elapsed: number
}>()

const warnings = computed(() => props.result?.warnings || props.compare?.warnings || [])
const selectedStrategyIdRef = ref<number | null>(null)
const selectedResult = computed(() => {
  const list = props.compare?.results || []
  return list.find((item) => item.strategyId === selectedStrategyIdRef.value) || list[0] || null
})

watch(
  () => props.compare,
  (compare) => {
    selectedStrategyIdRef.value = compare?.results?.[0]?.strategyId ?? null
  },
  { immediate: true },
)

function pct(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${(value * 100).toFixed(2)}%` : '-'
}
</script>

<style scoped>
.test-result__metrics { margin: 12px 0 8px; }
.test-result__metric {
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.test-result__metric span { color: var(--el-text-color-secondary); font-size: 12px; }
.test-result__metric strong { font-size: 20px; }
.test-result__metric small { color: var(--el-text-color-secondary); }
.test-result__summary { margin: 6px 0 10px; color: var(--el-text-color-secondary); font-size: 12px; }
.test-result__chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 8px 0;
  font-size: 13px;
  font-weight: 600;
}
.test-result__warning { margin-top: 8px; }
.up { color: var(--rise); }
.down { color: var(--fall); }
</style>
