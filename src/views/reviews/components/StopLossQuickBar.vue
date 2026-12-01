<template>
  <!-- 止盈止损一键填充条：选择止损价来源（警戒线/撤离线/MA8/自定义）→ 预览止损价·持仓数·预计亏损 → 一键填充表单 -->
  <div class="stop-loss-quick">
    <div class="stop-loss-quick__head">
      <span class="stop-loss-quick__label">止损来源</span>
      <!-- 单选来源：价格≥现价（已跌破）或无数据的来源置灰禁用 -->
      <el-radio-group v-model="activeSourceRef" size="small">
        <el-tooltip
          v-for="src in sources"
          :key="src.key"
          :content="src.disabled ? src.disabledReason : `止损价 ${src.priceText}`"
          placement="top"
        >
          <el-radio-button :value="src.key" :disabled="src.disabled">
            {{ src.label }}<span v-if="src.priceText" class="stop-loss-quick__src-price"> {{ src.priceText }}</span>
          </el-radio-button>
        </el-tooltip>
      </el-radio-group>
      <!-- 自定义来源：显示价格输入框（本地临时值，不持久化，切股重置） -->
      <el-input-number
        v-if="activeSourceRef === 'CUSTOM'"
        v-model="customPriceRef"
        :min="0"
        :precision="priceDigits"
        :controls="false"
        size="small"
        placeholder="自定义价"
        class="stop-loss-quick__custom-input"
      />
    </div>
    <div class="stop-loss-quick__preview">
      <span class="stop-loss-quick__item">
        <span class="stop-loss-quick__item-label">止损价</span>
        <span class="stop-loss-quick__item-value">{{ resolvedPriceText }}</span>
      </span>
      <span class="stop-loss-quick__item">
        <span class="stop-loss-quick__item-label">持仓数</span>
        <span class="stop-loss-quick__item-value">{{ holdingQtyText }}</span>
      </span>
      <span class="stop-loss-quick__item">
        <span class="stop-loss-quick__item-label">预计亏损</span>
        <span class="stop-loss-quick__item-value" :class="estLossClass">{{ estLossText }}</span>
      </span>
      <el-tooltip :content="fillTip" placement="top">
        <span>
          <el-button
            type="primary"
            size="small"
            :disabled="!canFill"
            @click="handleFill"
          >
            一键填充
          </el-button>
        </span>
      </el-tooltip>
    </div>
  </div>
</template>

<script setup>
defineOptions({ name: 'StopLossQuickBar' })

import { computed, ref, watch } from 'vue'

const props = defineProps({
  /** strategy=写复盘表单（原行为）；emit=只抛 fill 事件，给条件单弹框用 */
  target: { type: String, default: 'strategy' },
})
const emit = defineEmits({ fill: null })
import { ElMessage } from 'element-plus'
import { isChannelStockSource } from '@/constants/strategyConfig'
import { getPriceDigits } from '@/utils/format'
import { parsePriceRange } from '@/composables/useHoldingTrendCharts'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { buildCurrentAiAssessment } from '../reviewFormatters'

/** 个人复盘共享上下文 */
const {
  strategyForm, currentHolding,
  currentWarningPrice, currentWithdrawalPrice,
  officialQuote, aiReviewResult,
} = usePersonalReviewContext()

/** 当前持仓的价格小数位（股票 2 位 / ETF·转债 3 位），驱动自定义止损价输入精度与展示 */
const priceDigits = computed(() => getPriceDigits(currentHolding.value?.stockCode))

/** 止损来源选项定义（key 与后端 stop_loss_source 落库值一致）；「推荐」仅在渠道商来源且止损区间有值时动态追加 */
const BASE_SOURCE_DEFS = [
  { key: 'WARNING', label: '警戒线' },
  { key: 'WITHDRAWAL', label: '撤离线' },
  { key: 'MA8', label: 'MA8' },
  { key: 'CUSTOM', label: '自定义' },
]

/** 渠道商推荐止损价：止损区间下限（更保守）；非渠道商或无有效区间返回 null */
const recommendPrice = computed(() => {
  const range = parsePriceRange(strategyForm.channelStopLossRange)
  const low = range?.low
  return low && Number.isFinite(Number(low)) && Number(low) > 0 ? Number(low) : null
})

/** 是否展示「推荐」来源：股票来源为渠道商（非自选）且止损区间有值 */
const recommendAvailable = computed(
  () => isChannelStockSource(strategyForm.stockSource) && recommendPrice.value != null
)

/** 当前股票的止损来源选项列表（「推荐」按条件动态追加在末尾） */
const sourceDefs = computed(() => [
  ...BASE_SOURCE_DEFS,
  ...(recommendAvailable.value ? [{ key: 'RECOMMEND', label: '推荐' }] : []),
])

/** 当前股票的统一 AI 评估结构（与 GridRecommendBar 同口径，MA8 取自其 strategyAnalysis） */
const currentAiAssessment = computed(() =>
  buildCurrentAiAssessment(currentHolding.value, aiReviewResult.value, officialQuote.value)
)

/** 38战法维度项的 values（ma3/ma8/close/diffPct/diffChange），缺失返回空对象（与 GridRecommendBar 同口径） */
const ma38Values = computed(() => {
  const list = currentAiAssessment.value?.strategyAnalysis
  if (!Array.isArray(list)) return {}
  const item = list.find((it) => String(it?.dimension || '') === 'ma3ma8')
  if (!item) return {}
  return item.values && typeof item.values === 'object' ? item.values : item
})

/** 现价：优先权威日K收盘价，兜底战法 close（与 GridRecommendBar 一致） */
const currentClose = computed(() => {
  const quoteClose = Number(officialQuote.value?.close)
  if (Number.isFinite(quoteClose) && quoteClose > 0) return quoteClose
  const stratClose = Number(ma38Values.value.close)
  if (Number.isFinite(stratClose) && stratClose > 0) return stratClose
  return null
})

/** 各来源解析出的止损价（CUSTOM 取本地输入，RECOMMEND 取渠道商止损区间下限） */
const sourcePriceMap = computed(() => ({
  WARNING: toPrice(currentWarningPrice.value),
  WITHDRAWAL: toPrice(currentWithdrawalPrice.value),
  MA8: toPrice(ma38Values.value.ma8),
  CUSTOM: toPrice(customPriceRef.value),
  RECOMMEND: toPrice(recommendPrice.value),
}))

/** 数值转有效价格（非法/≤0 返回 null） */
function toPrice(val) {
  const n = Number(val)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** 价格文案：按证券类型取小数位（股票 2 位 / ETF·转债 3 位），缺失 '-' */
function priceText(val) {
  return val == null ? '-' : Number(val).toFixed(getPriceDigits(currentHolding.value?.stockCode))
}

/**
 * 来源列表（含禁用判定）：
 * - 无数据 → 禁用（原因「暂无该价位数据」）
 * - 现价有效且 来源价 ≥ 现价 → 禁用（止损价应低于现价，原因「当前价已跌破该价位」）
 * - CUSTOM 不受禁用限制（始终可选，填价后可填充）
 */
const sources = computed(() => {
  const close = currentClose.value
  const prices = sourcePriceMap.value
  return sourceDefs.value.map((def) => {
    const price = prices[def.key]
    let disabled = false
    let disabledReason = ''
    if (def.key !== 'CUSTOM') {
      if (price == null) {
        disabled = true
        disabledReason = '暂无该价位数据'
      } else if (close != null && price >= close) {
        disabled = true
        disabledReason = '当前价已跌破该价位，止损价应低于现价'
      }
    }
    return { ...def, price, priceText: priceText(price), disabled, disabledReason }
  })
})

/** 当前选中来源 key：初始回显上次保存值，切股（syncFromData 改 strategyForm.stopLossSource）时同步 */
const activeSourceRef = ref(strategyForm.stopLossSource || '')
watch(() => strategyForm.stopLossSource, (val) => { activeSourceRef.value = val || '' })

/** 自定义价（本地临时，不持久化；切股重置避免残留） */
const customPriceRef = ref()
watch(() => currentHolding.value?.stockCode, () => { customPriceRef.value = undefined })

/** 当前选中来源最终止损价 */
const resolvedPrice = computed(() => {
  const src = sources.value.find((s) => s.key === activeSourceRef.value)
  return src ? src.price : null
})
const resolvedPriceText = computed(() => priceText(resolvedPrice.value))

/** 持仓数量（委托数量来源） */
const holdingQty = computed(() => {
  const q = Number(currentHolding.value?.quantity)
  return Number.isFinite(q) && q > 0 ? q : null
})
const holdingQtyText = computed(() => (holdingQty.value == null ? '-' : String(holdingQty.value)))

/** 成本价（预估亏损基准） */
const costPrice = computed(() => toPrice(currentHolding.value?.costPrice))

/**
 * 预计亏损 = (止损价 − 成本价) × 持仓数量（相对成本价口径，用户确认）
 * 负值=亏损、正值=盈利；任一要素缺失返回 null
 */
const estLoss = computed(() => {
  const p = resolvedPrice.value
  const c = costPrice.value
  const q = holdingQty.value
  if (p == null || c == null || q == null) return null
  return Math.round((p - c) * q * 100) / 100
})
const estLossText = computed(() => {
  if (estLoss.value == null) return '-'
  const v = estLoss.value
  return `${v > 0 ? '+' : ''}${v.toFixed(2)} 元`
})
/** 配色：亏损绿、盈利红（A股红涨绿跌），缺失/零灰 */
const estLossClass = computed(() => {
  if (estLoss.value == null || estLoss.value === 0) return 'is-flat'
  return estLoss.value < 0 ? 'is-loss' : 'is-profit'
})

/** 可填充条件：已选来源 + 该来源未禁用 + 解析出有效价 + 持仓数有效 */
const selectedSource = computed(() => sources.value.find((s) => s.key === activeSourceRef.value) || null)
const canFill = computed(() => {
  const src = selectedSource.value
  return Boolean(src && !src.disabled && src.price != null && holdingQty.value != null)
})

/** 按钮提示文案：说明禁用原因或填充动作 */
const fillTip = computed(() => {
  if (!activeSourceRef.value) return '请先选择止损来源'
  const src = selectedSource.value
  if (src?.disabled) return src.disabledReason
  if (src && src.price == null) return '请填写自定义止损价'
  if (holdingQty.value == null) return '当前无持仓数量，无法填充委托数量'
  return '将止损价与委托数量（=持仓数）填入下方表单，保存后生效'
})

/** 一键填充：止损价 + 委托数量（=持仓数）+ 来源（记忆用）写入表单模型，随原「保存」落库 */
function handleFill() {
  const src = selectedSource.value
  if (!canFill.value || !src) {
    ElMessage.warning(fillTip.value)
    return
  }
  // target=emit：本组件被「添加条件单」弹框复用时，只把值抛给弹框，不写复盘表单
  if (props.target === 'emit') {
    emit('fill', { price: src.price, qty: holdingQty.value, source: src.key })
    ElMessage.success(`已填入止损价 ${priceText(src.price)}、委托数量 ${holdingQty.value} 股`)
    return
  }
  strategyForm.stopLossPrice = src.price
  strategyForm.orderQuantity = holdingQty.value
  strategyForm.stopLossSource = src.key
  ElMessage.success(`已填充止损价 ${priceText(src.price)}、委托数量 ${holdingQty.value} 股，保存后生效`)
}
</script>

<style scoped>
/* ===== 止盈止损一键填充条 ===== */
.stop-loss-quick {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 8px;
  padding: 6px 8px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.stop-loss-quick__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.stop-loss-quick__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* 来源按钮内的价格：品牌色，与 label 区分；价格与来源标签间距 10px */
.stop-loss-quick__src-price {
  font-weight: 500;
  color: #0f50d2;
  margin-left: 10px;
  margin-right: 0;
  font-size: 14px;
}

.stop-loss-quick__custom-input {
  width: 110px;
}

.stop-loss-quick__preview {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
}

.stop-loss-quick__item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.stop-loss-quick__item-label {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.stop-loss-quick__item-value {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* 预计亏损配色：亏损绿、盈利红（A股红涨绿跌） */
.stop-loss-quick__item-value.is-loss {
  color: var(--el-color-success);
}

.stop-loss-quick__item-value.is-profit {
  color: var(--el-color-danger);
}

.stop-loss-quick__item-value.is-flat {
  color: var(--el-text-color-secondary);
}
</style>
