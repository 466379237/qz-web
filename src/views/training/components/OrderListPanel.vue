<!--
 * 条件单列表：模式 / 状态 / 摘要 / 成交次数 / 剩余有效期 / 预留 / 撤单
-->
<template>
  <div class="order-list">
    <div v-for="order in sortedOrders" :key="order.id" class="order" :class="{ 'order--active': isActive(order) }">
      <div class="order__head">
        <span class="order__title">#{{ order.id }} {{ modeName(order.mode) }}</span>
        <el-tag size="small" :type="statusType(order.status)" effect="plain">
          {{ TRAINING_ORDER_STATUS_LABEL[order.status] }}
        </el-tag>
      </div>
      <div class="order__desc">{{ summary(order) }}</div>
      <div class="order__meta">
        <span>成交 {{ order.fills }}{{ order.maxFills > 1 ? ` / ${order.maxFills}` : '' }} 次</span>
        <span>{{ order.mode === 'time' ? '到点执行' : order.validDays > 0 ? `剩余 ${order.remainingDays} 日` : '训练结束前有效' }}</span>
        <span v-if="order.reservedQty > 0">预留 {{ order.reservedQty }} 股</span>
      </div>
      <div v-if="order.statusReason" class="order__reason">{{ order.statusReason }}</div>
      <el-button v-if="isActive(order)" link type="danger" size="small" @click="emit('cancel', order.id)">撤单</el-button>
    </div>
    <el-empty v-if="!orders.length" description="暂无条件单" :image-size="50" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TRAINING_MODES, TRAINING_ORDER_STATUS_LABEL } from '@/constants/training'
import type { TrainingMode, TrainingOrderStatus, TrainingOrderView } from '@/types'

defineOptions({ name: 'TrainingOrderList' })

const props = defineProps<{ orders: TrainingOrderView[] }>()
const emit = defineEmits<{ cancel: [orderId: number] }>()

const sortedOrders = computed(() =>
  [...props.orders].sort((a, b) => {
    const aActive = isActive(a) ? 0 : 1
    const bActive = isActive(b) ? 0 : 1
    if (aActive !== bActive) return aActive - bActive
    return b.id - a.id
  }),
)

function isActive(order: TrainingOrderView): boolean {
  return order.status === 'pending' || order.status === 'working'
}

function modeName(mode: TrainingMode): string {
  return TRAINING_MODES.find((item) => item.key === mode)?.name || mode
}

function statusType(status: TrainingOrderStatus): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'filled' || status === 'completed') return 'success'
  if (status === 'pending' || status === 'working') return 'warning'
  if (status === 'rejected') return 'danger'
  return 'info'
}

/** 各模式专属文案（与后端 fillPriceRule 口径一致） */
function summary(order: TrainingOrderView): string {
  const p = order.params || {}
  if (order.mode === 'grid') {
    const buyLine = (order.anchorPrice * (1 - Number(p.stepPct) / 100)).toFixed(2)
    const sellLine = (order.anchorPrice * (1 + Number(p.stepPct) / 100)).toFixed(2)
    const sameBar = { skip: '保守跳过', buy_first: '先买后卖', sell_first: '先卖后买' }[order.sameBarPolicy] || '保守跳过'
    return `跌到 ¥${buyLine} 买 ${order.qty} 股；涨到 ¥${sellLine} 卖 ${order.qty} 股。边界 ¥${p.lower}–¥${p.upper}；同日冲突：${sameBar}`
  }
  if (order.mode === 'tp_sl') {
    const parts: string[] = []
    if (order.tpPrice > 0) parts.push(`盈利达到 +${p.tpPct}%（¥${order.tpPrice}）卖出 ${order.qty} 股`)
    if (order.slPrice > 0) parts.push(`亏损达到 -${p.slPct}%（¥${order.slPrice}）卖出 ${order.qty} 股`)
    return `${parts.join('；')}；同日双触发先按止损处理`
  }
  if (order.mode === 'dip_buy') {
    const source = p.dipType === 'drawdown'
      ? `较 ¥${p.refPrice} 回撤 ${p.drawdownPct}%（触发价 ¥${order.targetPrice}）`
      : `跌到 ¥${order.targetPrice}`
    return `${source} 买入 ${order.qty} 股（${p.basis === 'close' ? '收盘确认' : '最低价触及'}）`
  }
  if (order.mode === 'rise_sell') {
    const condition = p.riseType === 'gain'
      ? `较成本上涨 ${p.gainPct}%（目标价 ¥${order.targetPrice}）`
      : `涨到 ¥${order.targetPrice}`
    return `${condition} 卖出 ${order.qty} 股（${p.basis === 'close' ? '收盘确认' : '最高价触及'}）`
  }
  if (order.mode === 'time') {
    const when = p.timeMode === 'after' ? `持有 ${p.afterDays} 个交易日后` : `到 ${p.date}（非交易日顺延）`
    const qtyText = order.qtyMode === 'all' ? '全部可卖持仓' : `${order.qty} 股`
    return `${when}，按${p.pricePoint === 'open' ? '开盘价' : '收盘价'}${order.side === 'buy' ? '买入' : '卖出'} ${qtyText}`
  }
  const basisLabel = { high: '最高价', low: '最低价', close: '收盘' }[p.basis as string] || '最高价'
  return `日${p.type === 'fall' ? '跌幅' : '涨幅'} ≥ ${p.threshold}%（按${basisLabel}）${order.side === 'buy' ? '买入' : '卖出'} ${order.qty} 股`
}
</script>

<style scoped>
.order-list {
  max-height: 320px;
  overflow: auto;
}
.order {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
  margin-bottom: 8px;
  font-size: 12px;
}
.order--active {
  border-color: var(--el-color-primary-light-5);
}
.order__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.order__title {
  font-weight: 600;
}
.order__desc {
  line-height: 1.6;
}
.order__meta {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-secondary);
}
.order__reason {
  margin-top: 4px;
  font-size: 11px;
  color: var(--el-color-warning);
}
</style>
