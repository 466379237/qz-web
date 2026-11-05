<!--
 * 价格列：不亏价 / 目标价 + 距现价的点数差
 * 父行展示「代表笔」的数值，并标注笔数与最近成交价；子行展示自身数值。
 * 三组距离全部由后端计算（distBreakevenPct / distTargetPct / distOpenPct），
 * 这里只做文案与颜色映射；现价缺失时统一显示「-」，title 说明原因。
-->
<template>
  <div class="dot-entry-price">
    <template v-if="row.entryType === 'WATCH'">-</template>
    <template v-else>
      <div class="dot-entry-price__main">{{ formatPrice(row.breakevenClosePrice, row.stockCode) }}</div>
      <div
        v-if="breakevenView"
        :class="distanceClass(breakevenView)"
        :title="representativeDistanceTitle"
      >{{ breakevenView.text }}</div>
      <div class="dot-entry-price__sub">目标 {{ formatPrice(row.targetClosePrice, row.stockCode) }}</div>
      <div
        v-if="targetView"
        :class="distanceClass(targetView)"
      >{{ targetView.text }}</div>
      <div
        v-if="openView"
        :class="distanceClass(openView)"
      >{{ openView.text }}</div>
      <div
        v-if="!hasDistance"
        class="dot-entry-price__dist dot-entry-price__dist--neutral"
        :title="missingTitle"
      >距不亏 - · 距目标 - · 距首腿 -<span v-if="missingReasonShort">（{{ missingReasonShort }}）</span></div>
      <div v-if="row.isGroup" class="dot-entry-price__sub dot-entry-price__hint" :title="representativeTitle">
        {{ row.childCount }} 笔 · 合计 {{ row.totalQty ?? 0 }} 股 ·
        最近 {{ formatPrice(selected?.openPrice ?? row.openPrice, row.stockCode) }}
        <span v-if="reachedSummary">· {{ reachedSummary }}</span>
      </div>
      <div v-else-if="row.openQty" class="dot-entry-price__sub">{{ row.openQty }} 股</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatPrice } from '@/utils/format'
import {
  breakevenDistanceView,
  openDistanceView,
  quoteReasonShort,
  quoteReasonText,
  selectedChildOf,
  targetDistanceView,
  targetReachedSummary,
} from '@/utils/doTEntryDisplay'
import type { DoTDistanceView } from '@/utils/doTEntryDisplay'
import type { DoTEntry } from '@/types/doT'

/**
 * 价格列：父行展示「代表笔」的不亏价/目标价，并标注笔数与最近成交价；
 * 子行展示自身价格与首腿数量。无行情时父行退化口径在 title 里说明。
 */
const props = defineProps<{ row: DoTEntry }>()

const selected = computed(() => selectedChildOf(props.row))

/** 父行汇总文案（模板不能直接引用导入函数，需包一层 computed） */
const reachedSummary = computed(() => targetReachedSummary(props.row))

const hasDistance = computed(() => props.row.distBreakevenPct != null)

const breakevenView = computed(() => breakevenDistanceView(props.row.distBreakevenPct ?? null, props.row.direction))
const targetView = computed(() => targetDistanceView(props.row.distTargetPct ?? null, props.row.direction))
const openView = computed(() => openDistanceView(props.row.distOpenPct ?? null))

/** 无现价时三组距离统一显示「-」，此处的 title 与实时行情列同源 */
const missingTitle = computed(() => quoteReasonText(props.row))
/** 距离缺失原因短标签（与实时行情列同源） */
const missingReasonShort = computed(() => quoteReasonShort(props.row))

const representativeTitle = computed(() => {
  if (!props.row.isGroup) return ''
  if (props.row.quote?.currentPrice == null) {
    return `当前无可用行情（${quoteReasonText(props.row)}），已退化为最后登记的一笔`
  }
  return '父行关键价格取离现价最近（最可能先触发）的一笔'
})

/** 父行距离展示的是 selectedChildId 那笔，title 明确口径 */
const representativeDistanceTitle = computed(() => (
  props.row.isGroup ? '距离取「最近那笔」（selectedChildId 对应子行）的数值' : ''
))

/** 颜色映射：A 股口径红涨绿跌（现价高于关键价=红、低于=绿、持平=中性）；≤0.3% 加「贴身」高亮 */
function distanceClass(view: DoTDistanceView): string[] {
  return [
    'dot-entry-price__dist',
    `dot-entry-price__dist--${view.tone}`,
    ...(view.near ? ['dot-entry-price__dist--near'] : []),
  ]
}
</script>

<style scoped>
.dot-entry-price__main {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.dot-entry-price__sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.dot-entry-price__hint {
  color: var(--text-tertiary);
}

.dot-entry-price__dist {
  margin-top: 1px;
  font-size: 11px;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
  /* 窄屏允许换行，避免「已进入目标区，超出 x%」把单元格撑出横向滚动 */
  white-space: normal;
  overflow-wrap: anywhere;
}

.dot-entry-price__dist--rise {
  color: var(--rise);
}

.dot-entry-price__dist--fall {
  color: var(--fall);
}

.dot-entry-price__dist--neutral {
  color: var(--text-tertiary);
}

/* 「贴身」：距触发/目标 ≤0.3%，轻量高亮，不额外占宽 */
.dot-entry-price__dist--near {
  font-weight: 600;
  /* 用背景高亮而不加横向 padding，避免「贴身」状态把单元格撑宽 */
  border-radius: 2px;
  background: var(--warning-light);
}
</style>
