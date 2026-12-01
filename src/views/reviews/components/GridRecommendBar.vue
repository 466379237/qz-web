<template>
  <!-- 网格交易推荐参数条：策略模式切换（立即落库）+ 双模式档位对比 + 推荐档位/警戒价/38战法值/推荐数量，
       一键填充表单；档位与现价均缺失时仅隐藏参数区，模式切换区始终可见 -->
  <div class="grid-recommend">
    <span class="grid-recommend__label">策略模式</span>
    <!-- 模式切换：平衡木（等比缩放）/ 跷跷板（趋势侧不对称），未设置时按平衡木生效 -->
    <el-radio-group
      :model-value="currentStrategyMode"
      size="small"
      :disabled="modeSavingRef"
      @change="handleStrategyModeChange"
    >
      <el-radio-button
        v-for="option in strategyModeOptions"
        :key="option.value"
        :value="option.value"
      >
        {{ option.label }}
      </el-radio-button>
    </el-radio-group>
    <!-- 双模式档位对比：同一基准档位 × 当前市场状态分别按两套系数表计算，深色高亮当前生效项 -->
    <el-tag
      v-for="preview in strategyModePreviews"
      :key="preview.mode"
      size="small"
      :type="preview.mode === currentStrategyMode ? 'warning' : 'info'"
      :effect="preview.mode === currentStrategyMode ? 'dark' : 'plain'"
      class="grid-recommend__tag"
    >
      {{ shortModeLabel(preview.mode) }} 涨{{ preview.up ?? '-' }}/跌{{ preview.down ?? '-' }}
    </el-tag>
    <template v-if="visible">
      <!-- 换行占位：参数区独占一行，避免与模式切换区挤在一起 -->
      <span class="grid-recommend__break" aria-hidden="true"></span>
      <span class="grid-recommend__label">推荐参数</span>
      <el-tag size="small" type="info" effect="plain" class="grid-recommend__tag">档位 {{ adjustedTierText }}</el-tag>
      <el-tag size="small" type="warning" effect="plain" class="grid-recommend__tag">警戒价 {{ warningPriceText }}</el-tag>
      <el-tag size="small" type="primary" effect="plain" class="grid-recommend__tag">MA3 {{ ma3Text }}</el-tag>
      <el-tag size="small" type="warning" effect="plain" class="grid-recommend__tag">MA8 {{ ma8Text }}</el-tag>
      <el-tag size="small" type="info" effect="plain" class="grid-recommend__tag">现价 {{ closeText }}</el-tag>
      <el-tag size="small" :type="diffTagType" effect="plain" class="grid-recommend__tag">相差 {{ diffText }}</el-tag>
      <el-tag size="small" type="success" effect="plain" class="grid-recommend__tag">
        推荐数量 {{ recommendQtyText }}（按 {{ gridAmountRef }} 元）
      </el-tag>
      <el-tooltip content="将推荐档位/基准价(现价)/卖出·买入·冻结数量填入下方表单，保存后生效" placement="top">
        <span>
          <el-button
            type="primary"
            size="small"
            :disabled="!currentClose"
            @click="handleFillRecommend"
          >
            一键填充
          </el-button>
        </span>
      </el-tooltip>
    </template>
  </div>
</template>

<script setup>
defineOptions({ name: 'GridRecommendBar' })

import { computed, onMounted, ref } from 'vue'

const props = defineProps({
  /** strategy=写复盘表单（原行为）；emit=只抛 fill 事件，给条件单弹框用 */
  target: { type: String, default: 'strategy' },
})
const emit = defineEmits({ fill: null })
import { ElMessage } from 'element-plus'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { buildCurrentAiAssessment } from '../reviewFormatters'
import { getSysConfigByKey } from '@/api/sysConfig'
import { updateStockPool } from '@/api/stockPool'
import { splitGridTradingValue } from '@/utils/gridTradingDict'
import { getPriceDigits } from '@/utils/format'
import { STRATEGY_MODES } from '@/constants/marketStatus'

/** 网格金额配置键（常用设置「网格交易」分组） */
const GRID_AMOUNT_CONFIG_KEY = 'grid_trading_amount'
/** 网格金额默认值：配置缺失/非法时兜底，避免主流程失败 */
const DEFAULT_GRID_AMOUNT = 5000

/** 个人复盘共享上下文 */
const {
  currentHolding, currentGridTier, currentWarningPrice,
  aiReviewResult, officialQuote, strategyForm,
  currentMarketStatus, currentBasisTier, currentAdjustedTier, currentStrategyMode,
  strategyModePreviews, stockPoolDataMap,
} = usePersonalReviewContext()

/** 当前股股池数据（模式切换落库需要 stockPoolId，读实时模式判断「未设置」） */
const currentPoolData = computed(() => {
  const code = currentHolding.value?.stockCode
  return code ? stockPoolDataMap.value[code] || null : null
})

/** 模式切换中标记：落库期间禁用单选组，避免连点产生竞态写入 */
const modeSavingRef = ref(false)

/**
 * 模式选项：平衡木在「尚未设置」时标注默认，让用户知道当前虽未落库但按平衡木生效；
 * 一旦存在任何已存模式（平衡木/跷跷板），都不再加默认标注。
 */
const strategyModeOptions = computed(() => [
  {
    value: STRATEGY_MODES.BALANCE_BEAM,
    label: currentPoolData.value?.tradingStrategy ? '平衡木' : '平衡木（默认）',
  },
  { value: STRATEGY_MODES.SEESAW, label: '跷跷板' },
])

/** 模式短名（对比胶囊用，避免「平衡木模式」过长挤占横向空间） */
function shortModeLabel(mode) {
  return mode === STRATEGY_MODES.SEESAW ? '跷跷板' : '平衡木'
}

/**
 * 切换策略模式：立即单字段落库，不依赖「保存」按钮。
 * 为什么立即落库：
 * 1. 模式是后续推荐/一键填充的计算依据，若只写表单，切股时 syncFromData 会用股池数据覆盖表单，选择会丢失；
 * 2. 不调用 saveCurrentStrategy()：它按 getSaveData() 全量提交，会把用户尚未保存的其他表单改动一起写库。
 * 因此这里只 PUT tradingStrategy 一个字段；成功后同步表单与股池缓存，
 * 失败仅提示并由受控绑定（:model-value）自动保持旧值，无需手工回滚。
 * @param {string} mode 目标模式（STRATEGY_MODES 值）
 */
async function handleStrategyModeChange(mode) {
  if (!mode || mode === currentStrategyMode.value) return
  const data = currentPoolData.value
  if (!data?.stockPoolId) {
    ElMessage.warning('未找到该股票的股池记录，模式切换未保存')
    return
  }
  modeSavingRef.value = true
  try {
    await updateStockPool(data.stockPoolId, { tradingStrategy: mode })
    // 同步本地状态：股池缓存驱动 currentStrategyMode/推荐预览，表单同步避免后续保存把模式写回旧值
    data.tradingStrategy = mode
    strategyForm.tradingStrategy = mode
    ElMessage.success(`已切换为${mode}，策略模式已保存`)
  } catch (e) {
    console.error('策略模式保存失败:', e)
    ElMessage.error('策略模式保存失败，请稍后重试')
  } finally {
    modeSavingRef.value = false
  }
}

/** 当前股票的统一 AI 评估结构（与 StockAssessmentCard 同口径） */
const currentAiAssessment = computed(() =>
  buildCurrentAiAssessment(currentHolding.value, aiReviewResult.value, officialQuote.value)
)

/** 38战法维度项的 values（ma3/ma8/close/diffPct/diffChange），缺失返回空对象 */
const ma38Values = computed(() => {
  const list = currentAiAssessment.value?.strategyAnalysis
  if (!Array.isArray(list)) return {}
  const item = list.find((it) => String(it?.dimension || '') === 'ma3ma8')
  if (!item) return {}
  // 统一契约：优先 values（键=输出字段 name），回退旧扁平字段（历史数据兼容）
  return item.values && typeof item.values === 'object' ? item.values : item
})

/** 现价：优先权威日K收盘价，兜底战法 close（口径与 buildCurrentAiAssessment 一致） */
const currentClose = computed(() => {
  const quoteClose = Number(officialQuote.value?.close)
  if (Number.isFinite(quoteClose) && quoteClose > 0) return quoteClose
  const stratClose = Number(ma38Values.value.close)
  if (Number.isFinite(stratClose) && stratClose > 0) return stratClose
  return null
})

/** 网格金额（元）：onMounted 从常用设置读取，默认 5000 */
const gridAmountRef = ref(DEFAULT_GRID_AMOUNT)

onMounted(async () => {
  try {
    const res = await getSysConfigByKey(GRID_AMOUNT_CONFIG_KEY)
    const parsed = Number(res.data?.configValue)
    if (Number.isFinite(parsed) && parsed > 0) gridAmountRef.value = parsed
  } catch (_) { /* 读取失败保留默认值 5000 */ }
})

/** 价格小数位（股票 2 位 / ETF·转债 3 位），随当前持仓类型变化 */
const priceDigits = computed(() => getPriceDigits(currentHolding.value?.stockCode))

/** 文案格式化：数值缺失显示 '-'；价格默认按证券类型取小数位（可显式传 digits 覆盖） */
const fmt = (val, digits = priceDigits.value) => (val == null || !Number.isFinite(Number(val)) ? '-' : Number(val).toFixed(digits))

const warningPriceText = computed(() => fmt(currentWarningPrice.value))
const ma3Text = computed(() => fmt(ma38Values.value.ma3))
const ma8Text = computed(() => fmt(ma38Values.value.ma8))
const closeText = computed(() => fmt(currentClose.value))

/** 相差文案：带符号百分比 + 较昨日放大/缩小（口径与 AI 面板胶囊一致） */
const diffText = computed(() => {
  const raw = Number(ma38Values.value.diffPct)
  if (!Number.isFinite(raw)) return '-'
  const change = ma38Values.value.diffChange
  const suffix = change === '放大' ? ' ↑放大' : change === '缩小' ? ' ↓缩小' : change === '持平' ? ' 持平' : ''
  return `${raw.toFixed(2)}%${suffix}`
})

/** 相差胶囊配色：正=红/多头、负=绿/空头（A股惯例） */
const diffTagType = computed(() => {
  const raw = Number(ma38Values.value.diffPct)
  if (!Number.isFinite(raw)) return 'info'
  return raw > 0 ? 'danger' : raw < 0 ? 'success' : 'info'
})

/** 推荐数量文案：现价缺失时显示 '-' */
const recommendQtyText = computed(() => {
  const qty = calcRecommendQty()
  return qty == null ? '-' : String(qty)
})

/**
 * 推荐数量：金额 ÷ 现价，四舍五入取整到 100 股整手（A股 100 股起买），最低 100 股
 * @returns {number|null} 数量；现价缺失返回 null
 */
function calcRecommendQty() {
  if (!currentClose.value) return null
  const raw = gridAmountRef.value / currentClose.value
  return Math.max(100, Math.round(raw / 100) * 100)
}

/** 模块显隐：档位与现价均有值才展示（沿用冻结点"无记录整体隐藏"模式） */
const visible = computed(() => Boolean(currentGridTier.value || currentClose.value))

/** 展示档位文案：优先「推荐档位×状态系数」修正结果（与弹窗自动改写同口径），
 *  与基准档位有实际差异（状态系数生效）时加注来源 */
const adjustedTierText = computed(() => {
  const adjusted = currentAdjustedTier.value
  const basis = currentBasisTier.value
  if (!adjusted) return currentGridTier.value || '-'
  const text = `涨${adjusted.up}/跌${adjusted.down}`
  const status = currentMarketStatus.value
  const changed = basis && (basis.up !== adjusted.up || basis.down !== adjusted.down)
  return status && changed ? `${text}（按${status}调整）` : text
})

/** 一键填充：档位/基准价(现价)/卖出·买入·冻结数量整组写入表单（仅写模型，随「保存」落库） */
function handleFillRecommend() {
  if (!currentClose.value) {
    ElMessage.warning('现价缺失，无法计算推荐数量')
    return
  }
  // 档位优先取「推荐档位×状态系数」修正结果（与弹窗确认自动改写同口径），
  // 避免一键填充把状态修正冲回原始推荐；无修正结果时回退原始推荐档位
  const tier = currentAdjustedTier.value
    || splitGridTradingValue(currentGridTier.value)
  // target=emit：被「添加条件单」弹框复用时只抛值，不写复盘表单
  if (props.target === 'emit') {
    const sellQtyEmit = calcRecommendQty()
    const buyQtyEmit = Math.max(100, Math.round((sellQtyEmit * 1.5) / 100) * 100)
    emit('fill', {
      basePrice: currentClose.value,
      up: tier?.up,
      down: tier?.down,
      sellQty: sellQtyEmit,
      buyQty: buyQtyEmit,
    })
    ElMessage.success(`已填入网格推荐参数（卖出 ${sellQtyEmit} 股 / 买入 ${buyQtyEmit} 股）`)
    return
  }
  if (tier) {
    strategyForm.gridTradingUp = tier.up
    strategyForm.gridTradingDown = tier.down
  }
  strategyForm.gridBasePrice = currentClose.value
  const sellQty = calcRecommendQty()
  strategyForm.gridSellQty = sellQty
  // 买入数量取卖出数量的 1.5 倍，并按 100 股整手向上取整（A股买入以 100 股为基准）
  const buyQty = Math.max(100, Math.round((sellQty * 1.5) / 100) * 100)
  strategyForm.gridBuyQty = buyQty
  // 冻结数量不参与填充，保持留空（回显原有值不覆盖）
  strategyForm.gridFrozenQty = undefined
  ElMessage.success(`已填充网格推荐参数（卖出 ${sellQty} 股 / 买入 ${buyQty} 股），保存后生效`)
}
</script>

<style scoped>
/* ===== 网格交易推荐参数条 ===== */
.grid-recommend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
  padding: 6px 8px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.grid-recommend__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* 参数区换行占位：占满一行且高度为 0，仅用于把模式切换区与参数区分成两行 */
.grid-recommend__break {
  flex-basis: 100%;
  height: 0;
}

.grid-recommend__tag {
  font-weight: 500;
}
</style>
