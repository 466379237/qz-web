/**
 * 个人复盘 - 市场状态域
 * 从 AI 股票分析建议推断市场状态（上升/下跌/震荡/超买/超卖），
 * 切股时与上次保存状态对比：一致不弹、不一致（或首次）弹窗确认；
 * 确认后立即落库 market_status，并按「推荐档位 × 状态系数」自动改写网格涨/跌档位
 * （基准优先取后端涨跌幅推荐算法结果 grid_tier，状态只做单边风险修正）。
 */
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getSysConfigByKey } from '@/api/sysConfig'
import { updateStockPool } from '@/api/stockPool'
import { splitGridTradingValue } from '@/utils/gridTradingDict'
import { inferActiveTypesFromData } from '@/composables/useStrategyConfig'
import {
  DEFAULT_GRID_STATUS_FACTORS,
  inferMarketStatusFromAi,
  resolveGridTierForStatus,
  buildTierAdjustTip,
} from '@/constants/marketStatus'

/** 状态系数配置键（常用设置「网格交易」分组，迁移 148 写入默认值） */
const GRID_STATUS_FACTORS_CONFIG_KEY = 'grid_status_factors'
/** 基准档位最终回退默认（涨 2.2% / 跌 2%，与跌档失焦联动 涨=跌×1.1 口径一致） */
const DEFAULT_BASIS_TIER = { up: 2.2, down: 2 }

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef} deps.currentHolding 当前持股
 * @param {import('vue').ComputedRef} deps.aiReviewResult AI 复盘结果（review.aiReviewResult）
 * @param {import('vue').Ref<object>} deps.stockPoolDataMap 股池数据缓存（key=stockCode）
 * @param {import('vue').Ref<boolean>} deps.stockPoolLoading 股池数据加载中
 * @param {object} deps.strategyForm 策略表单模型（写 gridTradingUp/Down）
 */
export function useMarketStatus({ currentHolding, aiReviewResult, stockPoolDataMap, stockPoolLoading, strategyForm }) {
  /** 状态系数表（sys_configs 读取失败/缺项回退内置默认，保证主流程不因配置问题中断） */
  const gridStatusFactors = ref({ ...DEFAULT_GRID_STATUS_FACTORS })

  /** 市场状态确认弹窗显隐 */
  const marketStatusDialogVisible = ref(false)
  /** 弹窗数据（selected 随弹窗内选择联动，驱动档位预览文案实时更新） */
  const marketStatusDialogState = reactive({
    stockCode: '',
    stockName: '',
    aiStatus: '',
    savedStatus: '',
    selected: '',
  })

  /** 已提示过的股票（会话级去重：含「跳过」与「确认」，切走再切回同一股票不重复弹） */
  const marketStatusPromptedCodes = new Set()

  /** 当前股股池数据 */
  const currentPoolData = computed(() => {
    const code = currentHolding.value?.stockCode
    return code ? stockPoolDataMap.value[code] || null : null
  })

  /** 当前股已保存的市场状态（供 HoldingInfoPanel 标签等展示） */
  const currentMarketStatus = computed(() => currentPoolData.value?.marketStatus || '')

  /** 当前股基准档位：gridTier（涨跌幅推荐算法结果）→ gridTrading（已配置）→ 默认 2.2/2 */
  const currentBasisTier = computed(() => {
    const data = currentPoolData.value
    if (!data) return null
    return splitGridTradingValue(data.gridTier)
      || splitGridTradingValue(data.gridTrading)
      || { ...DEFAULT_BASIS_TIER }
  })

  /** 当前股「基准档位 × 状态系数」结果（GridRecommendBar 一键填充与弹窗预览同口径，
   *  避免一键填充把状态修正冲回原始推荐）；无状态/系数 1 时等于基准原值 */
  const currentAdjustedTier = computed(() =>
    resolveGridTierForStatus({
      basisTier: currentBasisTier.value,
      status: currentMarketStatus.value,
      factors: gridStatusFactors.value,
    })
  )

  /** 当前股 AI 单股分析项（与 buildCurrentAiAssessment 同口径按 code 匹配） */
  const currentAiStock = computed(() => {
    const stocks = aiReviewResult.value?.stocks
    const code = currentHolding.value?.stockCode
    if (!Array.isArray(stocks) || !code) return null
    return stocks.find((s) => String(s?.code) === String(code)) || null
  })

  /** 弹窗档位调整预览文案（随 selected 联动，确认前所见即所得） */
  const marketStatusTierTip = computed(() => {
    if (!marketStatusDialogVisible.value) return ''
    const data = stockPoolDataMap.value[marketStatusDialogState.stockCode]
    const basis = data
      ? (splitGridTradingValue(data.gridTier) || splitGridTradingValue(data.gridTrading) || { ...DEFAULT_BASIS_TIER })
      : null
    const tier = resolveGridTierForStatus({ basisTier: basis, status: marketStatusDialogState.selected, factors: gridStatusFactors.value })
    return buildTierAdjustTip({ basisTier: basis, tier, status: marketStatusDialogState.selected })
  })

  /** 加载状态系数配置（onMounted 调用；解析失败/非法回退内置默认） */
  async function loadGridStatusFactors() {
    try {
      const res = await getSysConfigByKey(GRID_STATUS_FACTORS_CONFIG_KEY)
      const parsed = typeof res.data?.configValue === 'string'
        ? JSON.parse(res.data.configValue)
        : res.data?.configValue
      if (parsed && typeof parsed === 'object') gridStatusFactors.value = parsed
    } catch { /* 读取失败保留内置默认系数表 */ }
  }

  /**
   * 切股时评估是否弹窗：三源就绪（当前股 + 股池数据已载 + AI 可推断）
   * 且本会话未提示过、状态不一致（或首次无保存值）才弹；一致不弹（无变更无需调整）
   */
  function evaluateMarketStatus() {
    if (marketStatusDialogVisible.value) return
    const holding = currentHolding.value
    const code = holding?.stockCode
    if (!code || stockPoolLoading.value) return
    if (marketStatusPromptedCodes.has(code)) return
    const data = stockPoolDataMap.value[code]
    if (!data) return
    const aiStatus = inferMarketStatusFromAi(currentAiStock.value)
    if (!aiStatus) return // AI 无足够依据不弹窗（宁可少弹不误弹）
    const savedStatus = data.marketStatus || ''
    if (savedStatus === aiStatus) return // 状态一致，无需调整
    marketStatusPromptedCodes.add(code)
    marketStatusDialogState.stockCode = code
    marketStatusDialogState.stockName = holding.stockName || ''
    marketStatusDialogState.aiStatus = aiStatus
    marketStatusDialogState.savedStatus = savedStatus
    marketStatusDialogState.selected = aiStatus
    marketStatusDialogVisible.value = true
  }

  // 切股 / AI 结果就绪 / 股池数据加载完成时评估（首次进入页面 currentIndex 不变，由 stockPoolLoading 变化触发）
  watch(
    () => [currentHolding.value?.stockCode, aiReviewResult.value, stockPoolLoading.value],
    () => evaluateMarketStatus(),
  )

  /** 弹窗「本次跳过」：不保存不改档位（会话去重已在弹窗前登记，切回不再弹） */
  function handleMarketStatusSkip() {
    marketStatusDialogVisible.value = false
  }

  /**
   * 弹窗「确认」：保存状态 + 按状态自动改写网格档位
   * - 状态立即落库（事实确认应当即持久，切走/刷新后不再重复弹）
   * - 档位仅写表单模型（与「推荐参数一键填充」同模式），随既有保存链路落库
   * - 仅对该股已启动网格交易时改档位，避免给未启用网格的股票乱填值
   */
  async function handleMarketStatusConfirm(status) {
    marketStatusDialogVisible.value = false
    const code = marketStatusDialogState.stockCode
    const data = code ? stockPoolDataMap.value[code] : null
    if (!status || !data) return
    data.marketStatus = status
    // 网格已启动才改写涨/跌档位（基准回退链与预览文案同口径）
    if (inferActiveTypesFromData(data).includes('gridTrading')) {
      const basis = splitGridTradingValue(data.gridTier)
        || splitGridTradingValue(data.gridTrading)
        || { ...DEFAULT_BASIS_TIER }
      const tier = resolveGridTierForStatus({ basisTier: basis, status, factors: gridStatusFactors.value })
      if (tier) {
        strategyForm.gridTradingUp = tier.up
        strategyForm.gridTradingDown = tier.down
        const tip = buildTierAdjustTip({ basisTier: basis, tier, status })
        ElMessage.success(`市场状态已保存为【${status}】。${tip}，保存后生效`)
      }
    } else {
      ElMessage.success(`市场状态已保存为【${status}】`)
    }
    // 状态立即落库（失败仅提示，不影响档位调整；档位随「下一只/完成」保存链路落库）
    if (data.stockPoolId) {
      try {
        await updateStockPool(data.stockPoolId, { marketStatus: status })
      } catch (e) {
        console.error('市场状态保存失败:', e)
        ElMessage.error('市场状态保存失败，可稍后在保存时重试')
      }
    }
  }

  onMounted(loadGridStatusFactors)
  // 会话级 Set 无定时器，无需额外清理；显式清空以防 composable 复用残留
  onUnmounted(() => marketStatusPromptedCodes.clear())

  return {
    gridStatusFactors,
    marketStatusDialogVisible,
    marketStatusDialogState,
    marketStatusTierTip,
    currentMarketStatus,
    currentBasisTier,
    currentAdjustedTier,
    loadGridStatusFactors,
    handleMarketStatusSkip,
    handleMarketStatusConfirm,
  }
}
