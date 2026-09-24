<!--
 * 首页-战法方向模块（看涨 / 看跌 两个独立卡片复用）
 * 数据源：overview.holdings.directions（每股多空战法名列表，来源 stock_strategy_direction 落库明细）
 * 逻辑：按 direction 取对应多/空战法列表 → 命中数降序 → 取前5
 *      看涨=红(danger)、看跌=绿(success)；点击跳转个股详情
-->
<template>
  <BaseCard :title="title" body-padding="0">
    <div v-if="items.length" class="dir-stock-list">
      <div
        v-for="stock in items"
        :key="stock.stockCode"
        class="dir-stock-item"
        @click="goDetail(stock.stockCode)"
      >
        <div class="dir-stock-item__head">
          <span class="dir-stock-item__name">{{ stock.stockName }}</span>
          <span class="dir-stock-item__code">{{ stock.stockCode }}</span>
          <span class="dir-stock-item__count">{{ stock.strategies.length }} 项</span>
        </div>
        <div class="dir-stock-item__strategies">
          <el-tag
            v-for="strategy in stock.strategies"
            :key="strategy"
            size="small"
            effect="plain"
            :class="direction === '看涨' ? 'up' : 'down'"
          >
            {{ strategy }}
          </el-tag>
        </div>
      </div>
    </div>
    <el-empty v-else :description="emptyText" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'DirectionStockCard' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { BaseCard } from '@/components/base'
import type { HomeDirectionStock } from '@/types'

const props = defineProps<{
  /** 方向：看涨 / 看跌（决定取多/空战法列表、配色、标题与空态文案） */
  direction: '看涨' | '看跌'
  /** 持仓股方向聚合（overview.holdings.directions） */
  stocks: HomeDirectionStock[]
}>()

const router = useRouter()

/** 卡片标题 */
const title = computed(() => (props.direction === '看涨' ? '看涨标的' : '看跌标的'))

/** 空态文案 */
const emptyText = computed(() =>
  props.direction === '看涨'
    ? '暂无看涨战法，尚未对持仓股运行 AI 测评'
    : '暂无看跌战法，尚未对持仓股运行 AI 测评',
)

/** 解析后列表：命中的战法按数量降序、取前5（空列表不进入） */
const items = computed(() => {
  if (!Array.isArray(props.stocks)) return []
  return props.stocks
    .map((s) => {
      const strategies = props.direction === '看涨' ? s.bullishStrategies : s.bearishStrategies
      return {
        stockCode: String(s.stockCode || ''),
        stockName: String(s.stockName || ''),
        strategies: (strategies || []).filter(Boolean),
      }
    })
    .filter((s) => s.strategies.length > 0)
    .sort((a, b) => b.strategies.length - a.strategies.length)
    .slice(0, 5)
})

/** 点击股票跳转个股详情 */
function goDetail(stockCode: string) {
  if (!stockCode) return
  router.push({ name: 'StockPoolDetail', query: { stockCode } })
}
</script>

<style scoped>
.dir-stock-list {
  padding: 4px 0;
}

.dir-stock-item {
  padding: 10px;
  border-bottom: 1px solid var(--border-light);
  cursor: pointer;
}

.dir-stock-item:last-child {
  border-bottom: none;
}

.dir-stock-item:hover {
  background: var(--info-light);
}

.dir-stock-item__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.dir-stock-item__name {
  font-weight: 500;
}

.dir-stock-item__code {
  font-size: 12px;
  color: var(--text-secondary);
}

.dir-stock-item__count {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-tertiary);
}

.dir-stock-item__strategies {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}

.up {
  color: var(--el-color-danger);
}

.down {
  color: var(--el-color-success);
}

/* 方向标签边框与文字同色：EP plain 效果默认边框为浅蓝，这里覆盖变量对齐文字色 */
.el-tag.up {
  --el-tag-border-color: var(--el-color-danger);
}

.el-tag.down {
  --el-tag-border-color: var(--el-color-success);
}
</style>