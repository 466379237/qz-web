<!--
 * 条件单列表：模式 / 状态 / 摘要 / 成交次数 / 剩余有效期 / 预留 / 延期 / 撤单
-->
<template>
  <div class="order-list">
    <div v-for="order in sortedOrders" :key="order.id" class="order" :class="{ 'order--active': isActive(order) }">
      <div class="order__head">
        <span class="order__title">#{{ order.id }} {{ modeName(order.mode) }}</span>
        <span class="order__tags">
          <el-tag v-if="order.buyPaused" size="small" type="danger" effect="plain">买入暂停</el-tag>
          <el-tag size="small" :type="statusType(order.status)" effect="plain">
            {{ TRAINING_ORDER_STATUS_LABEL[order.status] }}
          </el-tag>
        </span>
      </div>
      <div class="order__desc">{{ summary(order) }}</div>
      <div class="order__meta">
        <span>成交 {{ order.fills }}{{ order.maxFills > 1 ? ` / ${order.maxFills}` : '' }} 次</span>
        <span>{{ order.validDays > 0 ? `剩余 ${order.remainingDays} 日` : '训练结束前有效' }}</span>
        <span v-if="order.reservedQty > 0">预留 {{ order.reservedQty }} 股</span>
      </div>
      <div v-if="order.buyPaused" class="order__reason">
        买入暂停于 {{ order.buyPausedAt || '-' }}：{{ order.buyPausedReason || '可用资金不足' }}（卖出不受影响）
      </div>
      <div v-else-if="order.buyResumedAt" class="order__reason order__reason--info">
        已于 {{ order.buyResumedAt }} 手动恢复买入
      </div>
      <div v-else-if="order.statusReason" class="order__reason">{{ order.statusReason }}</div>
      <div v-if="isActive(order) || canExtend(order)" class="order__actions">
        <el-button
          v-if="order.buyPaused && isActive(order)"
          link
          type="warning"
          size="small"
          @click="emit('resume-buy', order.id)"
        >
          恢复买入
        </el-button>
        <el-dropdown
          v-if="canExtend(order)"
          trigger="click"
          size="small"
          @command="handleExtendCommand(order.id, $event)"
        >
          <el-button link type="primary" size="small">延期</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="item in TRAINING_EXTEND_DAY_OPTIONS"
                :key="item.value"
                :command="item.value"
              >
                {{ item.label }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button v-if="isActive(order)" link type="danger" size="small" @click="emit('cancel', order.id)">撤单</el-button>
      </div>
    </div>
    <el-empty v-if="!orders.length" description="暂无条件单" :image-size="50" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TRAINING_EXTEND_DAY_OPTIONS, TRAINING_MODES, TRAINING_ORDER_STATUS_LABEL } from '@/constants/training'
import { gridLineAtSide, priceDigitsOf } from '@/utils/trainingGrid'
import type { TrainingMode, TrainingOrderStatus, TrainingOrderView } from '@/types'

defineOptions({ name: 'TrainingOrderList' })

const props = defineProps<{ orders: TrainingOrderView[]; stockCode: string }>()
const emit = defineEmits<{
  cancel: [orderId: number]
  extend: [orderId: number, days: number]
  'resume-buy': [orderId: number]
}>()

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

/** 可延期：未结束且按交易日计有效期（训练结束前有效的单本身不会到期） */
function canExtend(order: TrainingOrderView): boolean {
  return (isActive(order) || order.status === 'expired') && order.validDays > 0
}

function handleExtendCommand(orderId: number, days: unknown): void {
  emit('extend', orderId, Number(days))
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
  // 用字符串比较：历史订单可能带已下线模式（rise_sell），仍要给出摘要避免空白
  switch (String(order.mode)) {
    case 'grid': {
      const stepType = p.stepType === 'price' ? 'price' : p.stepType === 'dayPct' ? 'dayPct' : 'pct'
      // 新单拆成股价每涨/每跌，旧单只有 stepValue/stepPct
      const riseStep = Number(p.riseStepValue ?? p.stepValue ?? p.stepPct)
      const fallStep = Number(p.fallStepValue ?? p.stepValue ?? p.stepPct)
      const digits = priceDigitsOf(props.stockCode)
      const lower = Number(p.lower)
      const upper = Number(p.upper)
      const nextBuy = gridLineAtSide(order.anchorPrice, stepType, riseStep, fallStep, -1, digits)
      const nextSell = gridLineAtSide(order.anchorPrice, stepType, riseStep, fallStep, 1, digits)
      const typeLabel = stepType === 'price'
        ? `按价格差 每涨 ${riseStep} 元 / 每跌 ${fallStep} 元`
        : stepType === 'dayPct'
          ? `按日涨跌幅 每涨 ${riseStep}% / 每跌 ${fallStep}%`
          : `按百分比 每涨 ${riseStep}% / 每跌 ${fallStep}%`
      const money = (v: number) => v.toFixed(digits)
      const buyQty = Number(p.buyQty ?? order.qty)
      const sellQty = Number(p.sellQty ?? order.qty)
      const buyPrice = p.buyPriceType === 'close' ? '收盘价' : '触发价'
      const sellPrice = p.sellPriceType === 'close' ? '收盘价' : '触发价'
      const parts = [
        `${typeLabel}；跌到 ¥${money(nextBuy)} 按${buyPrice}买 ${buyQty} 股；涨到 ¥${money(nextSell)} 按${sellPrice}卖 ${sellQty} 股`,
        `区间 ¥${money(lower)}–¥${money(upper)}；基准价 ¥${money(order.anchorPrice)}`,
      ]
      if (p.multipleOrder) parts.push('跨格倍数委托')
      if (nextBuy < lower - 1e-9) parts.push('买入休眠')
      if (nextSell > upper + 1e-9) parts.push('卖出休眠')
      return parts.join('；')
    }
    case 'tp_sl': {
      const parts: string[] = []
      const custom = p.orderPriceType === 'custom'
      if (order.tpPrice > 0) {
        // 旧单没有独立回落幅度，回退用止盈涨幅展示
        const trailPct = Number(p.tpTrailingPct) > 0 ? Number(p.tpTrailingPct) : Number(p.tpPct)
        const exec = p.tpTrailing
          ? `达到 ¥${order.tpPrice} 后跟踪最高价，回落 ${trailPct}% 卖出`
          : `盈利达到 +${p.tpPct}%（¥${order.tpPrice}）卖出`
        parts.push(`${exec} ${order.qty} 股${custom ? `（委托价 ¥${p.tpOrderPrice}）` : ''}`)
      }
      if (order.slPrice > 0) {
        parts.push(`亏损达到 -${p.slPct}%（¥${order.slPrice}）卖出 ${order.qty} 股${custom ? `（委托价 ¥${p.slOrderPrice}）` : ''}`)
      }
      return `${parts.join('；')}；同日双触发先按止损处理`
    }
    case 'pullback_sell': {
      const digits = priceDigitsOf(props.stockCode)
      const money = (v: number) => v.toFixed(digits)
      const monitor = Number(order.targetPrice)
      const pullback = Number(p.pullbackPct)
      if (!(monitor > 0) || !(pullback > 0)) return '回落卖出参数缺失，请撤销后重建'
      const fillText = p.priceMode === 'close' ? '按收盘价成交' : '按触发价委托'
      const tracking = order.anchorPrice > 0
        ? `；监控中：最高 ¥${money(order.anchorPrice)}，回落触发价 ¥${money(order.anchorPrice * (1 - pullback / 100))}`
        : ''
      return `涨到 ¥${money(monitor)} 后跟踪最高价，从最高点回落 ${pullback}% ${fillText}卖出 ${order.qty} 股${tracking}`
    }
    case 'dip_buy': {
      const digits = priceDigitsOf(props.stockCode)
      const money = (v: number) => v.toFixed(digits)
      const monitor = Number(order.targetPrice)
      const bounce = Number(p.bouncePct)
      if (!(monitor > 0) || !(bounce > 0)) return '旧版下跌买入参数已停用，请撤销后重建'
      const fillText = p.priceMode === 'close' ? '按收盘价成交' : '按触发价委托'
      const tracking = order.anchorPrice > 0
        ? `；监控中：最低 ¥${money(order.anchorPrice)}，反弹触发价 ¥${money(order.anchorPrice * (1 + bounce / 100))}`
        : ''
      return `跌到 ¥${money(monitor)} 后跟踪最低价，从最低点反弹 ${bounce}% ${fillText}买入 ${order.qty} 股${tracking}`
    }
    case 'rise_sell': {
      const condition = p.riseType === 'gain'
        ? `较成本上涨 ${p.gainPct}%（目标价 ¥${order.targetPrice}）`
        : `涨到 ¥${order.targetPrice}`
      return `${condition} 卖出 ${order.qty} 股（${p.basis === 'close' ? '收盘确认' : '最高价触及'}，已下线）`
    }
    default:
      // 历史遗留模式（时间单/日涨跌幅）已下线，不再展示专属摘要
      return ''
  }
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
.order__tags {
  display: flex;
  align-items: center;
  gap: 4px;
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
.order__reason--info {
  color: var(--text-secondary);
}
.order__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}
</style>
