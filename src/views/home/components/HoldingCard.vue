<!--
 * 首页-持有中模块
 * 持有汇总（只数/总市值/总盈亏）+ 明细列表，点击行跳转持仓详情
-->
<template>
  <BaseCard title="持有中" body-padding="16px">
    <template #header>
      <el-button link type="primary" class="action-link" @click="goDashboard">查看全部</el-button>
    </template>

    <div class="holding-summary">
      <div class="holding-summary__item">
        <span class="holding-summary__label">持有</span>
        <span class="holding-summary__value">{{ holdings.count }} 只</span>
      </div>
      <div class="holding-summary__item">
        <span class="holding-summary__label">总市值</span>
        <span class="holding-summary__value">{{ formatMoney(holdings.totalMarketValue) }}</span>
      </div>
      <div class="holding-summary__item">
        <span class="holding-summary__label">总盈亏</span>
        <span class="holding-summary__value" :class="pnlClass">{{ formatMoney(holdings.totalPnl) }}</span>
        <span class="holding-summary__sub" :class="pnlClass">{{ formatPercent(holdings.totalPnlRatio) }}</span>
      </div>
    </div>

    <el-table v-if="holdings.list.length" :data="holdings.list" size="small" stripe @row-click="goDetail">
      <el-table-column label="名称" min-width="120">
        <template #default="{ row }">
          <span class="cell-stock">{{ row.stockName }}</span>
          <span class="cell-code">{{ row.stockCode }}</span>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="56" align="center">
        <template #default="{ row }">{{ securityTypeLabel(row.securityType) }}</template>
      </el-table-column>
      <el-table-column label="最新价" width="88" align="right">
        <template #default="{ row }">{{ formatNumber(row.latestPrice) }}</template>
      </el-table-column>
      <el-table-column label="盈亏额" width="100" align="right">
        <template #default="{ row }">
          <span :class="pnlClassOf(row.unrealizedPnl)">{{ formatMoney(row.unrealizedPnl) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="盈亏率" width="88" align="right">
        <template #default="{ row }">
          <span :class="pnlClassOf(row.pnlRatio)">{{ formatPercent(row.pnlRatio) }}</span>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-else description="暂无持仓" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'HoldingCard' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { formatMoney, formatNumber, formatPercent } from '@/utils/format'
import { BaseCard } from '@/components/base'
import type { HomeHoldings } from '@/types'

const props = defineProps<{
  /** 持有中汇总 */
  holdings: HomeHoldings
}>()

const router = useRouter()

/** A股着色：盈利/上涨用红色，亏损/下跌用绿色 */
const pnlClass = computed(() => {
  if (props.holdings.totalPnl > 0) return 'pnl-up'
  if (props.holdings.totalPnl < 0) return 'pnl-down'
  return ''
})

function pnlClassOf(value: number): string {
  if (value > 0) return 'pnl-up'
  if (value < 0) return 'pnl-down'
  return ''
}

/** 证券类型中文名 */
function securityTypeLabel(type: string): string {
  return { STOCK: '股票', ETF: 'ETF', CB: '转债' }[type] || type
}

/** 跳转持仓详情 */
function goDetail(row: any) {
  router.push({ name: 'HoldingDetail', query: { stockCode: row.stockCode } })
}

/** 跳转持仓看板 */
function goDashboard() {
  router.push('/dashboard')
}
</script>

<style scoped>
.holding-summary {
  display: flex;
  gap: 28px;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--border-light);
}

.holding-summary__item {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.holding-summary__label {
  font-size: 12px;
  color: var(--text-secondary);
}

.holding-summary__value {
  font-size: 16px;
  font-weight: 600;
}

.holding-summary__sub {
  font-size: 12px;
}

.cell-stock {
  font-weight: 500;
}

.cell-code {
  margin-left: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}

.pnl-up {
  color: #e85d4c;
}

.pnl-down {
  color: #10b981;
}
</style>
