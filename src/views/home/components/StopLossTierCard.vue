<!--
 * 首页-临近止损·单档卡片
 * 由 StopLossRiskPanel 按档位渲染为 3 张并排卡片：紧急止损 / 止损预警 / 其他亏损
 * 紧急/预警档展示完整行（价位+盈亏+趋势），其他亏损档为紧凑单行
 * 语义说明：亏损金额显示绿色（跌色）；止损告警用红/橙色（警示语义，与涨跌无关）
-->
<template>
  <BaseCard :title="meta.title" body-padding="0">
    <template #header>
      <el-tag size="small" :type="meta.tagType" :effect="tier === 'urgent' ? 'dark' : 'plain'">
        {{ stocks.length }} 只
      </el-tag>
      <el-button v-if="showAllLink" link type="primary" class="action-link" @click="goDashboard">全部持仓</el-button>
    </template>

    <!-- 紧急/预警：完整行（告警底色 + 左侧色条） -->
    <div v-if="tier !== 'other'" class="tier-list">
      <div
        v-for="row in stocks"
        :key="row.stockCode"
        class="risk-item"
        :class="tier === 'urgent' ? 'risk-item--urgent' : 'risk-item--warn'"
        @click="goDetail(row)"
      >
        <div class="risk-item__head">
          <span class="risk-item__name">{{ row.stockName }}</span>
          <span class="risk-item__code">{{ row.stockCode }}</span>
          <span class="risk-item__tier" :class="tier === 'urgent' ? 'risk-item__tier--urgent' : 'risk-item__tier--warn'">
            {{ meta.badge }}
          </span>
        </div>
        <div class="risk-item__body">
          <span class="risk-item__dist">距止损 <b :class="tier === 'urgent' ? 'dist--urgent' : 'dist--warn'">{{ row.distanceToStopLossPct.toFixed(2) }}%</b></span>
          <span class="risk-item__price">最新 {{ formatPrice(row.latestPrice, row.stockCode) }} / 止损 {{ formatPrice(row.stopLossPrice, row.stockCode) }}</span>
        </div>
        <div class="risk-item__foot">
          <span class="pnl-down">{{ formatMoney(row.unrealizedPnl) }}</span>
          <span v-if="trendText(row)" class="risk-item__trend" :class="trendClass(row.trendType)">{{ trendText(row) }}</span>
        </div>
      </div>
    </div>

    <!-- 其他亏损：紧凑单行 -->
    <div v-else class="tier-list">
      <div v-for="row in stocks" :key="row.stockCode" class="risk-row" @click="goDetail(row)">
        <span class="risk-row__name">{{ row.stockName }}</span>
        <span class="risk-row__code">{{ row.stockCode }}</span>
        <span class="risk-row__dist">距止损 {{ row.distanceToStopLossPct.toFixed(2) }}%</span>
        <span class="risk-row__pnl pnl-down">{{ formatMoney(row.unrealizedPnl) }}</span>
        <span v-if="trendText(row)" class="risk-row__trend" :class="trendClass(row.trendType)">{{ trendText(row) }}</span>
      </div>
    </div>
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'StopLossTierCard' })

import { useRouter } from 'vue-router'
import { formatMoney, formatPrice } from '@/utils/format'
import { useGoStockDetail } from '@/utils/stockLink'
import { BaseCard } from '@/components/base'
import type { HomeRiskStock } from '@/types'

/** 风险档位：紧急 ≤2% / 预警 2~5% / 其他亏损 >5%（阈值在 Panel 中过滤，此处只负责展示） */
type RiskTier = 'urgent' | 'warn' | 'other'

const props = defineProps<{
  /** 当前卡片所属档位 */
  tier: RiskTier
  /** 该档位股票列表（Panel 已过滤，空数组时本组件不渲染） */
  stocks: HomeRiskStock[]
  /** 是否显示「全部持仓」入口（同排仅最高优先级非空档显示一次） */
  showAllLink?: boolean
}>()

/** 各档标题/标签/配色元数据 */
const TIER_META = {
  urgent: { title: '紧急止损', badge: '紧急', tagType: 'danger' as const },
  warn: { title: '止损预警', badge: '预警', tagType: 'warning' as const },
  other: { title: '其他亏损', badge: '', tagType: 'info' as const },
}
const meta = TIER_META[props.tier]

const router = useRouter()
/** 点击风险股直达股池详情 */
const goStockDetail = useGoStockDetail()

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
.tier-list {
  padding: 4px 0;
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
}

/* 距止损数字按档着色：紧急红、预警橙 */
.dist--urgent {
  color: var(--danger);
}

.dist--warn {
  color: var(--warning);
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

.risk-row__code {
  color: var(--text-tertiary);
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
