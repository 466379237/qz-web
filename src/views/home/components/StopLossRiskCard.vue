<!--
 * 首页-临近止损风险模块（L1③）
 * 数据源：/api/v1/home/overview.riskStocks（亏损持仓中设置了止损价的股票，按距止损升序）
 * 分档：紧急 ≤2%（浅红底告警）、预警 ≤5%（浅橙底）、其他亏损
 * 语义说明：亏损金额显示绿色（跌色）；止损告警用红色 danger（警示语义，与涨跌无关）
-->
<template>
  <BaseCard title="临近止损" body-padding="0">
    <template #header>
      <el-tag v-if="urgentList.length" size="small" type="danger" effect="dark">紧急 {{ urgentList.length }}</el-tag>
      <el-tag size="small" :type="riskStocks.length ? 'warning' : 'info'" effect="plain">共 {{ riskStocks.length }} 只</el-tag>
      <el-button link type="primary" class="action-link" @click="goDashboard">全部持仓</el-button>
    </template>

    <div v-if="riskStocks.length" class="risk">
      <!-- 紧急档：浅红底 + 左侧红边条 -->
      <div v-if="urgentList.length" class="risk__group">
        <div v-for="row in urgentList" :key="row.stockCode" class="risk-item risk-item--urgent" @click="goDetail(row)">
          <div class="risk-item__head">
            <span class="risk-item__name">{{ row.stockName }}</span>
            <span class="risk-item__code">{{ row.stockCode }}</span>
            <span class="risk-item__tier risk-item__tier--urgent">紧急</span>
          </div>
          <div class="risk-item__body">
            <span class="risk-item__dist">距止损 <b>{{ row.distanceToStopLossPct.toFixed(2) }}%</b></span>
            <span class="risk-item__price">最新 {{ formatPrice(row.latestPrice, row.stockCode) }} / 止损 {{ formatPrice(row.stopLossPrice, row.stockCode) }}</span>
          </div>
          <div class="risk-item__foot">
            <span class="pnl-down">{{ formatMoney(row.unrealizedPnl) }}</span>
            <span v-if="trendText(row)" class="risk-item__trend" :class="trendClass(row.trendType)">{{ trendText(row) }}</span>
          </div>
        </div>
      </div>

      <!-- 预警档：浅橙底 -->
      <div v-if="warnList.length" class="risk__group">
        <div v-if="urgentList.length" class="risk__group-title risk__group-title--warn">预警</div>
        <div v-for="row in warnList" :key="row.stockCode" class="risk-item risk-item--warn" @click="goDetail(row)">
          <div class="risk-item__head">
            <span class="risk-item__name">{{ row.stockName }}</span>
            <span class="risk-item__code">{{ row.stockCode }}</span>
            <span class="risk-item__tier risk-item__tier--warn">预警</span>
          </div>
          <div class="risk-item__body">
            <span class="risk-item__dist">距止损 <b>{{ row.distanceToStopLossPct.toFixed(2) }}%</b></span>
            <span class="risk-item__price">最新 {{ formatPrice(row.latestPrice, row.stockCode) }} / 止损 {{ formatPrice(row.stopLossPrice, row.stockCode) }}</span>
          </div>
          <div class="risk-item__foot">
            <span class="pnl-down">{{ formatMoney(row.unrealizedPnl) }}</span>
            <span v-if="trendText(row)" class="risk-item__trend" :class="trendClass(row.trendType)">{{ trendText(row) }}</span>
          </div>
        </div>
      </div>

      <!-- 其他亏损（距止损 > 5%）：紧凑单行 -->
      <div v-if="otherList.length" class="risk__group risk__group--other">
        <div class="risk__group-title">其他亏损</div>
        <div v-for="row in otherList" :key="row.stockCode" class="risk-row" @click="goDetail(row)">
          <span class="risk-row__name">{{ row.stockName }}</span>
          <span class="risk-row__dist">距止损 {{ row.distanceToStopLossPct.toFixed(2) }}%</span>
          <span class="risk-row__pnl pnl-down">{{ formatMoney(row.unrealizedPnl) }}</span>
          <span v-if="trendText(row)" class="risk-row__trend" :class="trendClass(row.trendType)">{{ trendText(row) }}</span>
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无临近止损持仓" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'StopLossRiskCard' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { formatMoney, formatPrice } from '@/utils/format'
import { useGoStockDetail } from '@/utils/stockLink'
import { BaseCard } from '@/components/base'
import type { HomeRiskStock } from '@/types'

/** 距止损分档阈值（%）：紧急/预警，与原型版本 A 一致 */
const URGENT_PCT = 2
const WARN_PCT = 5

const props = defineProps<{
  /** 临近止损风险清单（后端已按距止损升序） */
  riskStocks: HomeRiskStock[]
}>()

const router = useRouter()

/** 点击风险股直达股池详情 */
const goStockDetail = useGoStockDetail()

/** 紧急档（距止损 ≤2%） */
const urgentList = computed(() => props.riskStocks.filter((r) => r.distanceToStopLossPct <= URGENT_PCT))
/** 预警档（2% < 距止损 ≤5%） */
const warnList = computed(() =>
  props.riskStocks.filter((r) => r.distanceToStopLossPct > URGENT_PCT && r.distanceToStopLossPct <= WARN_PCT),
)
/** 其他亏损（距止损 >5%） */
const otherList = computed(() => props.riskStocks.filter((r) => r.distanceToStopLossPct > WARN_PCT))

/** 趋势文案：「连跌 第3天」（trendType/trendDays 缺失或为「无」时省略） */
function trendText(row: HomeRiskStock): string {
  if (!row.trendType || row.trendType === '无' || row.trendDays == null) return ''
  return `${row.trendType} 第${row.trendDays}天`
}

/** 趋势着色：连涨红 / 连跌绿 / 横盘灰（A股红涨绿跌） */
function trendClass(t?: string | null): string {
  if (t === '连涨') return 'pnl-up'
  if (t === '连跌') return 'pnl-down'
  return 'trend-flat'
}

function goDetail(row: HomeRiskStock) {
  goStockDetail(row.stockCode)
}

function goDashboard() {
  router.push('/dashboard')
}
</script>

<style scoped>
.risk {
  padding: 4px 0;
}

.risk__group {
  padding: 0 0 4px;
}

.risk__group + .risk__group {
  border-top: 1px solid var(--border-light);
  padding-top: 4px;
}

.risk__group-title {
  padding: 4px 10px 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.risk__group-title--warn {
  color: var(--warning);
}

/* 风险行：浅红/浅橙告警底 + 左侧色条 */
.risk-item {
  padding: 6px 10px 6px 12px;
  margin: 0 6px 4px;
  cursor: pointer;
  border-radius: var(--radius);
}

.risk-item--urgent {
  background: var(--danger-light);
  border-left: 4px solid var(--danger);
}

.risk-item--warn {
  background: var(--warning-light);
  border-left: 4px solid var(--warning);
}

.risk-item__head {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.risk-item__name {
  font-size: 13px;
  font-weight: 600;
}

.risk-item__code {
  font-size: 12px;
  color: var(--text-tertiary);
}

.risk-item__tier {
  margin-left: auto;
  padding: 0 6px;
  font-size: 11px;
  border-radius: 8px;
}

.risk-item__tier--urgent {
  color: #fff;
  background: var(--danger);
}

.risk-item__tier--warn {
  color: #fff;
  background: var(--warning);
}

.risk-item__body {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary);
}

.risk-item__dist b {
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--danger);
}

.risk-item__price {
  font-family: var(--font-mono);
}

.risk-item__foot {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
  font-size: 12px;
}

.risk-item__trend {
  color: var(--text-secondary);
}

/* 其他亏损：紧凑单行 */
.risk-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 5px 10px;
  font-size: 12px;
  cursor: pointer;
}

.risk-row:hover {
  background: var(--bg-main);
}

.risk-row__name {
  font-weight: 500;
}

.risk-row__dist {
  color: var(--text-secondary);
}

.risk-row__pnl {
  margin-left: auto;
  font-family: var(--font-mono);
}

.risk-row__trend {
  color: var(--text-tertiary);
}

.pnl-up {
  color: var(--rise);
}

.pnl-down {
  color: var(--fall);
}

.trend-flat {
  color: var(--text-tertiary);
}
</style>
