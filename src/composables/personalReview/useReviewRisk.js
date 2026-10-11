/**
 * 个人复盘 - 风险/价格/成本域
 * 从 usePersonalReview.js 抽离（拆分计划步骤 3）：
 * 盈亏信息、风险状态、趋势规律匹配、警戒/撤离价格、成本拆解、
 * 「调整最高盈利」预览与提交（锚点重算逻辑与后端 calculateProfitMetrics 对齐）。
 */
import { ref, reactive, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { getDataDicts } from '@/api/dataDict'
import { getCachedDictOptions } from '@/composables/useDataDict'
import { getSysConfigByKey } from '@/api/sysConfig'
import { getGridTradingDictKeyByCode } from '@/utils/gridTradingDict'
import { getPriceDigits } from '@/utils/format'
import { adjustHighestProfit as adjustHighestProfitApi } from '@/api/stockPool'
import { STOCK_PLAN_PROFIT_DICT, STOCK_PLAN_LOSS_DICT } from './noteParser'

/**
 * 盈利模式且止损价低于成本价 -> 命中提交门禁
 * 仅盈利模式启用：止损价应随盈利上移，低于成本则回撤保护过松，禁止提交
 * @param {{ isProfit: boolean, stopLossPrice: number, costPrice: number }} p
 * @returns {boolean}
 */
export function isProfitStopLossBelowCost({ isProfit, stopLossPrice, costPrice }) {
  if (!isProfit) return false          // 仅盈利模式启用本门禁
  const stop = Number(stopLossPrice) || 0
  const cost = Number(costPrice) || 0
  if (!(stop > 0) || !(cost > 0)) return false  // 未设止损走既有「必填止损」门禁，两者分开
  return stop < cost
}

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef} deps.currentHolding 当前股票
 * @param {import('vue').Ref<Array>} deps.holdings 全部持股
 * @param {import('vue').Ref<Object>} deps.stockPoolDataMap 股池数据缓存（本域会写回 warningPrice 等）
 * @param {import('vue').ComputedRef<string>} deps.currentReviewDate 复盘日期
 * @param {object} deps.holdingStore 持仓 store（snapshotHistory）
 * @param {object} deps.strategyForm 策略表单（warningLine/withdrawalLine 双向）
 * @param {Function} deps.syncFromData 策略表单同步函数（调整最高盈利后刷新展示）
 */
export function useReviewRisk({ currentHolding, holdings, stockPoolDataMap, currentReviewDate, holdingStore, strategyForm, syncFromData }) {
  const pnlInfo = computed(() => {
    const h = currentHolding.value
    if (!h) return null
    const pnlRatio = Number(h.pnlRatio)
    if (isNaN(pnlRatio)) return null
    const isProfit = pnlRatio >= 0
    return {
      isProfit,
      text: `${isProfit ? '+' : ''} ${h.unrealizedPnl || 0}(${pnlRatio.toFixed(2)}% )`
    }
  })

  /** 当前股票的风险状态 */
  const currentRiskStatus = computed(() => {
    if (!currentHolding.value?.stockCode) return null
    return stockPoolDataMap.value[currentHolding.value.stockCode] || null
  })

  /**
   * 股票方案字典 key：按计算模型（isProfit）区分
   * 盈利模式 → stock_plan_profit（固利/创高）
   * 亏本模式 → stock_plan_loss（静待/做T/即将放弃）
   */
  const stockPlanDictKey = computed(() => {
    return currentRiskStatus.value?.isProfit === true
      ? STOCK_PLAN_PROFIT_DICT
      : STOCK_PLAN_LOSS_DICT
  })

  /**
   * 危险等级具体原因（与后端 evaluateStockStatus 判定逻辑对齐）
   * 用于在"危险/注意"标签上以 tooltip 形式展示触发原因
   */
  const dangerReasonText = computed(() => {
    const risk = currentRiskStatus.value
    const holding = currentHolding.value
    if (!risk || !holding) return ''
    const drawdown = Number(risk.currentDrawdown) || 0
    const pnlRatio = Number(holding.pnlRatio) || 0
    const warningLine = Number(risk.warningLine) || 0
    const withdrawalLine = Number(risk.withdrawalLine) || 0
    // 1. 盈利回撤触发（highestProfit > 0 时 currentDrawdown 为正数）
    if (drawdown > 0 && withdrawalLine > 0) {
      if (drawdown >= withdrawalLine) {
        return `盈利回撤 ${drawdown.toFixed(2)}%，超过撤离线 ${withdrawalLine}%`
      }
      if (drawdown >= warningLine) {
        return `盈利回撤 ${drawdown.toFixed(2)}%，超过警戒线 ${warningLine}%`
      }
    }
    // 2. 亏损率触发
    if (pnlRatio < 0) {
      if (pnlRatio <= -10) {
        return `亏损率 ${pnlRatio.toFixed(2)}%，达到撤离标准（≤-10%）`
      }
      if (pnlRatio <= -5) {
        return `亏损率 ${pnlRatio.toFixed(2)}%，达到紧急标准（≤-5%）`
      }
    }
    // 3. 兜底
    return risk.stockStatus ? `状态评估为「${risk.stockStatus}」` : ''
  })

  /**
   * 趋势参考字典数据（从 stock_trend_rules 字典加载）
   * dict_value 编码规则：UP_{天数} / DOWN_{天数} / FLAT
   * 例如：UP_3=连涨3天预警，DOWN_8=连跌8天买入，FLAT=横盘待变盘
   */
  const trendRules = ref([])
  async function loadTrendRules() {
    try {
      const res = await getDataDicts('stock_trend_rules')
      trendRules.value = (res.data || []).filter(item => item.dictRowType === 'ITEM' && item.enabled)
    } catch {
      trendRules.value = []
    }
  }

  /**
   * 根据当前股票的 trendType + trendDays 匹配对应的趋势参考规律
   * - 连涨：匹配 UP_{days}（如连涨第3天 → UP_3）
   * - 连跌：匹配 DOWN_{days}（如连跌第8天 → DOWN_8）
   * - 横盘：匹配 FLAT（任意天数均匹配）
   * - 无匹配返回 null（前端不显示趋势参考卡片）
   */
  const matchedTrendRule = computed(() => {
    const trendType = currentHolding.value?.trendType
    const trendDays = currentHolding.value?.trendDays
    if (!trendType || trendType === '无') return null
    if (!trendRules.value.length) return null

    // 构造目标 value
    let targetValue
    if (trendType === '连涨') targetValue = `UP_${trendDays}`
    else if (trendType === '连跌') targetValue = `DOWN_${trendDays}`
    else if (trendType === '横盘') targetValue = 'FLAT'
    else return null

    const matched = trendRules.value.find(item => item.dictValue === targetValue)
    if (!matched) return null

    return {
      label: matched.dictLabel,
      description: matched.description || ''
    }
  })

  /** 当前股票的回跌率展示值 */
  const currentDrawdownFormatted = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return '-'
    const drawdown = stockPoolDataMap.value[code].currentDrawdown
    if (drawdown == null) return '-'
    return `-${Math.abs(drawdown).toFixed(2)}%`
  })

  /** 当前股票的警戒价格 */
  const currentWarningPrice = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].warningPrice
  })

  /** 当前股票的撤离价格 */
  const currentWithdrawalPrice = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].withdrawalPrice
  })

  /** 当前股票的警戒线百分比 */
  const currentWarningLine = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].warningLine
  })

  /** 当前股票的撤离线百分比 */
  const currentWithdrawalLine = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].withdrawalLine
  })

  /** 当前股票的网格交易推荐档位 */
  const currentGridTier = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return ''
    return stockPoolDataMap.value[code].gridTier || ''
  })

  /** 当前股票的实际档位（用户手动选择的 gridTrading 字典标签） */
  const currentGridTradingLabel = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return ''
    const gridTrading = stockPoolDataMap.value[code].gridTrading
    if (!gridTrading) return ''
    // 根据证券代码获取对应的网格交易字典键
    const dictKey = getGridTradingDictKeyByCode(code)
    // 从对应字典查找 dictValue 对应的 dictLabel，找不到时回退显示原始值
    const opts = getCachedDictOptions(dictKey)
    const found = opts.find(o => o.value === gridTrading)
    return found ? found.label : gridTrading
  })

  /**
   * 从快照历史/股池解析总成本与本轮持有成本
   * 优先：与复盘日匹配且 quantity>0 的快照；否则取最近有效快照；再退回股池
   */
  const costBreakdown = computed(() => {
    const holding = currentHolding.value
    if (!holding) {
      return { costPrice: null, totalCost: null, roundHoldingCost: null, brokerCost: null }
    }
    const qty = Number(holding.quantity) || 0
    const costPrice = Number(holding.costPrice)
    const reviewDate = currentReviewDate.value
    const snaps = holdingStore.snapshotHistory || []
    let snap = null
    if (reviewDate) {
      snap = snaps.find(s =>
        Number(s.quantity) > 0 && String(s.snapshotDate || '').slice(0, 10) === reviewDate
      ) || null
    }
    if (!snap) {
      snap = snaps.find(s => Number(s.quantity) > 0) || null
    }

    let totalCost = null
    let roundHoldingCost = null
    if (snap) {
      totalCost = Number(snap.totalCost)
      roundHoldingCost = Number(snap.roundHoldingCost)
      if (!Number.isFinite(totalCost) || totalCost < 0) totalCost = null
      if (!Number.isFinite(roundHoldingCost) || roundHoldingCost < 0) roundHoldingCost = null
    }
    if (totalCost == null || roundHoldingCost == null) {
      const code = holding.stockCode
      const pool = code ? stockPoolDataMap.value[code] : null
      if (roundHoldingCost == null) {
        roundHoldingCost = pool?.roundHoldingCost != null ? Number(pool.roundHoldingCost) : 0
      }
      if (totalCost == null && qty > 0 && Number.isFinite(costPrice) && costPrice > 0) {
        totalCost = Math.round(qty * costPrice * 100) / 100
      }
    }
    const brokerCost = (totalCost != null && roundHoldingCost != null)
      ? Math.max(Math.round((totalCost - roundHoldingCost) * 100) / 100, 0)
      : null
    return {
      costPrice: Number.isFinite(costPrice) && costPrice > 0 ? costPrice : null,
      totalCost,
      roundHoldingCost: Number.isFinite(roundHoldingCost) ? roundHoldingCost : null,
      brokerCost,
    }
  })

  /** 成本价（摊入持有成本后的每股成本），按证券类型取小数位（股票 2 / ETF·转债 3） */
  const costPriceText = computed(() => {
    const v = costBreakdown.value.costPrice
    return v != null ? v.toFixed(getPriceDigits(currentHolding.value?.stockCode)) : '-'
  })

  /** 持有股价成本（券商总成本 = 总成本 - 本轮持有成本） */
  const brokerCostText = computed(() => {
    const v = costBreakdown.value.brokerCost
    return v != null ? v.toFixed(2) : '-'
  })

  /** 持有成本（本轮累计资金占用成本 roundHoldingCost） */
  const holdingCostText = computed(() => {
    const v = costBreakdown.value.roundHoldingCost
    return v != null ? v.toFixed(2) : '-'
  })

  /** 当前股票的股票锁定数量提示文本（用于在"持仓数量"卡片值后追加红色提示） */
  const stockLockText = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return ''
    const data = stockPoolDataMap.value[code]
    if (!data || !data.stockLock || Number(data.stockLock) <= 0) return ''
    return `锁定 ${data.stockLock} 股`
  })

  /** 当前股票的金额锁定提示文本（用于在"总价"卡片值后追加红色提示） */
  const amountLockText = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return ''
    const data = stockPoolDataMap.value[code]
    if (!data || !data.amountLock || Number(data.amountLock) <= 0) return ''
    return `锁定 ${Number(data.amountLock).toFixed(2)} 元`
  })

  /**
   * 按当前策略表单的警戒/撤离线%重算指定股票的警戒价/撤离价（写回 stockPoolDataMap）
   * 公式与后端 calculateProfitMetrics 对齐：盈利模式以最高盈利为锚点，亏损模式以成本总额为锚点
   */
  function recalcWarningPrices(code) {
    const data = stockPoolDataMap.value[code]
    const holding = holdings.value.find(h => h.stockCode === code)
    if (!data || !holding) return
    const costPrice = Number(holding.costPrice)
    const quantity = Number(holding.quantity)
    const warningLine = Number(strategyForm.warningLine)
    const withdrawalLine = Number(strategyForm.withdrawalLine)
    if (!costPrice || !quantity || !warningLine || !withdrawalLine) return

    const totalCost = costPrice * quantity
    const isProfit = data.isProfit === true
    const highestProfit = Number(data.highestProfit) || 0

    let warningPnl, withdrawalPnl
    if (isProfit && highestProfit > 0) {
      // 盈利模式：以历史最高盈利为锚点
      warningPnl = highestProfit * (100 - warningLine) / 100
      withdrawalPnl = highestProfit * (100 - withdrawalLine) / 100
    } else {
      // 亏损模式：以成本总额为锚点
      warningPnl = -totalCost * warningLine / 100
      withdrawalPnl = -totalCost * withdrawalLine / 100
    }

    // 按证券类型保留小数位，与后端落库口径一致（股票 2 位 / ETF·转债 3 位）
    const digits = getPriceDigits(currentHolding.value?.stockCode)
    data.warningPrice = Number((costPrice + warningPnl / quantity).toFixed(digits))
    data.withdrawalPrice = Number((costPrice + withdrawalPnl / quantity).toFixed(digits))
  }

  // ========== 调整最高盈利相关（手动干预锚点，重算警戒/撤离线） ==========

  /** profit_buffer_threshold 缓存（盈利/亏损模式切换阈值，默认 100 元） */
  const adjustProfitBufferRef = ref(100)
  /** 盈利模式 pullback_line 字典默认值 { warningLine, withdrawalLine } */
  const adjustPullbackDefaultsRef = reactive({ warningLine: 40, withdrawalLine: 70 })
  /** 亏损模式 pullback_line_loss 字典默认值 */
  const adjustLossDefaultsRef = reactive({ warningLine: 6, withdrawalLine: 10 })
  /** adjust 操作 loading，用于弹窗按钮 loading 态 */
  const adjustSubmittingRef = ref(false)

  /**
   * 加载「调整最高盈利」相关的配置和字典（与后端 adjustHighestProfit 对齐）
   * - profit_buffer_threshold：区分盈利/亏损模式
   * - pullback_line：盈利模式默认 40_70
   * - pullback_line_loss：亏损模式默认 6_10
   */
  async function loadAdjustPreludeConfigs() {
    try {
      const bufferRes = await getSysConfigByKey('profit_buffer_threshold')
      const parsed = Number(bufferRes.data?.configValue)
      if (!Number.isNaN(parsed) && parsed >= 0) adjustProfitBufferRef.value = parsed
    } catch (_) { /* 加载失败保留默认值 100 */ }
    try {
      const dictRes = await getDataDicts('pullback_line')
      const items = (dictRes.data || []).filter(i => i.dictRowType === 'ITEM' && i.enabled)
      items.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      const parts = String(items[0]?.dictValue || '40_70').split('_')
      adjustPullbackDefaultsRef.warningLine = Number(parts[0]) || 40
      adjustPullbackDefaultsRef.withdrawalLine = Number(parts[1]) || 70
    } catch (_) { /* 失败兜底 */ }
    try {
      const dictRes = await getDataDicts('pullback_line_loss')
      const items = (dictRes.data || []).filter(i => i.dictRowType === 'ITEM' && i.enabled)
      items.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      const parts = String(items[0]?.dictValue || '6_10').split('_')
      adjustLossDefaultsRef.warningLine = Number(parts[0]) || 6
      adjustLossDefaultsRef.withdrawalLine = Number(parts[1]) || 10
    } catch (_) { /* 失败兜底 */ }
  }

  /**
   * 当前股票的最高盈利（计算属性，供指标网格卡片展示和调整弹窗读取）
   */
  const currentHighestProfit = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return null
    const d = stockPoolDataMap.value[code]
    if (!d) return null
    return d.highestProfit != null ? Number(d.highestProfit) : null
  })

  /**
   * 本地预览：给定假设的 highestProfit 值，返回新的模式、线%、价格、回撤等
   * 不发请求，公式与 recalcWarningPrices / 后端 calculateProfitMetrics 严格对齐
   *
   * @param {string} code 股票代码
   * @param {number} inputHighestProfit 用户输入的新最高盈利（任意数字，含负数）
   * @returns {Object|null} 预览对象 { mode, warningLine, withdrawalLine, warningPrice, withdrawalPrice,
   *          currentDrawdown, isProfit, lineChangedWarning, ... }
   */
  function previewAdjustHighestProfit(code, inputHighestProfit) {
    const data = stockPoolDataMap.value[code]
    const holding = holdings.value.find(h => h.stockCode === code)
    if (!data || !holding) return null

    const costPrice = Number(holding.costPrice)
    const quantity = Number(holding.quantity)
    const totalCost = Math.round(costPrice * quantity * 100) / 100
    const unrealizedPnl = Number(holding.unrealizedPnl) || 0
    const pnlRatio = Number(holding.pnlRatio) || 0
    const input = Number(inputHighestProfit)
    if (Number.isNaN(input) || !costPrice || !quantity) return null

    // 1. 新模式判定
    const profitBuffer = adjustProfitBufferRef.value
    const useProfitAnchor = input >= profitBuffer
    const isProfit = input > 0 && useProfitAnchor
    const newMode = useProfitAnchor ? 'profit' : 'loss'

    // 旧模式（基于现存 highestProfit）
    const oldHighestProfit = Number(data.highestProfit) || 0
    const oldUseProfitAnchor = oldHighestProfit >= profitBuffer
    const oldMode = oldUseProfitAnchor ? 'profit' : 'loss'

    // 2. 保护用户自定义线%：旧值 vs 旧模式字典默认不一致 → 视为用户改过，保留
    const oldDefaults = oldUseProfitAnchor ? adjustPullbackDefaultsRef : adjustLossDefaultsRef
    const curW = Number(data.warningLine)
    const curWD = Number(data.withdrawalLine)
    const userChangedWarning = !Number.isNaN(curW) && Math.abs(curW - Number(oldDefaults.warningLine)) > 0.001
    const userChangedWD = !Number.isNaN(curWD) && Math.abs(curWD - Number(oldDefaults.withdrawalLine)) > 0.001

    // 新模式的字典默认值
    const newDefaults = useProfitAnchor ? adjustPullbackDefaultsRef : adjustLossDefaultsRef
    const warningLine = userChangedWarning ? curW : Number(newDefaults.warningLine)
    const withdrawalLine = userChangedWD ? curWD : Number(newDefaults.withdrawalLine)

    // 模式是否切换
    const modeSwitched = oldMode !== newMode

    // 线%变化提示（哪些会被切换成字典默认、哪些保留用户自定义）
    const lineChangedWarning = {
      switched: modeSwitched,
      oldWarning: Number.isNaN(curW) ? Number(oldDefaults.warningLine) : curW,
      newWarning: warningLine,
      oldWithdrawal: Number.isNaN(curWD) ? Number(oldDefaults.withdrawalLine) : curWD,
      newWithdrawal: withdrawalLine,
      userPreservedWarning: userChangedWarning,
      userPreservedWithdrawal: userChangedWD,
    }

    // 3. 重算 currentDrawdown（回撤比例%）
    let currentDrawdown
    if (input > 0) {
      currentDrawdown = Math.round(((input - unrealizedPnl) / input) * 100 * 100) / 100
    } else {
      currentDrawdown = pnlRatio
    }

    // 4. 重算警戒/撤离价格
    let warningPnl, withdrawalPnl
    if (useProfitAnchor) {
      warningPnl = input * (100 - warningLine) / 100
      withdrawalPnl = input * (100 - withdrawalLine) / 100
    } else {
      warningPnl = -totalCost * warningLine / 100
      withdrawalPnl = -totalCost * withdrawalLine / 100
    }
    // 按证券类型保留小数位（股票 2 位 / ETF·转债 3 位），与后端落库口径一致
    const digits = getPriceDigits(currentHolding.value?.stockCode)
    const warningPrice = Number((costPrice + warningPnl / quantity).toFixed(digits))
    const withdrawalPrice = Number((costPrice + withdrawalPnl / quantity).toFixed(digits))

    // 5. 旧值对比（用于预览卡片前后变化）
    const oldWarningPrice = Number(data.warningPrice) || 0
    const oldWithdrawalPrice = Number(data.withdrawalPrice) || 0
    const oldDrawdown = Number(data.currentDrawdown) || 0

    return {
      mode: newMode,
      isProfit,
      warningLine,
      withdrawalLine,
      warningPrice,
      withdrawalPrice,
      currentDrawdown,
      oldMode,
      oldWarningPrice,
      oldWithdrawalPrice,
      oldDrawdown,
      lineChangedWarning,
      unrealizedPnl,
      /** 是否低于当前实际盈亏（用于新一轮持仓的预警提示） */
      belowCurrentUnrealized: input < unrealizedPnl,
    }
  }

  /**
   * 调用后端接口手动调整最高盈利
   * 成功后：用后端返回的完整股池对象替换本地 stockPoolDataMap[code]，
   * 再同步策略表单 warningLine/withdrawalLine 并重算 warningPrice 做幂等保证
   *
   * @param {string} code 股票代码
   * @param {number} newHighestProfit 新的最高盈利值
   * @returns {Promise<StockPoolItem|null>} 落库后的股池记录，失败返回 null
   */
  async function handleAdjustHighestProfit(code, newHighestProfit) {
    if (!code) return null
    adjustSubmittingRef.value = true
    try {
      const res = await adjustHighestProfitApi(code, Number(newHighestProfit))
      if (res.code !== 0 || !res.data) {
        throw new Error(res.message || '调整最高盈利失败')
      }
      const fresh = res.data
      // 用后端返回值全量替换本地缓存，避免预览与落库值不一致的风险；
      // 展开旧值在前保留本地别名（stockPoolId）——后端行对象只有 id，
      // 直接整条替换会丢失 stockPoolId 别名，导致后续策略/市场状态保存被静默跳过
      if (stockPoolDataMap.value && stockPoolDataMap.value[code]) {
        stockPoolDataMap.value = {
          ...stockPoolDataMap.value,
          [code]: { ...stockPoolDataMap.value[code], ...fresh, stockPoolId: fresh.id },
        }
      }
      // 同步策略表单 warningLine / withdrawalLine（模式切换时会变化）
      if (fresh.warningLine != null) strategyForm.warningLine = Number(fresh.warningLine)
      if (fresh.withdrawalLine != null) strategyForm.withdrawalLine = Number(fresh.withdrawalLine)
      // 重算 warningPrice / withdrawalPrice 做幂等同步（多余一次不影响，保险）
      recalcWarningPrices(code)
      // 调用 syncFromData 刷新 BaseForm 表单展示（与策略配置卡片等全量字段保持一致）
      syncFromData(fresh)
      ElMessage.success(res.message || '最高盈利已调整')
      return fresh
    } catch (e) {
      const msg = e?.message || '调整最高盈利失败'
      ElMessage.error(msg)
      return null
    } finally {
      adjustSubmittingRef.value = false
    }
  }

  return {
    pnlInfo, currentRiskStatus, stockPlanDictKey, dangerReasonText,
    trendRules, loadTrendRules, matchedTrendRule,
    currentDrawdownFormatted, currentWarningPrice, currentWithdrawalPrice,
    currentWarningLine, currentWithdrawalLine, currentGridTier, currentGridTradingLabel,
    costBreakdown, costPriceText, brokerCostText, holdingCostText, stockLockText, amountLockText,
    recalcWarningPrices,
    adjustSubmittingRef, currentHighestProfit,
    previewAdjustHighestProfit, handleAdjustHighestProfit, loadAdjustPreludeConfigs,
  }
}
