<!-- 股价走势 + 每日持有股数（双 Y 轴）+ 买卖点 -->
<template>
  <div class="price-trend">
    <div class="price-trend__legend">
      <span><i class="price-trend__dot price-trend__dot--price"></i>股价（左轴）</span>
      <span><i class="price-trend__dot price-trend__dot--holding"></i>持有股数（右轴）</span>
      <span><i class="price-trend__dot price-trend__dot--buy"></i>买入</span>
      <span><i class="price-trend__dot price-trend__dot--sell"></i>卖出</span>
      <span class="price-trend__muted">信号只用当日及以前数据，次日开盘成交</span>
    </div>

    <p v-if="!hasData" class="price-trend__empty">无行情数据</p>
    <svg v-else :viewBox="`0 0 ${width} ${height}`" role="img" aria-label="股价走势与持有股数" class="price-trend__svg">
      <defs>
        <linearGradient id="priceArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2563eb" stop-opacity=".14" />
          <stop offset="1" stop-color="#2563eb" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g>
        <line
          v-for="line in gridLines"
          :key="`g-${line.y}`"
          :x1="pad.l"
          :y1="line.y"
          :x2="width - pad.r"
          :y2="line.y"
          stroke="#eef0f3"
        />
      </g>

      <path :d="priceAreaPath" fill="url(#priceArea)" />
      <path :d="pricePath" fill="none" stroke="#2563eb" stroke-width="2" />
      <path :d="holdingPath" fill="none" stroke="#7c3aed" stroke-width="2" />

      <g>
        <template v-for="trade in markers" :key="`${trade.date}-${trade.side}-${trade.price}`">
          <circle
            v-if="trade.side === 'BUY'"
            :cx="trade.x"
            :cy="trade.y"
            r="4.4"
            fill="#2563eb"
            stroke="#fff"
            stroke-width="1.3"
          >
            <title>{{ trade.date }} 买入 {{ trade.price }}</title>
          </circle>
          <rect
            v-else
            :x="trade.x - 4"
            :y="trade.y - 4"
            width="8"
            height="8"
            rx="1.5"
            fill="#f59e0b"
            stroke="#fff"
            stroke-width="1.2"
          >
            <title>{{ trade.date }} 卖出 {{ trade.price }}</title>
          </rect>
        </template>
      </g>

      <g>
        <text
          v-for="line in gridLines"
          :key="`l-${line.y}`"
          :x="pad.l - 8"
          :y="line.y + 4"
          text-anchor="end"
          fill="#6b7280"
          font-size="10"
        >{{ line.priceLabel }}</text>
      </g>
      <g>
        <text
          v-for="line in gridLines"
          :key="`r-${line.y}`"
          :x="width - pad.r + 8"
          :y="line.y + 4"
          fill="#7c3aed"
          font-size="10"
        >{{ line.positionLabel }}</text>
      </g>

      <text :x="pad.l" :y="height - 12" fill="#6b7280" font-size="10">{{ firstDate }}</text>
      <text :x="width - pad.r" :y="height - 12" text-anchor="end" fill="#6b7280" font-size="10">{{ lastDate }}</text>
    </svg>
    <p class="price-trend__note">
      持有股数按交易日收盘持仓；右轴 0–{{ maxPositionLabel }} 股 · {{ strategyName || '当前策略' }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { StrategyTestTrade } from '@/types/strategy'

const props = defineProps<{
  priceCurve: Array<{ date: string; close: number }>
  positionCurve: Array<{ date: string; position: number }>
  trades: StrategyTestTrade[]
  strategyName?: string
}>()

const width = 960
const height = 300
const pad = { l: 52, r: 72, t: 20, b: 34 }
const innerW = width - pad.l - pad.r
const innerH = height - pad.t - pad.b

const bars = computed(() => (props.priceCurve || []).filter((b) => Number.isFinite(Number(b.close))))
const hasData = computed(() => bars.value.length > 1)

const minClose = computed(() => Math.min(...bars.value.map((b) => Number(b.close))))
const maxClose = computed(() => Math.max(...bars.value.map((b) => Number(b.close))))
const closeSpan = computed(() => Math.max(maxClose.value - minClose.value, 0.01))

const maxPosition = computed(() => {
  const max = Math.max(0, ...(props.positionCurve || []).map((p) => Number(p.position) || 0))
  return Math.max(100, Math.ceil((max * 1.15) / 100) * 100)
})
const maxPositionLabel = computed(() => maxPosition.value.toLocaleString('zh-CN'))

const dateIndex = computed(() => {
  const map = new Map<string, number>()
  bars.value.forEach((b, i) => map.set(String(b.date), i))
  return map
})

function xOf(index: number): number {
  return pad.l + (bars.value.length <= 1 ? innerW / 2 : (index / (bars.value.length - 1)) * innerW)
}
function yOfPrice(close: number): number {
  return pad.t + ((maxClose.value - close) / closeSpan.value) * innerH
}
function yOfPosition(position: number): number {
  return pad.t + (1 - Math.min(Math.max(position, 0), maxPosition.value) / maxPosition.value) * innerH
}

const pricePath = computed(() => {
  if (!bars.value.length) return ''
  return bars.value
    .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOfPrice(Number(b.close)).toFixed(1)}`)
    .join(' ')
})
const priceAreaPath = computed(() => {
  if (!bars.value.length) return ''
  return `${pricePath.value} L ${xOf(bars.value.length - 1).toFixed(1)} ${(pad.t + innerH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(pad.t + innerH).toFixed(1)} Z`
})

const holdingPath = computed(() => {
  const list = props.positionCurve || []
  if (!list.length || !bars.value.length) return ''
  const positionByDate = new Map(list.map((p) => [String(p.date), Number(p.position) || 0]))
  let current = 0
  let d = `M ${xOf(0).toFixed(1)} ${yOfPosition(current).toFixed(1)}`
  bars.value.forEach((b, i) => {
    d += ` H ${xOf(i).toFixed(1)}`
    const next = positionByDate.get(String(b.date))
    if (next != null && next !== current) {
      current = next
      d += ` V ${yOfPosition(current).toFixed(1)}`
    }
  })
  return d
})

const markers = computed(() => {
  const list: Array<{ date: string; side: 'BUY' | 'SELL'; price: number; x: number; y: number }> = []
  for (const trade of props.trades || []) {
    const index = dateIndex.value.get(String(trade.fillDate))
    if (index == null) continue
    list.push({
      date: String(trade.fillDate),
      side: trade.side,
      price: Number(trade.price),
      x: xOf(index),
      y: yOfPrice(Number(bars.value[index].close)),
    })
  }
  return list
})

const gridLines = computed(() =>
  Array.from({ length: 5 }, (_, i) => {
    const ratio = i / 4
    return {
      y: pad.t + ratio * innerH,
      priceLabel: (maxClose.value - ratio * closeSpan.value).toFixed(2),
      positionLabel: Math.round(maxPosition.value - ratio * maxPosition.value).toLocaleString('zh-CN'),
    }
  }),
)

const firstDate = computed(() => bars.value[0]?.date || '')
const lastDate = computed(() => bars.value[bars.value.length - 1]?.date || '')
</script>

<style scoped>
.price-trend { margin: 10px 0 12px; }
.price-trend__legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-bottom: 4px;
}
.price-trend__dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; }
.price-trend__dot--price { background: #2563eb; }
.price-trend__dot--holding { background: #7c3aed; }
.price-trend__dot--buy { background: #2563eb; }
.price-trend__dot--sell { background: #f59e0b; }
.price-trend__muted { color: var(--el-text-color-placeholder); }
.price-trend__svg {
  width: 100%;
  height: auto;
  background: #fff;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
}
.price-trend__empty {
  padding: 28px;
  text-align: center;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border-radius: 8px;
}
.price-trend__note { margin: 4px 0 0; color: var(--el-text-color-placeholder); font-size: 12px; }
</style>
