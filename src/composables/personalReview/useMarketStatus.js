/**
 * 个人复盘 - 市场状态域
 * 从 AI 股票分析建议推断市场状态（上升/下跌/震荡/超买/超卖），
 * 切股时与上次保存状态对比：一致不弹；不一致（或首次）且该 AI 建议未处理过（market_status_ack）
 * 才收集到复盘提醒汇总弹窗确认；确认后立即落库 market_status + market_status_ack，
 * 并按「推荐档位 × 状态系数」自动改写网格涨/跌档位（基准优先取后端涨跌幅推荐算法结果 grid_tier，
 * 状态只做单边风险修正）；「保持现状（跳过）」仅落库 market_status_ack，不改状态与档位。
 */
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getSysConfigByKey } from '@/api/sysConfig'
import { updateStockPool } from '@/api/stockPool'
import { splitGridTradingValue } from '@/utils/gridTradingDict'
import { inferActiveTypesFromData } from '@/composables/useStrategyConfig'
import {
  DEFAULT_BALANCE_BEAM_FACTORS,
  DEFAULT_SEESAW_FACTORS,
  STRATEGY_MODES,
  inferMarketStatusFromAi,
  resolveGridTierForStatus,
  buildTierAdjustTip,
  buildConversionAdvice,
} from '@/constants/marketStatus'

/** 状态系数配置键（常用设置「网格交易」分组，迁移 150 写入默认值） */
const GRID_STATUS_FACTORS_CONFIG_KEY = 'grid_status_factors'
/** 跷跷板模式状态系数配置键（常用设置「网格交易」分组，迁移 150 新增） */
const GRID_SEESAW_FACTORS_CONFIG_KEY = 'grid_seesaw_factors'
/** 基准档位最终回退默认（涨 2.2% / 跌 2%，与跌档失焦联动 涨=跌×1.1 口径一致） */
const DEFAULT_BASIS_TIER = { up: 2.2, down: 2 }

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef} deps.currentHolding 当前持股
 * @param {import('vue').Ref<string>} deps.currentStockCode 当前股票代码（切股唯一驱动源）：
 *   必须作为触发源之一——读取 currentHolding.stockCode 时，若初始定位的股票恰为持仓列表首只，
 *   store.currentIndex 的「找不到兜底 0」会让 currentHolding 在赋值前后指向同一对象（无变化），
 *   首次进入页面的 watch 因此不触发（漏弹），改用代码本身即可覆盖初始化场景
 * @param {import('vue').ComputedRef} deps.aiReviewResult AI 复盘结果（review.aiReviewResult）
 * @param {import('vue').Ref<object>} deps.stockPoolDataMap 股池数据缓存（key=stockCode）
 * @param {import('vue').Ref<boolean>} deps.stockPoolLoading 股池数据加载中
 * @param {object} deps.strategyForm 策略表单模型（写 gridTradingUp/Down）
 * @param {object} deps.reminders 复盘提醒收集器（useReviewReminders 返回值，市场状态确认并入汇总弹窗）
 * @param {Set<string>} [deps.sessionPromptedCodes] 会话级去重 Set（跨环节共享，由 Pinia store 提供）：
 *   个人复盘拆分多路由后环节页各自 mount/unmount，本地 Set 会随组件销毁丢失导致重复弹窗，
 *   注入 store 级 Set 后去重记录跨环节存续；未注入时退化为组件本地 Set（原行为）
 */
export function useMarketStatus({ currentHolding, currentStockCode, aiReviewResult, stockPoolDataMap, stockPoolLoading, strategyForm, reminders, sessionPromptedCodes }) {
  /** 平衡木模式状态系数表（sys_configs 读取失败/缺项回退内置默认） */
  const gridStatusFactors = ref({ ...DEFAULT_BALANCE_BEAM_FACTORS })
  /** 跷跷板模式状态系数表（sys_configs 读取失败/缺项回退内置默认） */
  const gridSeesawFactors = ref({ ...DEFAULT_SEESAW_FACTORS })

  const { pendingReminders, remindersDialogVisible, collectReminder, registerReminderHandler } = reminders

  /**
   * 已提示过的股票（会话级去重：含「跳过」与「确认」，切走再切回同一股票不重复弹）
   * 注入 store 级 Set 时跨环节存续（环节页拆分后来回切换不重复弹）；本地 Set 仅供单组件场景
   */
  const useSharedPromptedSet = sessionPromptedCodes instanceof Set
  const marketStatusPromptedCodes = useSharedPromptedSet ? sessionPromptedCodes : new Set()

  /** 当前股股池数据 */
  const currentPoolData = computed(() => {
    const code = currentHolding.value?.stockCode
    return code ? stockPoolDataMap.value[code] || null : null
  })

  /** 当前股已保存的市场状态（供 HoldingInfoPanel 标签等展示） */
  const currentMarketStatus = computed(() => currentPoolData.value?.marketStatus || '')

  /** 当前股策略模式：跷跷板模式按趋势侧不对称缩放，其余（含未选择）按平衡木等比缩放 */
  const currentStrategyMode = computed(() =>
    currentPoolData.value?.tradingStrategy === STRATEGY_MODES.SEESAW
      ? STRATEGY_MODES.SEESAW
      : STRATEGY_MODES.BALANCE_BEAM
  )

  /** 当前股基准档位：gridTier（涨跌幅推荐算法结果）→ gridTrading（已配置）→ 默认 2.2/2 */
  const currentBasisTier = computed(() => {
    const data = currentPoolData.value
    if (!data) return null
    return splitGridTradingValue(data.gridTier)
      || splitGridTradingValue(data.gridTrading)
      || { ...DEFAULT_BASIS_TIER }
  })

  /** 当前股「基准档位 × 状态系数」结果（GridRecommendBar 一键填充与弹窗预览同口径，
   *  避免一键填充把状态修正冲回原始推荐）；无状态/系数 1 时等于基准原值。
   *  按当前股策略模式选择系数表：平衡木（默认）等比缩放，跷跷板趋势侧不对称缩放 */
  const currentAdjustedTier = computed(() =>
    resolveGridTierForStatus({
      basisTier: currentBasisTier.value,
      status: currentMarketStatus.value,
      factors: currentStrategyMode.value === STRATEGY_MODES.SEESAW
        ? gridSeesawFactors.value
        : gridStatusFactors.value,
      strategy: currentStrategyMode.value,
    })
  )

  /**
   * 双模式推荐档位预览：同一基准档位 × 当前市场状态，分别按平衡木/跷跷板系数表计算，
   * 供网格推荐条同时展示两种模式的结果并高亮当前生效项（切换前即可对比差异）。
   * 只做展示口径，不写任何表单/后端字段；无基准或无状态时两种模式结果相同（等于基准）。
   */
  const strategyModePreviews = computed(() => {
    const basis = currentBasisTier.value
    const status = currentMarketStatus.value
    const build = (mode, factors) => {
      const tier = resolveGridTierForStatus({ basisTier: basis, status, factors, strategy: mode })
      return { mode, up: tier?.up ?? null, down: tier?.down ?? null }
    }
    return [
      build(STRATEGY_MODES.BALANCE_BEAM, gridStatusFactors.value),
      build(STRATEGY_MODES.SEESAW, gridSeesawFactors.value),
    ]
  })

  /** 当前股 AI 单股分析项（与 buildCurrentAiAssessment 同口径按 code 匹配） */
  const currentAiStock = computed(() => {
    const stocks = aiReviewResult.value?.stocks
    const code = currentHolding.value?.stockCode
    if (!Array.isArray(stocks) || !code) return null
    return stocks.find((s) => String(s?.code) === String(code)) || null
  })

  /** 汇总弹窗内首个未处理的市场状态提醒项（档位预览与其联动） */
  const pendingMarketStatusItem = computed(() =>
    pendingReminders.value.find(r => r.kind === 'marketStatus' && !r.handled) || null
  )

  /** 弹窗档位调整预览文案（随弹窗内 selected 选择联动，确认前所见即所得） */
  const marketStatusTierTip = computed(() => {
    if (!remindersDialogVisible.value) return ''
    const item = pendingMarketStatusItem.value
    if (!item) return ''
    const { stockCode, selected } = item.payload
    const data = stockCode ? stockPoolDataMap.value[stockCode] : null
    const basis = data
      ? (splitGridTradingValue(data.gridTier) || splitGridTradingValue(data.gridTrading) || { ...DEFAULT_BASIS_TIER })
      : null
    // 弹窗预览按弹窗股票自身的策略模式选系数表（避免切股后用错当前股策略）
    const strategy = data?.tradingStrategy === STRATEGY_MODES.SEESAW
      ? STRATEGY_MODES.SEESAW
      : STRATEGY_MODES.BALANCE_BEAM
    const tier = resolveGridTierForStatus({
      basisTier: basis,
      status: selected,
      factors: strategy === STRATEGY_MODES.SEESAW
        ? gridSeesawFactors.value
        : gridStatusFactors.value,
      strategy,
    })
    return buildTierAdjustTip({ basisTier: basis, tier, status: selected })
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

    try {
      const res = await getSysConfigByKey(GRID_SEESAW_FACTORS_CONFIG_KEY)
      const parsed = typeof res.data?.configValue === 'string'
        ? JSON.parse(res.data.configValue)
        : res.data?.configValue
      if (parsed && typeof parsed === 'object') gridSeesawFactors.value = parsed
    } catch { /* 读取失败保留内置默认系数表 */ }
  }

  /**
   * 切股时评估是否收集提醒：三源就绪（当前股 + 股池数据已载 + AI 可推断）
   * 且本会话未提示过、状态不一致（或首次无保存值）、且该 AI 建议未被处理过（market_status_ack）才收集；
   * 状态一致 / 同一建议已处理过均不收集（无变更或无需重复确认）
   */
  function evaluateMarketStatus() {
    const holding = currentHolding.value
    const code = holding?.stockCode
    if (!code || stockPoolLoading.value) return
    // 已完成复盘的股票不再打扰（复盘完成后重新进入查看时不弹）
    if (holding?.personalReviewStatus === 'COMPLETED') return
    if (marketStatusPromptedCodes.has(code)) return
    const data = stockPoolDataMap.value[code]
    if (!data) return
    const aiStatus = inferMarketStatusFromAi(currentAiStock.value)
    if (!aiStatus) return // AI 无足够依据不弹窗（宁可少弹不误弹）
    const savedStatus = data.marketStatus || ''
    if (savedStatus === aiStatus) return // 状态一致，无需调整
    // 同一 AI 建议已处理过（确认/跳过均落库 market_status_ack）：跨会话不再重复提醒，
    // 仅当 AI 建议变化且仍与已保存状态不一致时才重新收集
    const ackStatus = data.marketStatusAck || ''
    if (ackStatus === aiStatus) return
    marketStatusPromptedCodes.add(code)
    collectReminder({
      kind: 'marketStatus',
      level: 'info',
      title: '市场状态确认',
      message: `股票「${holding.stockName || ''}（${code}）」市场状态可能已变更：AI 分析建议「${aiStatus}」；${savedStatus ? `上次保存为「${savedStatus}」` : '尚未设置过市场状态'}。请确认或修改后保存。`,
      payload: {
        stockCode: code,
        stockName: holding.stockName || '',
        aiStatus,
        savedStatus,
        selected: aiStatus,
        strategyMode: currentStrategyMode.value,
      },
      // 去重键随提醒入队；若弹窗被直接关闭/页面卸载（未处理）由收集器回滚，下次仍能提示
      dedupeSet: marketStatusPromptedCodes,
      dedupeKey: code,
    })
  }

  // 切股 / AI 结果就绪 / 股池数据加载完成时评估
  // 触发源含 currentStockCode（切股唯一事实源）：首次进入页面时由「空 → 目标代码」的真实变化触发，
  // 避免只监听 currentHolding.stockCode 时因「序号兜底 0、首只股票前后无变化」导致首屏漏弹
  watch(
    () => [currentStockCode.value, currentHolding.value?.stockCode, aiReviewResult.value, stockPoolLoading.value],
    () => evaluateMarketStatus(),
  )

  /**
   * 汇总弹窗市场状态区块动作处理：
   * - skip（保持现状）：不改动已保存状态与网格档位，仅把本条 AI 建议落库到 market_status_ack
   *   （跨会话去重：同一建议不再重复提醒，AI 建议变化后才重新提醒）
   * - confirm（确认）：保存状态 + 按状态自动改写网格档位（按该股策略模式选系数表）
   *   - 状态与"已处理建议"（market_status_ack）立即落库（事实确认应当即持久，切走/刷新后不再重复弹）
   *   - 档位仅写表单模型（与「推荐参数一键填充」同模式），随既有保存链路落库
   *   - 仅对该股已启动网格交易时改档位，避免给未启用网格的股票乱填值
   *   - 跷跷板模式下状态发生趋势转换时，附加展示调仓建议（buildConversionAdvice）
   */
  registerReminderHandler('marketStatus', async (reminder, action) => {
    const code = reminder.payload?.stockCode
    const data = code ? stockPoolDataMap.value[code] : null
    const aiStatus = reminder.payload?.aiStatus || ''
    if (!data) return

    // 保持现状：不改动已保存状态，仅记录本条 AI 建议已处理（跨会话不再重复提醒同一建议）
    if (action === 'skip') {
      data.marketStatusAck = aiStatus
      if (!data.stockPoolId) {
        ElMessage.warning('未找到该股票的股池记录，市场状态处理未被保存')
        return
      }
      try {
        await updateStockPool(data.stockPoolId, { marketStatusAck: aiStatus })
      } catch (e) {
        console.error('市场状态处理记录保存失败:', e)
        ElMessage.error('市场状态处理记录保存失败，可稍后重试')
      }
      return
    }
    if (action !== 'confirm') return

    const status = reminder.payload?.selected
    if (!status) return
    data.marketStatus = status
    // 记录已处理的 AI 建议（与所选状态无关）：即使用户选择与 AI 建议不同，同一建议也不再重复提醒
    data.marketStatusAck = aiStatus
    // 网格已启动才改写涨/跌档位（基准回退链与预览文案同口径，策略模式同口径选系数表）
    // 且只允许改写「当前展示股票」的表单：提醒可能因页面操作滞后而在切股后才处理，
    // 直接写 strategyForm 会把 A 股的档位写进 B 股（串股），故非当前股仅落库状态
    const gridActive = inferActiveTypesFromData(data).includes('gridTrading')
    const isCurrentStock = currentHolding.value?.stockCode === code
    if (gridActive && isCurrentStock) {
      const basis = splitGridTradingValue(data.gridTier)
        || splitGridTradingValue(data.gridTrading)
        || { ...DEFAULT_BASIS_TIER }
      const strategy = data.tradingStrategy === STRATEGY_MODES.SEESAW
        ? STRATEGY_MODES.SEESAW
        : STRATEGY_MODES.BALANCE_BEAM
      const tier = resolveGridTierForStatus({
        basisTier: basis,
        status,
        factors: strategy === STRATEGY_MODES.SEESAW
          ? gridSeesawFactors.value
          : gridStatusFactors.value,
        strategy,
      })
      if (tier) {
        strategyForm.gridTradingUp = tier.up
        strategyForm.gridTradingDown = tier.down
        const tip = buildTierAdjustTip({ basisTier: basis, tier, status })
        // 跷跷板模式 + 趋势转换节点：附加调仓建议文案
        const advice = strategy === STRATEGY_MODES.SEESAW
          ? buildConversionAdvice(reminder.payload.savedStatus, status)
          : ''
        ElMessage.success(`市场状态已保存为【${status}】。${tip}，保存后生效${advice ? `。${advice}` : ''}`)
      } else {
        ElMessage.success(`市场状态已保存为【${status}】`)
      }
    } else if (gridActive) {
      ElMessage.success(`市场状态已保存为【${status}】；该股当前未展示，网格档位未调整`)
    } else {
      ElMessage.success(`市场状态已保存为【${status}】`)
    }
    // 状态与"已处理建议"立即落库（失败仅提示，不影响档位调整；档位随「下一只/完成」保存链路落库）
    if (data.stockPoolId) {
      try {
        await updateStockPool(data.stockPoolId, { marketStatus: status, marketStatusAck: aiStatus })
      } catch (e) {
        console.error('市场状态保存失败:', e)
        ElMessage.error('市场状态保存失败，可稍后在保存时重试')
      }
    } else {
      ElMessage.warning('未找到该股票的股池记录，市场状态未被保存')
    }
  })

  onMounted(loadGridStatusFactors)
  // 会话级 Set 无定时器，无需额外清理；本地 Set 组件卸载时清空防复用残留，
  // store 注入的共享 Set 保留（跨环节存续，由 store 切换复盘时统一清理）
  if (!useSharedPromptedSet) {
    onUnmounted(() => marketStatusPromptedCodes.clear())
  }

  return {
    gridStatusFactors,
    gridSeesawFactors,
    marketStatusTierTip,
    currentMarketStatus,
    currentStrategyMode,
    currentBasisTier,
    currentAdjustedTier,
    strategyModePreviews,
    loadGridStatusFactors,
    // 供环节2 页初始化末尾显式补评估（首屏定位到持仓首只时 watch 无变化场景）
    evaluateMarketStatus,
  }
}
