<!--
 * 首页-持仓盈亏榜（交易日模式主区卡片）
 * 数据来源：首页聚合 /home/overview 的 holdings.list（HomeHoldingItem）
 * 展示：按持仓盈亏比降序排列，红涨绿跌；行点击跳持仓详情（/holding-detail?stockCode=）
 * 说明：overview 数据无「今日涨跌幅」字段，此处展示持仓盈亏比（pnlRatio）与浮动盈亏额，不伪造当日涨跌
-->
<template>
  <BaseCard title="持仓盈亏榜" body-padding="0">
    <template #header>
      <el-tag size="small" type="info" effect="plain">{{ items.length }} 只</el-tag>
    </template>

    <div v-if="items.length" class="hc-list">
      <div
        v-for="h in items"
        :key="h.stockCode"
        class="hc-item"
        @click="goHoldingDetail(h.stockCode)"
      >
        <div class="hc-item__main">
          <span class="hc-item__name">{{ h.stockName }}</span>
          <span class="hc-item__code num">{{ formatStockCode(h.stockCode) }}</span>
          <el-tag
            v-if="h.dangerLevel === 'danger'"
            size="small"
            type="danger"
            effect="plain"
            class="hc-item__risk"
          >临险</el-tag>
          <el-tag
            v-else-if="h.dangerLevel === 'warning'"
            size="small"
            type="warning"
            effect="plain"
            class="hc-item__risk"
          >预警</el-tag>
        </div>
        <div class="hc-item__right">
          <span class="hc-item__pct num" :class="pctClass(h.pnlRatio)">{{ formatPercent(h.pnlRatio) }}</span>
          <span class="hc-item__pnl num" :class="pctClass(h.unrealizedPnl)">{{ formatMoney(h.unrealizedPnl) }}</span>
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无持有中持仓" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'HoldingsChangeCard' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { BaseCard } from '@/components/base'
import { formatPercent, formatMoney, formatStockCode } from '@/utils/format'
import type { HomeHoldingItem } from '@/types'

const props = defineProps<{
  /** 持有中持仓列表（来自 /home/overview holdings.list） */
  holdings: HomeHoldingItem[]
}>()

const router = useRouter()

/** 按持仓盈亏比降序 */
const items = computed(() =>
  [...(props.holdings || [])].sort((a, b) => (b.pnlRatio ?? 0) - (a.pnlRatio ?? 0)),
)

/** 涨跌配色：红涨绿跌（--rise/--fall） */
function pctClass(v?: number | null): string {
  if (v == null) return ''
  return v > 0 ? 'rise' : v < 0 ? 'fall' : ''
}

/** 跳转持仓详情 */
function goHoldingDetail(stockCode: string) {
  router.push({ path: '/holding-detail', query: { stockCode } })
}
</script>

<style scoped>
.hc-list {
  padding: 2px 0;
}

.hc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-bottom: 1px dashed var(--border-light);
  cursor: pointer;
}

.hc-item:last-child {
  border-bottom: none;
}

.hc-item:hover {
  background: var(--info-light);
}

.hc-item__main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}

.hc-item__name {
  font-weight: 500;
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hc-item__code {
  font-size: 11px;
  color: var(--text-tertiary);
}

.hc-item__risk {
  flex-shrink: 0;
}

.hc-item__right {
  flex-shrink: 0;
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.hc-item__pct {
  font-size: 13px;
  font-weight: 600;
  min-width: 64px;
  text-align: right;
}

.hc-item__pnl {
  font-size: 12px;
  min-width: 72px;
  text-align: right;
}
</style>
