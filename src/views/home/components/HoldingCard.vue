<!--
 * 首页-持有中模块
 * 持有汇总（只数/总市值/总盈亏）+ 明细列表，点击行跳转持仓详情
-->
<template>
  <BaseCard title="持有中" body-padding="8px">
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

    <!-- 盈利/亏损 分组展示：盈亏为 0 归入盈利组，空组隐藏 -->
    <template v-if="holdings.list.length">
      <div v-if="profitListRef.length" class="holding-group">
        <div class="holding-group__title pnl-up">盈利 {{ profitListRef.length }} 只</div>
        <el-table :data="profitListRef" size="small" stripe @row-click="goDetail">
          <el-table-column label="名称" min-width="120">
            <template #default="{ row }">
              <span class="cell-stock">{{ row.stockName }}</span>
            </template>
          </el-table-column>
          <el-table-column label="最新价" width="88" align="right">
            <template #default="{ row }">{{ formatNumber(row.latestPrice) }}</template>
          </el-table-column>
          <el-table-column label="盈亏额" width="100" align="right">
            <template #default="{ row }">
              <span :class="pnlClassOf(row.unrealizedPnl)">{{ formatMoney(row.unrealizedPnl) }}</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <div v-if="lossListRef.length" class="holding-group">
        <div class="holding-group__title pnl-down">亏损 {{ lossListRef.length }} 只</div>
        <el-table :data="lossListRef" size="small" stripe @row-click="goDetail">
          <el-table-column label="名称" min-width="120">
            <template #default="{ row }">
              <span class="cell-stock">{{ row.stockName }}</span>
            </template>
          </el-table-column>
          <el-table-column label="最新价" width="88" align="right">
            <template #default="{ row }">{{ formatNumber(row.latestPrice) }}</template>
          </el-table-column>
          <el-table-column label="盈亏额" width="100" align="right">
            <template #default="{ row }">
              <span :class="pnlClassOf(row.unrealizedPnl)">{{ formatMoney(row.unrealizedPnl) }}</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </template>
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

/** 盈利持仓列表（盈亏为 0 归入盈利组） */
const profitListRef = computed(() => props.holdings.list.filter((it) => it.unrealizedPnl >= 0))

/** 亏损持仓列表 */
const lossListRef = computed(() => props.holdings.list.filter((it) => it.unrealizedPnl < 0))

function pnlClassOf(value: number): string {
  if (value > 0) return 'pnl-up'
  if (value < 0) return 'pnl-down'
  return ''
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
  gap: 14px;
  padding-bottom: 6px;
  margin-bottom: 6px;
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

.holding-group {
  margin-bottom: 8px;
}

/* 盈亏分组小节之间留出间隔，最后一组不留 */
.holding-group:last-child {
  margin-bottom: 0;
}

.holding-group__title {
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
}

.cell-stock {
  font-weight: 500;
}

.pnl-up {
  color: var(--rise);
}

.pnl-down {
  color: var(--fall);
}
</style>
