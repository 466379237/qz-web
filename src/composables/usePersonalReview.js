/**
 * usePersonalReview 个人复盘页面 Composable
 * 提取 PersonalReview.vue 中的所有业务逻辑，包括状态管理、计算属性、方法等
 */
import { ref, reactive, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHoldingStore } from '@/stores/holding'
import { useLayoutStore } from '@/stores/layout'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getReviewDetail,
  saveHoldingReview,
  batchCompleteHoldings,
  saveHoldingAiResult as apiSaveHoldingAiResult,
} from '@/api/review'
import { getStockPoolByCode, updateStockPool } from '@/api/stockPool'
import { getChannelList, getChannelStocks } from '@/api/channel'
import { getConceptBoardList } from '@/api/conceptBoard'
import { REVIEW_PHASES } from '@/constants/reviewPhases'
import { useStrategyConfig } from '@/composables/useStrategyConfig'
import { isChannelStockSource, normalizeStockSource } from '@/constants/strategyConfig'
import { sortReviewHoldingsBySuggestion } from '@/utils/reviewHoldingSort'
import { useStockIndicator } from '@/composables/useStockIndicator'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'
import { getSysConfigByKey } from '@/api/sysConfig'
import { SCORE_TAG, formatScoreLine } from '@/utils/stockScore'
import { getSecurityType } from '@/utils/securityType'
import { getPriceDigits, formatPrice } from '@/utils/format'
import { splitGridTradingValue, calcGridNextBuyGap } from '@/utils/gridTradingDict'
import {
  REVIEW_NOTE_TEMPLATE,
  EXPECT_TAG,
  EXPECT_OPTIONS,
  STOCK_PLAN_TAG,
  parsePrediction,
  stripPredictionLine,
  parseStockPlan,
  stripStockPlanLine,
  stripStructuredLines,
  isTemplateOnlyNote,
  buildBaseTemplate as buildBaseTemplateFn,
} from './personalReview/noteParser'
import { useReviewQuote } from './personalReview/useReviewQuote'
import { useReviewEvents } from './personalReview/useReviewEvents'
import { useReviewPreviousRecord } from './personalReview/useReviewPreviousRecord'
import { useReviewPlans } from './personalReview/useReviewPlans'
import { useReviewRisk, isProfitStopLossBelowCost } from './personalReview/useReviewRisk'
import { useReviewAi } from './personalReview/useReviewAi'
import { useReviewChecks } from './personalReview/useReviewChecks'
import { useReviewChannelConfirm } from './personalReview/useReviewChannelConfirm'
import { useMarketStatus } from './personalReview/useMarketStatus'

export function usePersonalReview() {
  const route = useRoute()
  const router = useRouter()
  const holdingStore = useHoldingStore()
  const layoutStore = useLayoutStore()

  /* ========== 状态 ========== */

  const loading = ref(true)
  const submitting = ref(false)
  /** 重新生成 AI 复盘中（独立于整页 loading，避免骨架闪烁） */
  const aiRetryLoading = ref(false)
  const review = ref(null)
  const holdings = ref([])
  const currentIndex = ref(0)
  const notesMap = ref({})
  /** 预计明日涨跌预测值（按 holding.id 记录，保存时以文字形式追加进复盘笔记） */
  const predictionMap = ref({})
  /** 股票方案值（按 holding.id 记录，保存时以文字形式追加进复盘笔记） */
  const stockPlanMap = ref({})

  /** 每只股票的股池数据缓存，key 为 stockCode（含风险状态 + 策略表单） */
  const stockPoolDataMap = ref({})

  /** 策略表单加载状态 */
  const stockPoolLoading = ref(false)

  /** 各折叠卡片展开/收起状态 */
  const sectionCollapseMap = reactive({
    aiReview: true,  // AI 复盘总览卡片默认展开
    stockAiReview: true,  // 单股 AI 复盘卡片默认展开
    kline: true,  // K线图卡片默认展开
    assessment: true,
    strategyConfig: true,
    conditionTrading: true,  // 条件交易卡片默认展开
    indicator: true,  // 股票指标卡片默认展开
    reviewNotes: true,
    planReview: true,  // 关联计划卡片默认展开
    eventTracking: true,  // 关联事件卡片默认展开
  })

  /** BaseForm 组件 ref */
  const strategyFormRef = ref()

  /**
   * 策略配置表单校验规则
   * 股票来源为保存必填项
   * 点击「下一只」/「完成个人复盘」时触发校验
   */
  const strategyRules = {
    stockSource: [
      { required: true, message: '请选择股票来源', trigger: 'change' }
    ],
  }

  /** 股票指标表单校验规则（DK状态、BOLL为保存必填项） */
  const indicatorRules = {
    dkStatus: [
      { required: true, message: '请选择DK状态', trigger: 'change' }
    ],
    bollStatus: [
      { required: true, message: '请选择BOLL状态', trigger: 'change' }
    ],
  }

  /** 股票指标 BaseForm 组件 ref */
  const indicatorFormRef = ref()

  /** StockAssessment 组件 ref */
  const assessmentRef = ref()

  /** 当前股票的评估条件（符合/不符合列表，由 StockAssessment 的 change 事件写入，供保存评分行使用） */
  const assessmentConditions = ref({ met: [], unmatched: [] })

  /** 关联事件/公告、上一条记录、行情域见下方「子域 composables」 */

  /** 策略配置组合式函数（共享字段配置、表单模型、同步/重置逻辑） */
  const { form: strategyForm, fields: strategyFields, conditionActiveTypes, conditionTypeGroups, applyConditionTypeClearing, inferActiveTypesFromData, syncFromData, resetForm, getSaveData, setupWatchers, setGridTradingDictKey } = useStrategyConfig()
  setupWatchers()

  /** 股票指标组合式函数（DK状态等指标字段，与策略配置解耦） */
  const { form: indicatorForm, fields: indicatorFields, syncFromData: syncIndicatorFromData, getSaveData: getIndicatorSaveData } = useStockIndicator()

  /* ========== 计算属性 ========== */

  /** 从路由获取 reviewId（优先使用 uuid） */
  const reviewId = computed(() => {
    const uuid = route.query.uuid
    if (uuid) return uuid
    return Number(route.query.id)
  })

  /** 当前复盘日期（YYYY-MM-DD），用于预填计划弹窗的默认日期 */
  const currentReviewDate = computed(() => {
    const reviewTime = review.value?.reviewTime
    if (!reviewTime) return ''
    // reviewTime 可能是 ISO 字符串 "2026-07-26T..." 或 "2026-07-26 ..."
    return String(reviewTime).slice(0, 10)
  })

  const currentHolding = computed(() => {
    return holdings.value[currentIndex.value] || null
  })

  /* ========== 子域 composables（拆分计划步骤 2）========== */

  /** 权威日K行情域（officialQuote / 今日涨跌文案） */
  const { officialQuote, loadOfficialQuote, todayChangeText } = useReviewQuote({ currentReviewDate })

  /** 关联事件 / 近3天公告域 */
  const {
    eventsByStockMap, eventsLoading, currentStockEvents, reviewRelatedEvents,
    loadEventsByStock, loadAllEvents,
    newsByStockMap, newsLoading, currentStockRecentNews, loadRecentNewsByStock,
  } = useReviewEvents({ holdings, currentHolding })

  /** 上一条复盘记录域 */
  const {
    previousRecord, previousRecordLoading, previousRecordList, currentPreviousIndex,
    fetchPreviousRecord, handleSwitchPreviousRecord,
  } = useReviewPreviousRecord({ currentHolding, review })

  /** 风险/价格/成本域（拆分计划步骤 3） */
  const {
    pnlInfo, currentRiskStatus, stockPlanDictKey, dangerReasonText,
    trendRules, loadTrendRules, matchedTrendRule,
    currentDrawdownFormatted, currentWarningPrice, currentWithdrawalPrice,
    currentWarningLine, currentWithdrawalLine, currentGridTier, currentGridTradingLabel,
    costBreakdown, costPriceText, brokerCostText, holdingCostText, stockLockText, amountLockText,
    recalcWarningPrices,
    adjustSubmittingRef, currentHighestProfit,
    previewAdjustHighestProfit, handleAdjustHighestProfit, loadAdjustPreludeConfigs,
  } = useReviewRisk({
    currentHolding,
    holdings,
    stockPoolDataMap,
    currentReviewDate,
    holdingStore,
    strategyForm,
    syncFromData,
  })

  /** 已提醒过的股票（会话级去重：按「股票代码:触发类型」区分，切回同一股票不重复弹框） */
  const remindedKeys = new Set()

  /** 接近警戒线容忍度：当前价距警戒价在 3% 以内视为「接近」（尚未跌破） */
  const LOSS_WARNING_TOLERANCE = 0.03

  /**
   * 本轮快照极值是否可用：快照加载完成且归属当前展示股票（防切股竞态串用旧股票数据）
   * 与盈亏趋势图共用同一份 snapshot-history 响应
   */
  const roundSnapshotReady = computed(() =>
    !holdingStore.snapshotHistoryLoading
    && !!currentHolding.value?.stockCode
    && holdingStore.snapshotHistoryCode === currentHolding.value.stockCode
  )

  /**
   * 本轮盈亏极值（唯一事实来源，与盈亏趋势图完全同源）：
   * 同 records、同 roundStartDate、同过滤（snapshotDate >= 本轮起点 && quantity > 0），
   * 取 MAX/MIN(unrealizedPnl)；startDate 为空时与图表一致地不做区间过滤。
   * 快照未就绪/加载失败（records 已清空）时返回 null，极值类提醒静默不判，杜绝误报。
   */
  const roundExtremes = computed(() => {
    if (!roundSnapshotReady.value) return { peak: null, lowest: null }
    const sd = holdingStore.snapshotRoundStartDate
    const list = (holdingStore.snapshotHistory || [])
      .filter(s => s.unrealizedPnl != null && (!sd || (s.snapshotDate >= sd && Number(s.quantity) > 0)))
    if (!list.length) return { peak: null, lowest: null }
    const pnls = list.map(s => Number(s.unrealizedPnl) || 0)
    return { peak: Math.max(...pnls), lowest: Math.min(...pnls) }
  })

  /**
   * 多模式提醒检测：
   * - 盈利模式：创新高（当前盈亏 >= 本轮快照峰值 且为正），原警戒线基于旧峰值已过时，提醒更新
   * - 亏损模式：创新低（当前盈亏 <= 本轮快照最小盈亏 且为负），已达更深的低点，提醒注意风险
   * - 亏损模式：接近警戒线（当前价距警戒价在容忍度内但未跌破），提醒控制风险
   * 极值一律取盈亏趋势同源快照（roundExtremes），不读 stock_pool 的 highest/lowest，避免两源漂移误弹；
   * 快照未就绪时极值类跳过（由快照就绪 watch 补判一次），接近警戒线不依赖快照可正常判定
   */
  function checkMultiModeReminder(holding) {
    // 渠道商确认阶段（step=channel-confirm）用户尚未进入个股复盘，禁止弹提醒；
    // 退出确认环节时由 exitChannelConfirmMode 主动补触发一次
    if (channelConfirmMode.value) return
    if (!holding?.stockCode) return
    const code = holding.stockCode
    const pool = stockPoolDataMap.value[code]
    if (!pool) return

    const pnl = Number(holding.unrealizedPnl) || 0
    const ratio = Number(holding.pnlRatio) || 0

    if (pool.isProfit === true) {
      // 1. 盈利模式：创新高提醒（最高盈利取盈亏趋势同源快照本轮峰值，未就绪则等快照就绪后补判）
      const key = `${code}:high`
      if (remindedKeys.has(key)) return
      const highest = roundExtremes.value.peak
      if (highest == null) return // 快照未就绪/加载失败：跳过，就绪 watch 会补判一次
      if (pnl > 0 && highest > 0 && pnl >= highest) {
        remindedKeys.add(key)
        ElMessageBox.alert(
          `「${holding.stockName}（${code}）」盈利创新高：当前盈亏 ${pnl} 元（${ratio}%），最高盈利 ${highest} 元。原警戒线按历史高点计算已过时，建议在「策略配置」中更新警戒线（当前 ${pool.warningLine}%）。`,
          '盈利创新高提醒',
          { type: 'warning', confirmButtonText: '知道了' }
        ).catch(() => {})
      }
      return
    }

    // 以下均属亏损模式
    // 2. 亏损模式：创新低提醒（最大亏损取盈亏趋势同源快照本轮谷值；未就绪则跳过本项，
    //    不影响下方不依赖快照的「接近警戒线」判定，就绪 watch 会补判一次）
    const lowKey = `${code}:low`
    const lowest = roundExtremes.value.lowest
    if (lowest != null && !remindedKeys.has(lowKey)) {
      if (pnl < 0 && lowest <= 0 && pnl <= lowest) {
        remindedKeys.add(lowKey)
        ElMessageBox.alert(
          `「${holding.stockName}（${code}）」亏损创新低：当前盈亏 ${pnl} 元（${ratio}%），历史最大亏损 ${lowest} 元，已达最新低点，请注意风险。`,
          '亏损创新低提醒',
          { type: 'error', confirmButtonText: '知道了' }
        ).catch(() => {})
      }
    }

    // 3. 亏损模式：接近警戒线提醒（价格口径）
    const costPrice = Number(holding.costPrice) || 0
    const quantity = Number(holding.quantity) || 0
    if (costPrice <= 0 || quantity <= 0) return
    const warnKey = `${code}:warn`
    if (remindedKeys.has(warnKey)) return

    // 警戒价 = 成本价 - 成本总额 × 警戒线% / 数量（警戒线为亏损比例，此处换算为达标价）
    const totalCost = costPrice * quantity
    const warningLine = Number(pool.warningLine) || 0
    const warningPrice = costPrice + (-totalCost * warningLine / 100) / quantity
    const currentPrice = costPrice + pnl / quantity
    // 价格按证券类型取小数位（股票 2 位 / ETF·转债 3 位）
    const digits = getPriceDigits(code)
    // 未破警戒线且距警戒价在容忍度内 → 视为「接近」
    if (warningPrice > 0 && currentPrice >= warningPrice && currentPrice <= warningPrice * (1 + LOSS_WARNING_TOLERANCE)) {
      remindedKeys.add(warnKey)
      ElMessageBox.alert(
        `「${holding.stockName}（${code}）」接近警戒线：当前价 ${currentPrice.toFixed(digits)} 元，距警戒价 ${warningPrice.toFixed(digits)} 元仅 ${((currentPrice / warningPrice - 1) * 100).toFixed(2)}% 以内，请注意控制风险。`,
        '接近警戒线提醒',
        { type: 'warning', confirmButtonText: '知道了' }
      ).catch(() => {})
    }
  }

  // 监听当前持仓切换，按证券类型动态设置网格交易字典键（下拉框选项随类型切换：股票/ETF/转债）
  // 盈利新高检测：仅在用户主动切换（点击页签 / 上一只 / 下一只）时触发，页面初始化不弹
  watch(currentHolding, (holding) => {
    if (holding?.stockCode) {
      setGridTradingDictKey(getSecurityType(holding.stockCode))
    }
    // 切换股票时触发多模式提醒（盈利创新高 / 亏损创新低 / 接近警戒线）
    // 仅在用户主动切换（点击页签 / 上一只 / 下一只）时触发，页面初始化不弹
    checkMultiModeReminder(holding)
  })

  // 快照就绪补判：切股瞬间 fetchSnapshotHistory 尚在异步加载，极值类提醒会因「未就绪」跳过；
  // 待本轮快照（含 roundStartDate）加载完成且归属当前股票后补触发一次，会话内由 remindedKeys 去重。
  // 加载失败时 records 被清空，极值为 null 自然不弹（不误报优先）。
  watch(
    () => [
      holdingStore.snapshotHistoryLoading,
      holdingStore.snapshotHistoryCode,
      holdingStore.snapshotRoundStartDate,
    ],
    ([loading, snapCode]) => {
      const code = currentHolding.value?.stockCode
      if (!loading && code && snapCode === code) {
        checkMultiModeReminder(currentHolding.value)
      }
    }
  )

  /* ========== AI 总览与轮询域（拆分计划步骤 4）========== */
  const {
    aiReviewResult, canPersonalReview, isAiRunning,
    aiProgressPercent, aiProgressText, aiFullyDone, needAiRetry,
    retryAiAnalysis,
  } = useReviewAi({ review, holdings, reviewId, aiRetryLoading, mergeHoldingsAiFields })

  /* ========== 市场状态域（AI 推断 → 切股对比弹窗 → 确认保存 + 网格档位状态联动）========== */
  const {
    marketStatusDialogVisible, marketStatusDialogState, marketStatusTierTip,
    currentMarketStatus, currentBasisTier, currentAdjustedTier,
    handleMarketStatusSkip, handleMarketStatusConfirm,
  } = useMarketStatus({ currentHolding, aiReviewResult, stockPoolDataMap, stockPoolLoading, strategyForm })

  // 顶栏标题固定为「个人复盘」：股票名/状态/风险/盈亏等信息已由 HoldingInfoPanel
  // 的吸顶持仓信息条在滚动全程持续展示，顶栏无需再拼超长动态标题
  layoutStore.setPageTitle('个人复盘')

  // 离开个人复盘页时清空动态标题，回退到路由静态 meta.title，避免影响其他页面
  onUnmounted(() => { layoutStore.setPageTitle('') })

  const currentNote = computed({
    get: () => {
      if (!currentHolding.value?.id) return ''
      return notesMap.value[currentHolding.value.id] || ''
    },
    set: (val) => {
      if (currentHolding.value?.id) {
        notesMap.value[currentHolding.value.id] = val
      }
    }
  })

  /** 当前股票的预计明日涨跌预测值（与下拉框双向绑定） */
  const currentPrediction = computed({
    get: () => {
      if (!currentHolding.value?.id) return ''
      return predictionMap.value[currentHolding.value.id] || ''
    },
    set: (val) => {
      if (currentHolding.value?.id) {
        predictionMap.value[currentHolding.value.id] = val
      }
    }
  })

  /** 关联计划域（添加计划/计划复盘弹窗、每股计划缓存） */
  const {
    showPlanDialog, planSubmitting, planDefaultContent, planStock,
    stockPlansMap, stockPlansLoading,
    showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
    currentStockPlans, pendingReviewPlans, reviewedPlans, normalizePlanDate,
    fetchStockPlans, handleReviewPlan, handleReviewPlanConfirm,
    handleAddPlan, handlePlanConfirm, handleMemoConfirm,
  } = useReviewPlans({ currentHolding, currentNote })

  // 关联计划/关联事件折叠状态由数据驱动：无数据（加载完成且为空）自动收起，有数据自动展开；
  // 切换股票后按新数据重新判定，保证模块显隐与实际数据一致
  // （置于 useReviewPlans/useStockEvents 解构之后，避免 watch 首次求值触发 TDZ）
  watch(
    () => [stockPlansLoading.value, currentStockPlans.value.length,
      eventsLoading.value, currentStockEvents.value.length,
      newsLoading.value, currentStockRecentNews.value.length],
    ([plansLoading, plansLen, evLoading, evLen, newsLoadingFlag, newsLen]) => {
      if (!plansLoading) sectionCollapseMap.planReview = plansLen > 0
      if (!evLoading && !newsLoadingFlag) sectionCollapseMap.eventTracking = evLen > 0 || newsLen > 0
    },
  )

  /** 当前股票的股票方案（与下拉框双向绑定）；选择即写入复盘笔记【股票方案】行 */
  const currentStockPlan = computed({
    get: () => {
      if (!currentHolding.value?.id) return ''
      return stockPlanMap.value[currentHolding.value.id] || ''
    },
    set: (val) => {
      if (!currentHolding.value?.id) return
      const id = currentHolding.value.id
      stockPlanMap.value[id] = val || ''
      // 选完即写入复盘笔记【股票方案】行：先移除旧行再写新行「名称（说明）」，替换语义
      let note = notesMap.value[id] || ''
      note = stripStockPlanLine(note)
      if (val) {
        const opts = getCachedDictOptions(stockPlanDictKey.value)
        const opt = opts.find(o => o.value === val)
        // 说明（description）缺失时仅写方案名称，避免出现空括号
        const line = opt?.description
          ? `${STOCK_PLAN_TAG}${opt.label}（${opt.description}）`
          : `${STOCK_PLAN_TAG}${val}`
        note = note ? `${note}\n${line}` : line
      }
      notesMap.value[id] = note
    }
  })

  const isLast = computed(() => currentIndex.value === holdings.value.length - 1)

  const completedCount = computed(() => {
    return holdings.value.filter(h => h.personalReviewStatus === 'COMPLETED' || h.personalReviewStatus === 'DRAFT').length
  })

  /** 未编辑的持股（personalReviewStatus 为 NULL） */
  const uneditedHoldings = computed(() => {
    return holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
  })

  /** 是否所有持股都已编辑（没有 NULL/未编辑的） */
  const allDraft = computed(() => {
    return holdings.value.length > 0 && holdings.value.every(
      h => h.personalReviewStatus !== null && h.personalReviewStatus !== undefined
    )
  })

  /* ========== 检查项域 + 渠道商确认域（拆分计划步骤 4）========== */
  const {
    watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading,
    purchaseCheckLoaded, purchaseCheckReady, purchaseCheckConfirmed,
    loadWatchlistPurchaseCheck, runWatchlistPurchaseAi,
    channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading,
    channelHoldingCheckLoaded,
    loadChannelHoldingCheck, runChannelHoldingCheckAiMethod, refreshChannelHoldingCheck,
    startCheckAiTask, resumeCheckPollingIfNeeded, resetCheckState,
  } = useReviewChecks({ reviewId, canPersonalReview, allDraft })

  const {
    channelConfirmMode, exitChannelConfirmMode, removeChannelStock,
    autoRunStarted,
  } = useReviewChannelConfirm({
    route, router, canPersonalReview, aiReviewResult,
    startCheckAiTask, refreshChannelHoldingCheck,
  })

  /* ========== 向导步骤（路由 step 驱动） ==========
     状态机：''(个股复盘) | 'channel-confirm'(渠道商确认)
     由 route.query.step 实时驱动：watch 后地址栏手动改 step 或复制 URL 打开均能落到对应步骤
     channelConfirmMode 由 useReviewChannelConfirm 单独管理（逻辑复用）
     注：原 'sector-ma38'（板块38评分）步骤已迁至「投资板块」页，此处按未知 step 处理（置空=个股复盘） */
  const currentStep = ref('')

  /** 从路由同步当前步骤（仅接受已知 `<step>` 值，其余置空=个股复盘） */
  function syncStepFromRoute() {
    const s = String(route.query.step || '')
    currentStep.value = s === 'channel-confirm' ? s : ''
  }

  // 核心：监听路由 step 变化，手动改地址栏或复制 URL 打开时实时切换步骤
  watch(() => route.query.step, syncStepFromRoute, { immediate: true })

  /* 渠道商持仓检查 / 关注股检查轮询 / 渠道商确认前置步骤 + AI 自动启动链
     已抽离至 personalReview/useReviewChecks.js、useReviewChannelConfirm.js */

  const progress = computed(() => {
    if (holdings.value.length === 0) return 0
    return Math.round((completedCount.value / holdings.value.length) * 100)
  })

  /* ========== 环节进度条域（4 环节显式导航） ==========
     将页面渲染由「数据自动驱动」改为「由进度条选中的环节显式驱动」：
     - realPhase      数据实际所处的最新环节（-1=AI 未完成锁定；0..3 对应 4 环节）
     - maxReachedPhase 历史到达的最高环节（只增不减，进度条「可回跳上限」）
     - activePhase    用户当前正在查看的环节（可回跳停留，默认跟随最新环节）
     - pinned         用户手动停留在较早环节时为 true，暂停自动前进，避免打断回跳查看
     - setPhase       进度条点击：禁止跳越未达环节，同步路由 step 与 channelConfirmMode */

  /** 环节2（关注股票检查）人工确认标记：全部个股复盘完成后须用户点击「确认」才放行到环节3（渠道商股票检查）。
   *  与 useReviewChecks 的数据就绪态 purchaseCheckConfirmed（AI 自动确认）解耦，避免该环节被自动跳过 */
  const watchlistCheckConfirmed = ref(false)

  /** 环节2「确认」：检查就绪（无候选或 AI 完成）后置标记放行到环节3；未就绪弹提示拦截 */
  function confirmWatchlistCheckStep() {
    if (!purchaseCheckReady.value) {
      ElMessage.warning('请先完成关注股票购入检查（AI 分析）后再确认')
      return
    }
    watchlistCheckConfirmed.value = true
  }

  /** 数据实际所处的最新环节（受 channelConfirmMode 驱动，回跳时会回落）
   * 环节0(渠道商确认)为独立中间环节，不依赖个人复盘 AI 完成，故其判断先于 canPersonalReview 门禁；
   * 仅环节1(个股复盘)/环节2(关注股)/环节3(渠道商持仓检查)需要等个人复盘 AI 完成后才可达 */
  const realPhase = computed(() => {
    if (channelConfirmMode.value) return 0
    if (!canPersonalReview.value) return -1
    if (allDraft.value) return watchlistCheckConfirmed.value ? 3 : 2
    return 1
  })

  /**
   * 历史最高到达环节（单调递增，只增不减）：
   * 回跳早期环节会把 realPhase 拉低，但已完成的后续环节必须保持可达，
   * 因此以 maxReachedPhase 作为进度条「可回跳上限」与「未达环节」判定基准。
   */
  const maxReachedPhase = ref(realPhase.value)
  watch(realPhase, (p) => {
    if (p > maxReachedPhase.value) maxReachedPhase.value = p
  })

  /**
   * 进度条可点击上限：
   * - 常规取「历史最高到达环节」与「数据真实环节」的较大值，保证回跳后仍能点回已到达环节；
   * - 关注股检查已完成（allDraft）但尚未人工确认时，第4环节已具备进入条件，提前放开点击（点击即确认放行）
   */
  const maxClickablePhase = computed(() => {
    if (canPersonalReview.value && allDraft.value && !watchlistCheckConfirmed.value) return 3
    return Math.max(maxReachedPhase.value, realPhase.value)
  })

  /** 用户当前正在查看的环节（初始跟随真实环节，回跳后可停留） */
  const activePhase = ref(-1)
  /** 用户手动停留在较早环节的标记：为 true 时数据推进不再自动覆盖用户停留位置 */
  const pinned = ref(false)

  // 跟随数据进展推进环节：AI 解锁/数据前进时自动前进；pinned 时不覆盖、AI 未完成时保持 idle
  watch(realPhase, (p, old) => {
    if (activePhase.value < 0) {
      activePhase.value = p
      return
    }
    if (!pinned.value && p > old) activePhase.value = p
  }, { immediate: true })

  // 真正进入「个股分析」环节（index=1）时，对当前展示的股票补一次多模式提醒：
  // 仅当由「渠道商股票判断」（环节0 → 环节1，old===0）持续推进而来时触发，符合「用户开始逐股复盘」的时机；
  // 直接加载个股复盘（页面初始化 old=-1）仍是 init 跳变，保持「页面初始化不弹」。
  watch(activePhase, (p, old) => {
    if (p === 1 && old === 0) checkMultiModeReminder(currentHolding.value)
  })

  /** 切换当前展示环节（进度条点击）：前跳拦截 + 同步路由与确认模式 */
  function setPhase(index) {
    // 第4环节（渠道商股票检查）需先完成关注股检查的人工确认：
    // 点步骤条第4步与点「确认，进入渠道商股票检查」按钮等价（AI 未完成时给出同样提示并停留在原环节）
    if (index === 3 && !watchlistCheckConfirmed.value) {
      confirmWatchlistCheckStep()
      if (!watchlistCheckConfirmed.value) return
    }
    const limit = maxClickablePhase.value
    if (index < 0 || index > limit) return
    activePhase.value = index
    // 停留在较早环节=钉住暂停自动前进；点回最新环节自动解除
    // （确认动作由 watch(realPhase) 异步补齐 maxReachedPhase，此处用 max() 兜底取到真实最高环节）
    pinned.value = index < Math.max(maxReachedPhase.value, realPhase.value)
    // 同步 channelConfirmMode：仅环节 0 进入渠道商确认，其余关闭
    channelConfirmMode.value = index === 0
    // 同步路由 step，保持 URL / FloatingToc 感知（环节 1/2/3 均为空 step）
    const q = { uuid: route.query.uuid }
    if (index === 0) q.step = 'channel-confirm'
    router.replace({ query: q })
    // 进入检查环节时按需加载对应检查数据（幂等）
    if (index === 2 && !purchaseCheckLoaded.value) loadWatchlistPurchaseCheck()
    if (index === 3 && !channelHoldingCheckLoaded.value) loadChannelHoldingCheck()
  }

  /* 风险/价格/成本域（pnlInfo、currentRiskStatus、警戒/撤离价、成本拆解、调整最高盈利）
     已抽离至 personalReview/useReviewRisk.js */

  /* ========== 预计明日涨跌解析 ========== */
  /* 权威日K行情域（officialQuote/calcOfficialQuoteFromKlines/loadOfficialQuote/todayChangeText）
     已抽离至 personalReview/useReviewQuote.js */

  /** 构建含今日涨跌注入的基础模板（纯函数见 personalReview/noteParser.js，此处注入当前行情） */
  function buildBaseTemplate() {
    return buildBaseTemplateFn(todayChangeText.value)
  }

  /* ========== 图表逻辑已迁移至 useHoldingTrendCharts.js（HoldingTrendCharts.vue 共享组件） ========== */

  /* ========== Watcher ========== */

  /** 切换股票时加载快照历史 + 权威日K + 同步表单数据 + 查询历史复盘记录 + 查询关联计划 */
  watch(currentIndex, async () => {
    const code = currentHolding.value?.stockCode
    if (code) {
      holdingStore.fetchSnapshotHistory(code)
      loadOfficialQuote(code)
      fetchStockPlans(code)
      // 关联事件（已全量预载，此处缓存命中不重复请求）
      loadEventsByStock(code)
      // 近3天公告/重要资讯（妙想搜索，缓存命中不重复请求）
      loadRecentNewsByStock(code)
    } else {
      officialQuote.value = null
    }
    // 策略表单：仍从股池同步（保持现状）
    if (code && stockPoolDataMap.value[code]) {
      // 股票来源为空时，对比渠道商自动填充（来源 + 调入区间/止损区间/仓位）
      await autoFillChannelSource(code)
      syncFromData(stockPoolDataMap.value[code])
    } else {
      resetForm()
    }
    // 股票指标：从本次复盘的 review_holdings 同步（新复盘为空，续填恢复已保存值）
    syncIndicatorFromData(currentHolding.value)
    fetchPreviousRecord()
  })

  /**
   * 权威日K加载完成后，若当前股票笔记仍是原始模板（用户尚未编辑），
   * 在【今天复盘】后注入今日涨跌（如：今日：上涨 +2.35%）
   */
  watch(officialQuote, () => {
    const id = currentHolding.value?.id
    if (!id) return
    const note = notesMap.value[id]
    if (note && note.trim() === REVIEW_NOTE_TEMPLATE.trim()) {
      notesMap.value[id] = buildBaseTemplate()
    }
    // 冻结股票已上涨：收盘价加载完成后，若持仓已全部冻结且现价涨过网格基准价，
    // 一次性提醒更新基准价（用 Set 记录已提示过的股票，切换后再回来不重复弹窗）
    const code = currentHolding.value?.stockCode
    if (code && gridFrozenRisen.value && !frozenRisenPromptedCodes.has(code)) {
      frozenRisenPromptedCodes.add(code)
      promptUpdateGridFrozenBase()
    }
  })

  /**
   * 套餐变化时重新计算警戒价/撤离价，驱动盈亏趋势图参考线重渲染
   * 说明：syncFromData 同步后端值时也会触发，但因公式一致结果幂等，无副作用
   */
  watch(
    () => [strategyForm.warningLine, strategyForm.withdrawalLine],
    () => {
      const code = currentHolding.value?.stockCode
      if (code) recalcWarningPrices(code)
    }
  )

  /* ========== 方法 ========== */

  /* 上一条复盘记录域（fetchPreviousRecord/handleSwitchPreviousRecord）与
     关联计划域（normalizePlanDate/fetchStockPlans/handleReviewPlan/handleReviewPlanConfirm）
     已抽离至 personalReview/useReviewPreviousRecord.js、useReviewPlans.js */

  /** 加载所有持股的股池数据（风险状态 + 策略表单） */
  async function loadStockPoolData() {
    const codeList = holdings.value.map(h => h.stockCode)
    if (codeList.length === 0) return
    stockPoolLoading.value = true
    const results = await Promise.allSettled(
      codeList.map(code => getStockPoolByCode(code))
    )
    results.forEach(async (result, i) => {
      if (result.status === 'fulfilled') {
        const data = result.value.data
        // 股票不在股池时接口返回 data 为 null，跳过该股（避免读 null.dangerLevel 崩溃并中断整批加载）
        if (!data) return
        stockPoolDataMap.value[codeList[i]] = {
          dangerLevel: data.dangerLevel || '',
          stockStatus: data.stockStatus || '',
          // 市场状态（上升/下跌/震荡/超买/超卖）：切股时与 AI 推断对比判断是否变更
          marketStatus: data.marketStatus || '',
          tradingStrategy: data.tradingStrategy || '',
          gridTrading: data.gridTrading || '',
          gridTier: data.gridTier || '',
          // 网格交易扩展字段（回显依赖，与 saveCurrentStrategy/getSaveData 口径对齐）
          gridBasePrice: data.gridBasePrice,
          gridSellQty: data.gridSellQty,
          gridBuyQty: data.gridBuyQty,
          gridFrozenQty: data.gridFrozenQty,
          gridPriceLowerLimit: data.gridPriceLowerLimit,
          // 冻结点列表（后端返回 JSON 字符串，syncFromData 内部会 JSON.parse）
          gridFreezePoints: data.gridFreezePoints || '[]',
          stockLock: data.stockLock,
          amountLock: data.amountLock,
          // 条件交易字段（止盈止损 + 回落卖出/反弹买入 参数，切换股票回填依赖此映射）
          pullbackSellPeak: data.pullbackSellPeak,
          pullbackSellCumulative: data.pullbackSellCumulative,
          bounceBuyLow: data.bounceBuyLow,
          bounceBuyCumulative: data.bounceBuyCumulative,
          stockPoolId: data.id,
          warningLine: data.warningLine,
          withdrawalLine: data.withdrawalLine,
          industry: data.industry || '',
          stockSource: data.stockSource || '',
          // 渠道商信息（调入区间/止损区间/仓位，K线图头部展示用）
          channelBuyRange: data.channelBuyRange || '',
          channelStopLossRange: data.channelStopLossRange || '',
          channelPosition: data.channelPosition || '',
          note: data.note || '',
          remark: data.remark || '',
          currentDrawdown: data.currentDrawdown,
          warningPrice: data.warningPrice,
          withdrawalPrice: data.withdrawalPrice,
          // DK状态（用户在策略配置中设置，固化到 review_holdings 作为每日历史记录）
          dkStatus: data.dkStatus || '',
          // BOLL指标（用户在股票指标中设置，固化到 review_holdings 作为每日历史记录）
          bollStatus: data.bollStatus || '',
          // 止盈止损扩展字段（回显依赖，与 syncFromData 口径对齐；基准价已从表单移除）
          takeProfitPrice: data.takeProfitPrice,
          isPullbackSell: data.isPullbackSell || '',
          pullbackSellPercent: data.pullbackSellPercent,
          stopLossPrice: data.stopLossPrice,
          orderQuantity: data.orderQuantity,
          // 是否盈利（后端根据 highestProfit >= profit_buffer_threshold 判定，清零时重置为 false）
          isProfit: data.isProfit ?? false,
          // 最高盈利（供套餐变化时前端重算 warningPrice/withdrawalPrice，与后端公式保持一致）
          highestProfit: data.highestProfit != null ? Number(data.highestProfit) : 0,
          // 历史最大亏损（最负盈亏，用于亏损模式「创新低」提醒锚点）
          lowestProfit: data.lowestProfit != null ? Number(data.lowestProfit) : 0,
        }
        // 首次加载时同步到当前 strategyForm（股票指标已改为从 review_holdings 同步）
        if (i === currentIndex.value) {
          syncFromData(data)
        }
      }
    })
    stockPoolLoading.value = false
  }

  /* ========== 渠道商对比自动填充（股票来源为空时） ========== */

  /** 渠道商及其股票缓存（[{ name, source, stocks }]），切换复盘记录时清空 */
  let channelMatchCache = null
  /** 已告警过的渠道商名称（防止字典不匹配时反复弹 warning 刷屏） */
  const warnedChannelNames = new Set()

  /** 一次性拉取全部渠道商及其股票（失败返回空数组，不阻塞复盘流程） */
  async function loadChannelMatches() {
    if (channelMatchCache) return channelMatchCache
    const list = []
    try {
      const res = await getChannelList({ page: 1, pageSize: 100 })
      const channels = res.data?.list || []
      await Promise.allSettled(channels.map(async (ch) => {
        try {
          const sRes = await getChannelStocks(ch.id)
          const src = normalizeStockSource(ch.name)
          // 渠道商名称映射到股票来源字典失败时：开发期告警一次，方便排查字典差异
          // 这类渠道商（自定义名称、字典未注册）后续仍会入库 ch.source，但 isChannelStockSource() 会返回 false，不参与自动回填
          if (src && src === ch.name && !isChannelStockSource(src) && !warnedChannelNames.has(ch.name)) {
            warnedChannelNames.add(ch.name)
            ElMessage.warning(`渠道商「${ch.name}」未在 stock_source 字典中注册，命中的股票将无法自动回填股票来源，请检查字典或渠道商命名是否一致`)
          }
          list.push({
            name: ch.name,
            // 渠道商名 → 股票来源字典值（北向大师→NORTH_MASTER 等；自定义渠道商无法映射时返回原值，后续过滤）
            source: src,
            stocks: sRes.data || [],
          })
        } catch { /* 单个渠道商股票拉取失败，跳过该渠道商 */ }
      }))
    } catch { /* 渠道商列表拉取失败，跳过自动填充 */ }
    channelMatchCache = list
    return list
  }

  /** 按股票代码在所有渠道商股票中查找匹配项，返回渠道商来源与建议数据；未命中返回 null */
  async function findChannelMatchByCode(stockCode) {
    const code = String(stockCode || '').trim()
    if (!code) return null
    const channels = await loadChannelMatches()
    for (const ch of channels) {
      const stock = ch.stocks.find((s) => String(s.stockCode) === code)
      if (stock) {
        return {
          source: ch.source,
          channelName: ch.name,
          channelBuyRange: stock.buyRange || '',
          channelStopLossRange: stock.stopLossRange || '',
          channelPosition: stock.position || '',
        }
      }
    }
    return null
  }

  /**
   * 单只股票自动填充：仅当股池记录存在且股票来源为空时，
   * 对比渠道商命中后填充股票来源 + 渠道商参考数据（调入区间/止损区间/仓位）
   * 自定义渠道商（无法映射为字典来源）不填充，避免产生非法来源值
   * @param {string} code 股票代码
   * @returns {Promise<boolean>} 是否完成填充
   */
  async function autoFillChannelSource(code) {
    if (!code) return false
    const data = stockPoolDataMap.value[code]
    if (!data || data.stockSource) return false
    const match = await findChannelMatchByCode(code)
    // 命中但来源不是字典内合法渠道商来源 → 记一条轻量日志（前面已在列表加载时 warning 过），不再填充
    if (!match) return false
    if (!isChannelStockSource(match.source)) return false
    data.stockSource = match.source
    data.channelBuyRange = match.channelBuyRange
    data.channelStopLossRange = match.channelStopLossRange
    data.channelPosition = match.channelPosition
    return true
  }

  /** 全部持股自动填充（复盘加载完成后调用），完成后同步当前股票表单 */
  async function autoFillChannelSourcesForAll() {
    const codes = holdings.value.map((h) => h.stockCode).filter(Boolean)
    if (!codes.length) return
    await Promise.allSettled(codes.map((code) => autoFillChannelSource(code)))
    // 当前股票（无论是否被填充都重新 syncFromData 一次）：
    //   - 后端 getReviewById 已通过 LEFT JOIN COALESCE 把 review_holdings / stock_pool 的 stockSource 带回 holdings；
    //   - 这里为了和前端 stockPoolDataMap 合并后的最新值保持一致，无条件同步一次，避免首屏 strategyForm.stockSource 仍空。
    const code = currentHolding.value?.stockCode
    if (code && stockPoolDataMap.value[code]) {
      syncFromData(stockPoolDataMap.value[code])
    }
  }

  /* recalcWarningPrices / 调整最高盈利（preview/handle/loadAdjustPreludeConfigs）
     已抽离至 personalReview/useReviewRisk.js */

  /** 将服务端持股 AI 字段合并到本地列表（保留笔记与排序现场） */
  function mergeHoldingsAiFields(serverHoldings = []) {
    const byId = new Map((serverHoldings || []).map((h) => [h.id, h]))
    // 记录当前展示的股票代码，AI 轮询合并（可能触发重排）后恢复，避免审查中的股票被跳转
    const prevCode = holdings.value[currentIndex.value]?.stockCode
    holdings.value = sortReviewHoldingsBySuggestion(
      holdings.value.map((h) => {
        const updated = byId.get(h.id)
        if (!updated) return h
        return {
          ...h,
          aiAnalysis: updated.aiAnalysis,
          aiSuggestion: updated.aiSuggestion,
        }
      })
    )
    if (prevCode) {
      const idx = holdings.value.findIndex((h) => h.stockCode === prevCode)
      if (idx >= 0) currentIndex.value = idx
    }
  }

  /* ===== 单股 AI 分析结果保存到复盘（统一测评接口 ai-query 只读查询 + save-ai-result 写回） ===== */

  /** 单股 AI 结果保存 loading（按钮态，供 AiReviewCard 展示） */
  const savingHoldingAiRef = ref(false)

  /**
   * 保存当前选中持股的 AI 分析结果到复盘记录
   * AI 分析本身由通用组件走测评接口 ai-query（只读），此方法仅将解析后的结构化结果
   * 通过 save-ai-result 写回 aiReviewResult.stocks（按 code upsert），
   * 成功后合并返回值到 review.aiReviewResult 并按 id 合并持股 AI 字段，刷新单股 AI 复盘展示。
   * @param {object|null} parsed 通用组件分析出的统一评估结构（StockAiAssessmentStock）
   * @returns {Promise<boolean>} 是否保存成功
   */
  async function saveHoldingAiResult(parsed) {
    const h = currentHolding.value
    if (!h?.id || savingHoldingAiRef.value) return false
    const code = String(parsed?.code || '').trim()
    if (!code) return false
    savingHoldingAiRef.value = true
    try {
      const res = await apiSaveHoldingAiResult(reviewId.value, h.id, parsed)
      if (res.code !== 0 || !res.data) {
        throw new Error(res.message || '该股AI分析保存失败')
      }
      review.value = {
        ...(review.value || {}),
        ...res.data,
        holdings: holdings.value,
        aiReviewResult: res.data.aiReviewResult,
      }
      mergeHoldingsAiFields(res.data.holdings)
      ElMessage.success('该股AI分析已完成')
      return true
    } catch (error) {
      const msg = error?.response?.data?.message || error?.message || '该股AI分析保存失败，请重试'
      if (!error?.response || error?.response?.status === 200) {
        ElMessage.error(msg)
      }
      console.error('单股AI分析结果保存失败', error)
      return false
    } finally {
      savingHoldingAiRef.value = false
    }
  }

  /* retryAiAnalysis / AI 进度轮询（refreshAiProgress/start/stopAiPolling）
     已抽离至 personalReview/useReviewAi.js（含 watch 与卸载清理） */

  /** 切换复盘记录时清空页面状态，避免 keep-alive / 同路由换参时展示上一条数据 */
  function resetReviewState() {
    currentIndex.value = 0
    review.value = null
    holdings.value = []
    notesMap.value = {}
    predictionMap.value = {}
    stockPlanMap.value = {}
    previousRecord.value = null
    previousRecordList.value = []
    currentPreviousIndex.value = 0
    stockPoolDataMap.value = {}
    stockPlansMap.value = {}
    eventsByStockMap.value = {}
    officialQuote.value = null
    channelMatchCache = null
    // 重置两类检查状态与轮询 + 自动链标记：切换复盘记录后允许重新触发
    resetCheckState()
    autoRunStarted.value = false
    // 确认模式按当前路由参数重算：仅新建复盘跳转（step=channel-confirm）时进入确认环节
    channelConfirmMode.value = route.query.step === 'channel-confirm'
    // 重置环节进度导航：下一轮 watch 会依据新复盘数据重新初始化
    activePhase.value = -1
    maxReachedPhase.value = realPhase.value
    pinned.value = false
    // 重置环节4人工确认标记：切换复盘记录后需重新确认
    watchlistCheckConfirmed.value = false
    // 重置多模式提醒去重记录：切换复盘记录后允许重新提醒
    remindedKeys.clear()
  }

  const loadReview = async () => {
    try {
      loading.value = true
      const res = await getReviewDetail(reviewId.value)
      if (res.code === 0) {
        review.value = res.data
        // 排序：按渠道商分组优先，非渠道商保持原顺序排最前，渠道商组内按 AI 建议优先级（继续持有优先）
        holdings.value = sortReviewHoldingsBySuggestion(res.data.holdings || [])

        // 刷新页面优先选中未复盘的客户：默认定位到第一只「未复盘」（personalReviewStatus 为空）的股票
        const uneditedIdx = holdings.value.findIndex(
          (h) => h.personalReviewStatus === null || h.personalReviewStatus === undefined
        )
        // 目标仍为 index0（无未复盘，或首个未复盘即 index0）时 watch(currentIndex) 不会触发，
        // 后面的手动预载块需负责加载；目标 >0 时交由 watch(currentIndex) 自动预载，避免重复请求
        const stayAtDefault = uneditedIdx === 0 || uneditedIdx === -1
        if (uneditedIdx > 0) {
          currentIndex.value = uneditedIdx
        }

        // 初始化笔记：已有笔记直接使用，空笔记自动填入格式模板
        // 同时解析笔记中已保存的【预计明日】【股票方案】，并在 textarea 中移除对应行
        holdings.value.forEach(h => {
          if (h.id) {
            const rawNote = h.personalNote?.trim() || ''
            predictionMap.value[h.id] = parsePrediction(rawNote)
            stockPlanMap.value[h.id] = parseStockPlan(rawNote)
            const contentNote = stripStructuredLines(rawNote)
            notesMap.value[h.id] = contentNote || REVIEW_NOTE_TEMPLATE
          }
        })

        // 加载股池数据（风险状态 + 策略表单）
        await loadStockPoolData()

        // 股票来源为空时，对比渠道商自动填充（来源 + 调入区间/止损区间/仓位）
        await autoFillChannelSourcesForAll()

        // 股票指标：打开即清空（不展示历史/股池旧值），本地持股缓存同步置空；
        // 用户填写并保存后（saveCurrentHoldingReview 更新本地缓存），本次会话内切换股票可回填
        holdings.value.forEach(h => {
          h.dkStatus = null
          h.bollStatus = null
          h.skdjStatus = null
          h.macdStatus = null
        })
        syncIndicatorFromData(currentHolding.value)

        // ★ 定位到 index0（无未复盘，或首个未复盘即 index0）时 currentIndex 未变化，watch 不会触发，
        // 需手动加载；目标 >0 时 watch(currentIndex) 已自动预载，此处跳过避免重复请求
        if (stayAtDefault && currentHolding.value?.stockCode) {
          const code = currentHolding.value.stockCode
          holdingStore.fetchSnapshotHistory(code)
          loadOfficialQuote(code)
          fetchStockPlans(code)
          // 近3天公告/重要资讯（妙想搜索）：首次加载同样需要拉取，
          // 否则第 1 只股票的资讯恒为空，关联事件卡片会被数据驱动逻辑误收起
          loadRecentNewsByStock(code)
        }
        fetchPreviousRecord()
        // 批量预载全部持股的关联事件（每股卡片 + 总览区共用缓存）
        loadAllEvents()
      } else {
        ElMessage.error(res.message || '加载复盘详情失败')
      }
    } catch (error) {
      console.error('加载复盘详情失败:', error)
      ElMessage.error('加载复盘详情失败')
    } finally {
      loading.value = false
      if (allDraft.value && canPersonalReview.value) {
        loadWatchlistPurchaseCheck()
      }
      // 预载两类检查候选 + 渠道商 AI 运行中时恢复轮询（刷新页面场景；确认环节也需要候选数据）
      resumeCheckPollingIfNeeded()
      // 独立渠道商持仓检查页点击「完成个人复盘」→ 携带 autoComplete=1 跳回个人页触发完成
      // 注意：需等 handleComplete 结束后再清理参数，否则 completion 期间 purchaseCheckConfirmed 变为
      // true 时，自动跳转 watch 会因看不到 autoComplete 而误跳转
      if (route.query.autoComplete === '1') {
        handleComplete().finally(() => {
          // 完成成功已跳转详情页；失败/取消则清除参数，避免刷新重复触发完成弹窗
          if (route.path === '/reviews/personal') {
            router.replace({ path: route.path, query: { ...route.query, autoComplete: undefined } })
          }
        })
      }
    }
  }

  /** 保存当前股票的策略到 stock_pool */
  async function saveCurrentStrategy() {
    const code = currentHolding.value?.stockCode
    if (!code) return
    const data = stockPoolDataMap.value[code]
    if (!data?.stockPoolId) return

    const saveData = { ...getSaveData(), ...getIndicatorSaveData() }
    Object.assign(data, saveData)

    await updateStockPool(data.stockPoolId, saveData)
  }

  /** 保存当前持股的个人复盘笔记到 review_holdings，标记为 DRAFT
   *  同时固化风控指标（使用档位/警戒价格/撤离价格）到 review_holdings
   */
  async function saveCurrentHoldingReview() {
    const holding = currentHolding.value
    if (!holding?.id) return
    let note = currentNote.value?.trim() || ''

    // 保存时把「预计明日涨跌」以文字形式追加进复盘笔记（已存在标签则不重复追加）
    const pred = predictionMap.value[holding.id] || ''
    if (pred && !note.includes(EXPECT_TAG)) {
      note = note ? `${note}\n${EXPECT_TAG}${pred}` : `${EXPECT_TAG}${pred}`
    }

    const plan = stockPlanMap.value[holding.id] || ''
    if (plan && !note.includes(STOCK_PLAN_TAG)) {
      note = note ? `${note}\n${STOCK_PLAN_TAG}${plan}` : `${STOCK_PLAN_TAG}${plan}`
    }

    // 保存时把「综合评分」评分行合并进复盘笔记（与评分面板同口径；未设置指标时为空串不追加）
    const scoreLine = formatScoreLine(indicatorForm, assessmentConditions.value)
    if (scoreLine && !note.includes(SCORE_TAG)) {
      note = note ? `${note}\n${scoreLine}` : scoreLine
    }

    // 从 stockPoolDataMap 读取当前股票的实时风控指标，固化到 review_holdings
    const code = holding.stockCode
    const poolData = stockPoolDataMap.value[code] || {}
    const metrics = {
      gridTier: poolData.gridTier || undefined,
      warningPrice: poolData.warningPrice != null ? Number(poolData.warningPrice) : undefined,
      withdrawalPrice: poolData.withdrawalPrice != null ? Number(poolData.withdrawalPrice) : undefined,
      // 股票指标固化（从 stock_pool 实时数据快照到 review_holdings 作为本次复盘的历史记录）
      dkStatus: poolData.dkStatus || undefined,
      bollStatus: poolData.bollStatus || undefined,
      skdjStatus: poolData.skdjStatus || undefined,
      macdStatus: poolData.macdStatus || undefined,
      // 股票来源 + 渠道商 3 字段固化到 review_holdings（保存后下次打开不再依赖 stock_pool / autoFill 兜底）
      // 优先 strategyForm（当前用户在表单里选择/编辑过的），其次 poolData（autoFill 或股池原始值）
      stockSource: strategyForm.stockSource || poolData.stockSource || undefined,
      channelBuyRange: strategyForm.channelBuyRange || poolData.channelBuyRange || undefined,
      channelStopLossRange: strategyForm.channelStopLossRange || poolData.channelStopLossRange || undefined,
      channelPosition: strategyForm.channelPosition || poolData.channelPosition || undefined,
    }

    await saveHoldingReview(holding.id, { personalNote: note, ...metrics })

    // 同步更新本地持股的指标值，切换股票回填时以本次保存为准（表单数据源为 review_holdings）
    Object.assign(holding, {
      dkStatus: metrics.dkStatus ?? null,
      bollStatus: metrics.bollStatus ?? null,
      skdjStatus: metrics.skdjStatus ?? null,
      macdStatus: metrics.macdStatus ?? null,
      // 股票来源 + 渠道商三字段本次保存后立即覆盖本地 holding，避免切股后回退
      stockSource: metrics.stockSource ?? holding.stockSource ?? null,
      channelBuyRange: metrics.channelBuyRange ?? holding.channelBuyRange ?? null,
      channelStopLossRange: metrics.channelStopLossRange ?? holding.channelStopLossRange ?? null,
      channelPosition: metrics.channelPosition ?? holding.channelPosition ?? null,
    })
  }

  /** 保存当前股票的评估条件（调用 StockAssessment 组件暴露的方法） */
  async function saveCurrentAssessment() {
    if (assessmentRef.value?.saveAssessment) {
      await assessmentRef.value.saveAssessment()
    }
  }

  /**
   * 保存前必填校验：股票来源（策略配置）、DK状态（股票指标）、复盘笔记
   * - 股票来源、DK状态：分别通过策略配置/股票指标 BaseForm 的 validate 方法触发 rules 校验
   * - 复盘笔记：手动校验非空，且不能只是模板原文（避免用户未补充内容直接提交）
   * @returns {Promise<boolean>} 校验是否通过
   */
  async function validateBeforeSave(actionText = '保存') {
    // 1. 校验策略配置 BaseForm（股票来源）
    if (strategyFormRef?.value) {
      try {
        await strategyFormRef.value.validate()
      } catch {
        ElMessage.error('请完善策略配置必填项（股票来源）')
        return false
      }
    }

    // 2. 校验股票指标 BaseForm（DK状态）
    if (indicatorFormRef?.value) {
      try {
        await indicatorFormRef.value.validate()
      } catch {
        ElMessage.error('请选择DK状态')
        return false
      }
    }

    // 3. 手动校验复盘笔记非空
    const note = currentNote.value?.trim() || ''
    if (!note) {
      await showNoteRequired('复盘笔记为空', actionText)
      return false
    }

    // 4. 额外校验：复盘笔记不能只是模板骨架（标题 + 今日涨跌注入 + 结构化行），避免用户未补充内容直接提交
    //    用 isTemplateOnlyNote 替代 buildBaseTemplate 全等比较：原实现依赖 todayChangeText 加载状态，
    //    officialQuote 未就绪时「模板+今日涨跌」≠「无今日行的模板」，无正文笔记会被放行保存（窗口期漏洞）
    if (isTemplateOnlyNote(note)) {
      await showNoteRequired('复盘笔记仍为模板原文，未补充任何内容', actionText)
      return false
    }

    return true
  }

  const handlePrev = () => {
    if (currentIndex.value > 0) {
      currentIndex.value--
    }
  }

  /** 跳回环节3并定位到当前股票的复盘笔记：切环节 → 展开笔记折叠卡 → 滚动到锚点 */
  async function jumpToCurrentStockNote() {
    if (activePhase.value !== 2) setPhase(2)
    sectionCollapseMap.reviewNotes = true
    await nextTick()
    // 与 FloatingToc scrollDelay=300 一致，等待环节3 DOM（v-if 重建）渲染完成后再滚动
    setTimeout(() => {
      document.querySelector('[data-toc-key="reviewNotes"]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 300)
  }

  /** 笔记未补充强提示：指明股票 + 确认后跳回环节3笔记处（环节4/5 无笔记输入框，必须引导跳转） */
  const showNoteRequired = (reasonText, actionText) => {
    const holding = currentHolding.value
    return ElMessageBox.alert(
      `股票「${holding?.stockName}（${holding?.stockCode}）」${reasonText}，无法${actionText}。\n请在【今天复盘】/【明天计划】下补充实际复盘内容后再提交。`,
      '复盘笔记未补充',
      { type: 'error', confirmButtonText: '去补充笔记', distinguishCancelAndClose: true }
    ).then(() => jumpToCurrentStockNote()).catch(() => {})
  }

  // 止损条件必填强提示：每只股票必须有撤离条件（以止损价 > 0 判定，止盈止损开关已废弃）
  const showStopLossRequired = (actionText) => {
    const holding = currentHolding.value
    return ElMessageBox.alert(
      `股票「${holding?.stockName}（${holding?.stockCode}）」未配置止损价，无法${actionText}。\n每只股票都必须有撤离条件，请在「条件交易」的「止盈止损」页签中填写「止损价」。`,
      '止损条件未配置',
      { type: 'error', confirmButtonText: '去填写', distinguishCancelAndClose: true }
    ).then(() => {}).catch(() => {})
  }

  // 止损是否已配置：止损价 > 0（止盈止损开关字段已废弃，不再参考）
  const hasStopLossCondition = () => Number(strategyForm.stopLossPrice) > 0

  // 网格基准价必填强提示：启动网格交易时基准价是网格买卖价的计算锚点，
  // 缺失（含现价跌破网格价格下限被置空后未重设）则网格买卖价无从计算，必须重新填写
  const showGridBasePriceRequired = (actionText) => {
    const holding = currentHolding.value
    return ElMessageBox.alert(
      `股票「${holding?.stockName}（${holding?.stockCode}）」已启动网格交易但未填写「基准价」，无法${actionText}。\n基准价是网格买卖价的计算锚点（现价跌破网格价格下限后会被置空），请在「条件交易」的「网格交易」页签中重新填写「基准价」。`,
      '网格基准价未配置',
      { type: 'error', confirmButtonText: '去填写', distinguishCancelAndClose: true }
    ).then(() => {}).catch(() => {})
  }

  // 网格下次买入价与止损价的最小间距（相对止损价的百分比）：小于该值禁止提交。
  // 买入价与止损价几乎重合时，网格买入后会立刻触及止损，交易失去意义且必然亏损。
  const GRID_NEXT_BUY_STOP_MIN_GAP_PCT = 1

  // 当前股-下次买入价是否与止损价间距不足 1%（硬门禁；页内红色告警与提交拦截共用）
  // 前提：已启动网格交易且基准价/跌档/止损价齐全，缺一不拦截（止损缺失另有强提示门禁）
  // 判定用未舍入买入价，避免按价格精度取整后 1% 边界翻转（calcGridNextBuyGap 内统一口径）
  const gridNextBuyStopTooClose = computed(() => {
    if (!conditionActiveTypes.value.includes('gridTrading')) return null
    return calcGridNextBuyGap({
      base: strategyForm.gridBasePrice,
      down: strategyForm.gridTradingDown,
      stop: strategyForm.stopLossPrice,
      minGapPct: GRID_NEXT_BUY_STOP_MIN_GAP_PCT,
    })
  })

  // 买入价与止损价间距不足 1% 的强提示（与 showGridLowerLimitRequired 同级）
  const showGridNextBuyStopTooCloseRequired = (actionText) => {
    const holding = currentHolding.value
    const info = gridNextBuyStopTooClose.value
    const code = holding?.stockCode
    return ElMessageBox.alert(
      `股票「${holding?.stockName}（${code}）」的下次买入价（${formatPrice(info?.nextBuyRaw, code)}）与止损价（${formatPrice(strategyForm.stopLossPrice, code)}）仅相差 ${Number(info?.gapPct ?? 0).toFixed(1)}%，不足止损价的 ${GRID_NEXT_BUY_STOP_MIN_GAP_PCT}%，无法${actionText}。\n买入价过于贴近止损价，买入后极易直接触发止损，请在「条件交易」的「网格交易」页签中调整「基准价」或「跌(%)」，使两者间距至少 ${GRID_NEXT_BUY_STOP_MIN_GAP_PCT}%。`,
      '买入价与止损价间距不足1%',
      { type: 'error', confirmButtonText: '去调整', distinguishCancelAndClose: true }
    ).then(() => {}).catch(() => {})
  }

  // 价格下限是否有效：网格下边界价不得低于止损价（缺任一项不拦截——止损缺失另有强提示）
  const gridLowerLimitValid = computed(() => {
    const limit = Number(strategyForm.gridPriceLowerLimit)
    const stop = Number(strategyForm.stopLossPrice)
    if (!(limit > 0) || !(stop > 0)) return true
    return limit >= stop
  })

  // 价格下限低于止损的强提示（与 showStopLossRequired 同级）
  const showGridLowerLimitRequired = (actionText) => {
    const holding = currentHolding.value
    return ElMessageBox.alert(
      `股票「${holding?.stockName}（${holding?.stockCode}）」的价格下限（${strategyForm.gridPriceLowerLimit}）低于止损价（${strategyForm.stopLossPrice}）。\n网格下边界价不得低于止损价，无法${actionText}，请先在「条件交易」的「网格交易」页签中调整「价格下限」。`,
      '价格下限低于止损',
      { type: 'error', confirmButtonText: '去调整', distinguishCancelAndClose: true }
    ).then(() => {}).catch(() => {})
  }

  // 盈利模式判定：优先 isProfit 字段（后端按 highestProfit 阈值判定），缺失时回退 pnlRatio >= 0（与项目约定一致）
  const isProfitMode = (poolData, holding) =>
    poolData?.isProfit != null ? poolData.isProfit === true : Number(holding?.pnlRatio) >= 0

  /**
   * 盈利模式止损价 ≥ 成本价门禁（当前股票 el-dialog 状态）
   * 命中后弹出 dialog，提供「去上调止损价」按钮滚动到条件交易锚点
   */
  const showStopLossBelowCostRequired = ref(false)
  const stopLossBelowCostMeta = reactive({ stockName: '', stockCode: '', stopText: '', costText: '' })

  const stopLossBelowCostRequired = computed(() => {
    const h = currentHolding.value
    if (!h) return false
    const pool = stockPoolDataMap.value[h.stockCode] || {}
    const cost = Number(costBreakdown.value?.costPrice) || 0
    return isProfitStopLossBelowCost({
      isProfit: pool.isProfit === true,
      stopLossPrice: strategyForm.stopLossPrice,
      costPrice: cost,
    })
  })

  // 打开「当前股票止损低于成本」dialog 并记录元信息
  const openStopLossBelowCostRequired = () => {
    const holding = currentHolding.value
    const cost = Number(costBreakdown.value?.costPrice) || 0
    stopLossBelowCostMeta.stockName = holding?.stockName || ''
    stopLossBelowCostMeta.stockCode = holding?.stockCode || ''
    stopLossBelowCostMeta.stopText = formatPrice(strategyForm.stopLossPrice, holding?.stockCode)
    stopLossBelowCostMeta.costText = formatPrice(cost, holding?.stockCode)
    showStopLossBelowCostRequired.value = true
  }

  /**
   * 盈利模式止损价 ≥ 成本价门禁（批量 el-dialog 状态，「完成个人复盘」用）
   * 命中股票列表以名称串展示，提示逐只上调止损价
   */
  const showStopLossBelowCostBatch = ref(false)
  const stopLossBelowCostBatchNames = ref('')

  // 收集全部「盈利止损价低于成本价」的股票名称串（调用方弹窗展示）
  const collectStopLossBelowCostBatchNames = () => {
    const currentGatedStockCode = currentHolding.value?.stockCode
    const names = holdings.value
      .filter(h => {
        const map = stockPoolDataMap.value[h.stockCode] || {}
        const isCurrent = h.stockCode === currentGatedStockCode
        const stop = isCurrent ? strategyForm.stopLossPrice : map.stopLossPrice
        const cost = h.costPrice
        return isProfitStopLossBelowCost({
          isProfit: map.isProfit === true,
          stopLossPrice: stop,
          costPrice: cost,
        })
      })
      .map(h => `${h.stockName}(${h.stockCode})`)
    return names.join('、')
  }

  // 滚动到「条件交易」锚点（去上调止损价按钮触发）
  const scrollToConditionTrading = () => {
    nextTick(() => {
      document.querySelector('[data-toc-key="conditionTrading"]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // 冻结数量规则是否触发：盈利模式 且 已启动网格交易（当前股票以表单勾选的启动类型为准）
  const gridFrozenRuleActive = computed(() =>
    isProfitMode(currentRiskStatus.value, currentHolding.value) &&
    conditionActiveTypes.value.includes('gridTrading')
  )

  // 盈利+网格交易必须填写冻结数量：冻结底仓保证网格继续做 T 获取更大盈利
  const gridFrozenQtyValid = computed(() => {
    if (!gridFrozenRuleActive.value) return true
    return Number(strategyForm.gridFrozenQty) > 0
  })

  // 冻结数量未填的强提示（与 showStopLossRequired 同级）
  const showGridFrozenRequired = (actionText) => {
    const holding = currentHolding.value
    return ElMessageBox.alert(
      `股票「${holding?.stockName}（${holding?.stockCode}）」处于盈利模式且已启动网格交易，必须填写「冻结数量」，无法${actionText}。\n盈利持仓需冻结底仓数量，保证网格继续做 T 获取更大盈利。请在「条件交易」的「网格交易」页签中填写「冻结数量」（可用推荐参数条「一键填充」）。`,
      '盈利网格缺少冻结数量',
      { type: 'error', confirmButtonText: '去填写', distinguishCancelAndClose: true }
    ).then(() => {}).catch(() => {})
  }

  // 冻结上涨：持仓已全部冻结（持仓量 <= 冻结数量）且收盘价已涨过网格基准价。
  // 表示冻结底仓随价格上涨已升值、网格基准偏旧，需跟进更新基准价。
  const gridFrozenRisen = computed(() => {
    const qty = Number(currentHolding.value?.quantity) || 0
    const frozenQty = Number(strategyForm.gridFrozenQty) || 0
    const base = Number(strategyForm.gridBasePrice) || 0
    const close = Number(officialQuote.value?.close) || 0
    // 持仓量 >0 且已全部冻结（<= 冻结数量），且现价 > 基准价 才算「冻结上涨」
    return qty > 0 && frozenQty > 0 && qty <= frozenQty && base > 0 && close > base
  })

  // 冻结上涨必填校验：冻结上涨时必须填写网格基准价（更新基准价后天然满足）
  const gridFrozenRisenRequired = computed(() => {
    if (!gridFrozenRisen.value) return true
    return Number(strategyForm.gridBasePrice) > 0
  })

  // 冻结上涨未更新基准价的强提示（引导去「网格交易」页签填写）
  const showGridFrozenBaseRequired = (actionText) => {
    const holding = currentHolding.value
    return ElMessageBox.alert(
      `股票「${holding?.stockName}（${holding?.stockCode}）」已全部冻结且价格已上涨超过网格基准价，必须更新「网格基准价」以跟进获利，无法${actionText}。\n请在「条件交易」的「网格交易」页签中更新「基准价」（建议基准价 = 现价 ${officialQuote.value?.close ?? '—'}，并清除旧冻结点）。`,
      '冻结股票需更新网格基准价',
      { type: 'error', confirmButtonText: '去更新', distinguishCancelAndClose: true }
    ).then(() => {}).catch(() => {})
  }

  // 已提示过「冻结上涨需更新基准价」的股票代码集合（切换后再回来不重复弹窗）
  const frozenRisenPromptedCodes = new Set()

  // 切换股票时发现「冻结上涨」，弹出确认框引导更新网格基准价：
  // 确认 → 基准价更新为现价，并清空旧冻结点（旧冻结点基于旧基准价，价格上移后失效）
  const promptUpdateGridFrozenBase = () => {
    const holding = currentHolding.value
    const close = Number(officialQuote.value?.close)
    const base = Number(strategyForm.gridBasePrice) || 0
    return ElMessageBox.confirm(
      `股票「${holding?.stockName}（${holding?.stockCode}）」已全部冻结，且价格已上涨至 ${close}（基准价 ${base}），建议更新网格基准价以跟进获利。\n是否将基准价更新为现价 ${close}，并清除旧冻结点？`,
      '冻结股票已上涨',
      {
        confirmButtonText: '更新基准价',
        cancelButtonText: '暂不调整',
        type: 'warning',
        distinguishCancelAndClose: true,
      }
    ).then(() => {
      strategyForm.gridBasePrice = Number(close.toFixed(3))
      strategyForm.gridFreezePoints = []
    }).catch(() => {})
  }

  /* ===== 股价跌破价格线置空规则 ===== */

  // 股价跌破价格线判定：现价（收盘价口径）已跌破网格价格下限或止损价，旧价格线失效。
  // - 跌破网格价格下限 → 网格基准价失效（价格已离开网格区间，旧基准价失去锚定意义）
  // - 跌破止损价 → 止损价失效（止损条件已触发，旧撤离线不再适用）
  // 返回 null 表示未跌破；命中时返回明细供置空弹窗与页内告警共用
  const gridPriceBrokenInfo = computed(() => {
    const close = Number(officialQuote.value?.close) || 0
    if (!(close > 0)) return null
    const limit = Number(strategyForm.gridPriceLowerLimit) || 0
    const stop = Number(strategyForm.stopLossPrice) || 0
    const belowLimit = limit > 0 && close < limit
    const belowStop = stop > 0 && close < stop
    if (!belowLimit && !belowStop) return null
    return { belowLimit, belowStop, limit, stop, close }
  })

  // 已提示过「股价跌破需置空」的股票代码集合（切换后再回来不重复弹窗）
  const priceBrokenPromptedCodes = new Set()

  // 切换股票时发现现价已跌破网格价格下限/止损价，弹出确认框：
  // 确认 → 置空失效的「网格基准价」/「止损价」（旧价格线已被跌破，继续沿用无意义）；
  // 置空后由「止损价必填」「网格基准价必填」提交门禁强制重新设定新价格，形成闭环
  const promptResetBrokenPrices = () => {
    const holding = currentHolding.value
    const info = gridPriceBrokenInfo.value
    if (!holding || !info) return Promise.resolve()
    const code = holding.stockCode
    const brokenText = [
      info.belowLimit ? `网格价格下限 ${formatPrice(info.limit, code)}` : null,
      info.belowStop ? `止损价 ${formatPrice(info.stop, code)}` : null,
    ].filter(Boolean).join('、')
    const clearText = [
      info.belowLimit ? '「网格基准价」' : null,
      info.belowStop ? '「止损价」' : null,
    ].filter(Boolean).join('与')
    return ElMessageBox.confirm(
      `股票「${holding.stockName}（${code}）」现价 ${formatPrice(info.close, code)} 已跌破${brokenText}，旧价格线已失效。\n是否置空${clearText}？置空后请在「条件交易」中重新设定。`,
      '股价已跌破价格线',
      {
        confirmButtonText: '置空并重设',
        cancelButtonText: '暂不处理',
        type: 'warning',
        distinguishCancelAndClose: true,
      }
    ).then(() => {
      // 仅置空被跌破侧对应的字段：跌破下限清基准价、跌破止损清止损价
      if (info.belowLimit) strategyForm.gridBasePrice = undefined
      if (info.belowStop) strategyForm.stopLossPrice = undefined
      ElMessage.success('已置空失效价格，请在「条件交易」中重新设定')
    }).catch(() => {})
  }

  // 跌破检测触发：切股时行情（officialQuote）与表单回填（syncFromData）是两条异步链、先后不定，
  // 合并监听两边关键字段，任一就绪即判定（两边都就绪前 info 为 null 不触发）；每股每次会话仅提示一次
  watch(
    () => [officialQuote.value, strategyForm.gridPriceLowerLimit, strategyForm.stopLossPrice],
    () => {
      const code = currentHolding.value?.stockCode
      if (!code || priceBrokenPromptedCodes.has(code)) return
      if (!gridPriceBrokenInfo.value) return
      priceBrokenPromptedCodes.add(code)
      promptResetBrokenPrices()
    }
  )

  /**
   * 网格交易参数是否相对股池已保存值发生变更（涨/跌档位 或 网格基准价）
   * 「下一只」前据此提示确认，避免状态联动/手动修改后的档位被静默保存
   */
  const gridTradingChanged = computed(() => {
    const code = currentHolding.value?.stockCode
    const data = code ? stockPoolDataMap.value[code] : null
    if (!data) return false
    // 档位对比：表单值与股池已保存 "涨/跌" 串解析值逐一比对（保存值为空且表单有值视为新增）
    const saved = splitGridTradingValue(data.gridTrading)
    const formUp = strategyForm.gridTradingUp
    const formDown = strategyForm.gridTradingDown
    const hasFormTier = (formUp != null && formUp !== '') || (formDown != null && formDown !== '')
    const tierChanged = saved
      ? hasFormTier && (Number(formUp) !== saved.up || Number(formDown) !== saved.down)
      : hasFormTier
    // 基准价对比：表单有值且与已保存值不同
    const baseChanged = Number(strategyForm.gridBasePrice) > 0
      && Number(strategyForm.gridBasePrice) !== Number(data.gridBasePrice)
    return tierChanged || baseChanged
  })

  /** 网格变更确认弹窗文案：展示表单当前值 vs 股池已保存值，便于用户判断是否采用 */
  function buildGridChangeConfirmText() {
    const code = currentHolding.value?.stockCode
    const data = code ? stockPoolDataMap.value[code] : null
    const saved = data ? splitGridTradingValue(data.gridTrading) : null
    const formTierText = `涨${strategyForm.gridTradingUp ?? '-'}%/跌${strategyForm.gridTradingDown ?? '-'}%`
    const savedTierText = saved ? `涨${saved.up}%/跌${saved.down}%` : '未设置'
    const baseChanged = Number(strategyForm.gridBasePrice) > 0
      && Number(strategyForm.gridBasePrice) !== Number(data?.gridBasePrice)
    const baseText = baseChanged
      ? `；基准价 ${strategyForm.gridBasePrice}（已保存 ${data?.gridBasePrice ?? '未设置'}）`
      : ''
    return `当前网格档位：${formTierText}，股池已保存：${savedTierText}${baseText}。是否保存更新后的网格交易参数并进入下一只？`
  }

  const handleNext = async () => {
    // 如果没有未编辑的持股，不执行
    if (!holdings.value.some(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)) return

    // 网格交易参数变更确认：表单档位/基准价与股池已保存值不一致时提示，
    // 「否」仅关闭提示框本次不保存不跳转（下次点击仍有变更会再提示），「是」继续原有校验+保存流程
    if (gridTradingChanged.value) {
      try {
        await ElMessageBox.confirm(
          buildGridChangeConfirmText(),
          '网格交易参数已变更',
          {
            confirmButtonText: '是，保存并继续',
            cancelButtonText: '否，稍后处理',
            type: 'warning',
            distinguishCancelAndClose: true,
          }
        )
      } catch {
        return // 「否」/关闭：中断流程，保留表单变更待下次确认
      }
    }

    // 止损条件必填校验：每只股票必须有撤离条件，未配置止损价则拦截
    if (!hasStopLossCondition()) {
      await showStopLossRequired('进入下一只')
      return
    }

    // 网格基准价必填校验：启动网格交易时基准价是网格买卖价的锚点（跌破下限置空后需重设）
    if (conditionActiveTypes.value.includes('gridTrading') && !(Number(strategyForm.gridBasePrice) > 0)) {
      await showGridBasePriceRequired('进入下一只')
      return
    }

    // 盈利模式止损价 ≥ 成本价门禁：盈利股止损价低于成本则禁止提交（止损应随盈利上移）
    if (stopLossBelowCostRequired.value) {
      openStopLossBelowCostRequired()
      return
    }

    // 价格下限硬性校验：网格下边界价不得低于止损价，违反则拦截
    if (!gridLowerLimitValid.value) {
      await showGridLowerLimitRequired('进入下一只')
      return
    }

    // 下次买入价与止损价间距硬性校验：相差不足止损价 1% 则拦截（买入后极易立刻触发止损）
    if (gridNextBuyStopTooClose.value?.tooClose) {
      await showGridNextBuyStopTooCloseRequired('进入下一只')
      return
    }

    // 盈利+网格交易冻结数量硬性校验：未填冻结数量则拦截
    if (!gridFrozenQtyValid.value) {
      await showGridFrozenRequired('进入下一只')
      return
    }

    // 冻结上涨必填校验：冻结股票价格已上涨则必须更新网格基准价
    if (!gridFrozenRisenRequired.value) {
      await showGridFrozenBaseRequired('进入下一只')
      return
    }

    // 保存前必填校验：股票来源、DK状态、复盘笔记
    const isValid = await validateBeforeSave('进入下一只')
    if (!isValid) return

    // 校验通过后笔记一定非空，直接保存
    const note = currentNote.value?.trim() || ''

    // 先保存评估条件（单独处理，确保错误不被静默吞掉）
    let assessmentSaved = false
    try {
      await saveCurrentAssessment()
      assessmentSaved = true
    } catch (e) {
      console.error('保存评估条件失败:', e)
    }

    // note 必填校验已通过，直接保存笔记和策略；任一失败都不标 DRAFT、不跳下一只，防止笔记静默丢失
    const saveResults = await Promise.allSettled([
      saveCurrentStrategy(),
      saveCurrentHoldingReview(),
    ])
    const failedSaves = saveResults.filter((r) => r.status === 'rejected')
    if (failedSaves.length > 0) {
      console.error('保存笔记/策略失败:', failedSaves.map((r) => r.reason))
      ElMessage.error(`当前股票数据保存失败（${failedSaves.length} 项），请重试，未保存成功前不会跳转下一只`)
      return
    }

    if (assessmentSaved) {
      ElMessage.success('已保存')
    } else {
      ElMessage.warning('部分数据保存失败，请检查评估条件')
      return
    }

    // 检查当前股票是否有风险，有则弹出确认
    if (currentRiskStatus.value) {
      const { dangerLevel, stockStatus } = currentRiskStatus.value
      const isDanger = dangerLevel === 'danger' || stockStatus === '撤离'

      if (isDanger) {
        try {
          await ElMessageBox.confirm(
            `当前股票「${currentHolding.value?.stockName}」(${currentHolding.value?.stockCode}) 状态为「${dangerLevel === 'danger' ? '危险' : stockStatus}」，存在风险。\n请确认是否已充分评估风险，继续下一步？`,
            '风险提示',
            {
              confirmButtonText: '已知晓风险，继续',
              cancelButtonText: '返回检查',
              type: 'warning',
              distinguishCancelAndClose: true,
            }
          )
        } catch {
          // 用户取消，不跳转
          return
        }
      }
    }

    // 更新当前持股的本地状态为 DRAFT（note 必填校验已通过，一定非空）
    if (holdings.value[currentIndex.value]) {
      holdings.value[currentIndex.value].personalReviewStatus = 'DRAFT'
    }

    // 查找下一个未编辑的持股：先往后找，找不到则从头开始找
    let nextIndex = holdings.value.findIndex(
      (h, i) => i > currentIndex.value && (h.personalReviewStatus === null || h.personalReviewStatus === undefined)
    )
    if (nextIndex === -1) {
      nextIndex = holdings.value.findIndex(
        (h, i) => i < currentIndex.value && (h.personalReviewStatus === null || h.personalReviewStatus === undefined)
      )
    }
    if (nextIndex !== -1) {
      const nextHolding = holdings.value[nextIndex]
      const nextCode = nextHolding?.stockCode
      const nextPoolData = nextCode ? stockPoolDataMap.value[nextCode] : null

      // 检查锁定配置：有锁定配置 或 处于欠缺状态时，提醒是否添加计划
      const hasNextLockConfig = nextPoolData && (
        (nextPoolData.stockLock && Number(nextPoolData.stockLock) > 0) ||
        (nextPoolData.amountLock && Number(nextPoolData.amountLock) > 0)
      )
      const nextIsDeficient = nextPoolData?.stockStatus === '欠缺'

      if (hasNextLockConfig || nextIsDeficient) {
        const reason = nextIsDeficient
          ? `当前处于「欠缺」状态（${nextPoolData.remark || '持仓/市值低于锁定值'}）`
          : `配置了${Number(nextPoolData.stockLock) > 0 ? `股票锁定 ${nextPoolData.stockLock} 股` : `金额锁定 ${nextPoolData.amountLock} 元`}`

        // 记录原索引，用户取消时回退到原股票
        const originalIndex = currentIndex.value

        // 先切换到下一只股票，让用户看到页面
        currentIndex.value = nextIndex

        // 等待 DOM 更新完成，再滚动到顶部
        await nextTick()
        const mainEl = document.querySelector('main')
        if (mainEl) {
          mainEl.scrollTo({ top: 0, behavior: 'smooth' })
          // 等待平滑滚动完成后再弹框，避免弹框遮挡滚动过程
          await new Promise(resolve => setTimeout(resolve, 400))
        }

        try {
          await ElMessageBox.confirm(
            `当前股票「${nextHolding.stockName}」(${nextHolding.stockCode}) ${reason}，是否添加计划？`,
            '锁定配置提醒',
            {
              confirmButtonText: '添加计划',
              cancelButtonText: '取消',
              type: 'warning',
              distinguishCancelAndClose: true,
            }
          )
          // 用户确认 → 关闭确认框，保持在下一只股票，打开计划弹窗
          showPlanDialog.value = true
          return
        } catch {
          // 用户取消/关闭 → 关闭确认框，切换回原来的股票
          currentIndex.value = originalIndex
          await nextTick()
          document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
          return
        }
      }

      // 无锁定配置 → 正常切换
      currentIndex.value = nextIndex
      // 切换后自动滚动到 main 顶部
      nextTick(() => {
        document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
      })
    }
  }

  /* 添加计划弹窗（handleAddPlan/handlePlanConfirm）已抽离至 personalReview/useReviewPlans.js */

  /**
   * 兜底保存「已填写但尚未落库」的持股笔记（个人复盘完成前的最后防线）：
   * 覆盖用户通过页签切换逐股填写、未逐只点「下一只」导致的漏存；
   * 仅保存 notesMap 中笔记非空且非模板骨架（仅标题+今日涨跌+结构化行，由 isTemplateOnlyNote 判定）的股票，
   * 避免把纯模板误存为 DRAFT。保存成功同步本地状态为 DRAFT，使后续 unedited 检查只拦截真正未写的股票；
   * 失败不阻塞完成流程（静默记日志），逐只处理时仍会走完整保存。
   * @returns {Promise<string[]>} 本次兜底保存的「股票名(代码)」列表
   */
  async function persistPendingNotes() {
    const savedNames = []
    const pending = holdings.value.filter((h) => {
      if (h.personalReviewStatus === 'DRAFT' || h.personalReviewStatus === 'COMPLETED') return false
      const note = (notesMap.value[h.id] || '').trim()
      if (!note) return false
      // 仅有模板骨架（标题 + 今日涨跌 + 结构化行）不算已填写内容，避免把「模板+今日涨跌」误保存为 DRAFT
      if (isTemplateOnlyNote(note)) return false
      return true
    })
    if (pending.length === 0) return savedNames
    const results = await Promise.allSettled(
      pending.map((h) => saveHoldingReview(h.id, { personalNote: (notesMap.value[h.id] || '').trim() }))
    )
    results.forEach((r, i) => {
      const h = pending[i]
      if (r.status === 'fulfilled') {
        // 同步本地状态为 DRAFT，避免 unedited 检查再次拦截这只已保存笔记的股票
        h.personalReviewStatus = 'DRAFT'
        savedNames.push(`${h.stockName}(${h.stockCode})`)
      } else {
        console.error('兜底保存未复盘笔记失败:', h?.stockCode, r.reason)
      }
    })
    if (savedNames.length > 0) {
      ElMessage.success(`已自动保存未提交的复盘笔记：${savedNames.join('、')}`)
    }
    return savedNames
  }

  const handleComplete = async () => {
    if (holdings.value.length === 0) {
      ElMessage.warning('没有需要复盘的股票')
      return
    }

    // 兜底保存已填写但未落库的持股笔记（页签切换漏存场景），保存后 unedited 检查只拦截真正未写的股票
    await persistPendingNotes()

    // 检查是否有仍未编辑的持股（personalReviewStatus 为 NULL）
    const unedited = holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
    if (unedited.length > 0) {
      const names = unedited.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.warning(`还有 ${unedited.length} 只股票未完成个人复盘，请先逐只完成后提交：${names}`)
      return
    }

    // 止损条件必填校验：每只股票都必须有撤离条件（止损价 > 0，止盈止损开关已废弃）
    const missingStopLoss = holdings.value.filter(h => {
      const map = stockPoolDataMap.value[h.stockCode]
      return !(Number(map?.stopLossPrice) > 0)
    })
    if (missingStopLoss.length > 0) {
      const names = missingStopLoss.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.error(`以下股票未配置止损价（撤离条件），提交前请先逐只填写「止损价」：${names}`)
      return
    }

    // 网格基准价必填校验（全部持股）：启动网格交易的股票必须填写基准价（网格买卖价的计算锚点）
    // 当前股票取表单实时值（可能尚未经「下一只」写回 stockPoolDataMap）；其余股票取落库 map
    const missingGridBase = holdings.value.filter(h => {
      const map = stockPoolDataMap.value[h.stockCode]
      const isCurrent = h.stockCode === currentHolding.value?.stockCode
      const gridActive = isCurrent
        ? conditionActiveTypes.value.includes('gridTrading')
        : map ? inferActiveTypesFromData(map).includes('gridTrading') : false
      if (!gridActive) return false
      const base = isCurrent ? strategyForm.gridBasePrice : map?.gridBasePrice
      return !(Number(base) > 0)
    })
    if (missingGridBase.length > 0) {
      const names = missingGridBase.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.error(`以下股票已启动网格交易但未填写「基准价」（网格买卖价的计算锚点，跌破下限置空后需重设），提交前请先逐只填写：${names}`)
      return
    }

    // 盈利模式止损价 ≥ 成本价门禁（全部持股）：盈利股止损价低于成本则禁止提交（止损应随盈利上移）
    // 当前股票取表单实时值（可能尚未经「下一只」回写 stockPoolDataMap）；其余股票取落库 map 与复盘行成本
    const gatedNames = collectStopLossBelowCostBatchNames()
    if (gatedNames) {
      stopLossBelowCostBatchNames.value = gatedNames
      showStopLossBelowCostBatch.value = true
      return
    }

    // 价格下限硬性校验（全部持股）：网格下边界价不得低于止损价，违反则拦截
    const lowerLimitErrors = holdings.value.filter(h => {
      const map = stockPoolDataMap.value[h.stockCode]
      const limit = Number(map?.gridPriceLowerLimit)
      const stop = Number(map?.stopLossPrice)
      return (limit > 0 && stop > 0) && limit < stop
    })
    if (lowerLimitErrors.length > 0) {
      const names = lowerLimitErrors.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.error(`以下股票的价格下限低于止损价，提交前请先逐只调整「价格下限」（网格下边界价不得低于止损价）：${names}`)
      return
    }

    // 下次买入价与止损价间距硬性校验（全部持股）：相差不足止损价 1% 则拦截。
    // 当前股票表单值可能尚未经「下一只」写回 stockPoolDataMap（本校验早于 saveCurrentStrategy），
    // 故当前股必须取 strategyForm 实时值，否则用户在最后一只直接点完成会绕开门禁；其余股票取落库 map，
    // 跌档从 gridTrading "涨/跌" 合并串解析（脏串解析为 null 时跳过，不误伤）。
    const currentCode = currentHolding.value?.stockCode
    const nextBuyTooCloseErrors = holdings.value.filter(h => {
      const map = stockPoolDataMap.value[h.stockCode]
      const isCurrent = h.stockCode === currentCode
      const gridActive = isCurrent
        ? conditionActiveTypes.value.includes('gridTrading')
        : map ? inferActiveTypesFromData(map).includes('gridTrading') : false
      if (!gridActive) return false
      const down = isCurrent
        ? strategyForm.gridTradingDown
        : splitGridTradingValue(map?.gridTrading)?.down
      return calcGridNextBuyGap({
        base: isCurrent ? strategyForm.gridBasePrice : map?.gridBasePrice,
        down,
        stop: isCurrent ? strategyForm.stopLossPrice : map?.stopLossPrice,
        minGapPct: GRID_NEXT_BUY_STOP_MIN_GAP_PCT,
      })?.tooClose === true
    })
    if (nextBuyTooCloseErrors.length > 0) {
      const names = nextBuyTooCloseErrors.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.error(`以下股票的下次买入价与止损价相差不足止损价的1%（网格买入后极易立刻触发止损），提交前请先逐只调整网格「基准价」或「跌(%)」拉开间距：${names}`)
      return
    }

    // 冻结数量硬性校验（全部持股）：盈利模式且已启动网格交易的股票，冻结数量必须 > 0（冻结底仓继续做 T 扩大盈利）
    const missingFrozenQty = holdings.value.filter(h => {
      const map = stockPoolDataMap.value[h.stockCode]
      const gridActive = map ? inferActiveTypesFromData(map).includes('gridTrading') : false
      return isProfitMode(map, h) && gridActive && !(Number(map?.gridFrozenQty) > 0)
    })
    if (missingFrozenQty.length > 0) {
      const names = missingFrozenQty.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.error(`以下股票盈利且启动网格交易但未填写冻结数量（需冻结底仓继续做 T），提交前请先逐只填写「冻结数量」：${names}`)
      return
    }

    // 冻结上涨必填校验：当前股票冻结且价格已上涨过基准价，提交前必须更新网格基准价
    if (!gridFrozenRisenRequired.value) {
      await showGridFrozenBaseRequired('完成个人复盘')
      return
    }

    // 保存前必填校验：当前股票的股票来源、DK状态、复盘笔记
    const isValid = await validateBeforeSave('完成个人复盘')
    if (!isValid) return

    // 先保存当前股票（评估条件 + 笔记 + 策略）：确保即使后续被关注股门禁拦截，
    // 当前股票笔记也已落库，不再因「完成」被拦截而丢失（历史 bug：门禁先于保存导致最后一只笔记丢失）
    submitting.value = true
    try {
      // 1. 保存当前股票的评估条件（确保在完成前持久化）
      await saveCurrentAssessment()
      // 2. 保存当前股票的笔记 + 风控指标固化（确保最后一只股票的 gridTier/warningPrice/withdrawalPrice 被固化）
      await saveCurrentHoldingReview()
      // 3. 保存当前股票的策略/条件交易字段到 stock_pool
      // 最后一只股票可能未经过「下一只」的 saveCurrentStrategy，表单最新值尚未写回 stockPoolDataMap，
      // 若直接用 map 旧值批量保存会把刚填写的数据覆盖丢失，必须先保存当前股票
      await saveCurrentStrategy()
    } catch (error) {
      console.error('保存当前股票失败(完成复盘前):', error)
      ElMessage.error(`当前股票数据保存失败，请重试：${error?.message || '未知错误'}`)
      return
    } finally {
      submitting.value = false
    }

    // 关注股购入检查：仅确保候选已加载且已确认（AI 自动确认 / 无候选），未确认时拦截
    if (!purchaseCheckLoaded.value) {
      await loadWatchlistPurchaseCheck()
    }
    if (!purchaseCheckReady.value) {
      ElMessage.warning('当前股票复盘内容已自动保存。请先在环节4完成关注股票购入检查（AI 分析）后再提交')
      return
    }

    // 渠道商持仓检查：仅确保候选已加载（仅展示 AI 分析，不再作为完成复盘的门禁）
    if (!channelHoldingCheckLoaded.value) {
      await loadChannelHoldingCheck()
    }

    // 弹窗确认是否完成所有复盘
    try {
      await ElMessageBox.confirm(
        '确定要完成所有股票的本次复查吗？提交后将批量标记为"已完成"，不可再编辑。',
        '确认完成',
        {
          confirmButtonText: '确认完成',
          cancelButtonText: '返回检查',
          type: 'info',
        }
      )
    } catch {
      return
    }

    submitting.value = true
    try {
      // 保存所有股票的策略到 stock_pool
      // 注意：保存对象需套用 applyConditionTypeClearing，未启动的条件交易类型字段以 null/'' 置空；
      // 启动类型必须按每只股票自身字段值推断（inferActiveTypesFromData），
      // 若统一用当前股票的 conditionActiveTypes 清空，会把其他股票已保存的类型字段误清（历史 bug：昨天填写今天变空）
      const savePromises = Object.entries(stockPoolDataMap.value)
        .filter(([_, data]) => data.stockPoolId)
        .map(([code, data]) => {
          const activeTypes = inferActiveTypesFromData(data)
          return updateStockPool(data.stockPoolId, applyConditionTypeClearing({
            warningLine: data.warningLine,
            withdrawalLine: data.withdrawalLine,
            stockStatus: data.stockStatus || undefined,
            // 市场状态（上升/下跌/震荡/超买/超卖）：不在条件交易组内，applyConditionTypeClearing 不会误清
            marketStatus: data.marketStatus || undefined,
            industry: data.industry || undefined,
            stockSource: data.stockSource || undefined,
            // 渠道商信息（调入区间/止损区间/仓位）
            channelBuyRange: data.channelBuyRange || undefined,
            channelStopLossRange: data.channelStopLossRange || undefined,
            channelPosition: data.channelPosition || undefined,
            note: data.note || undefined,
            tradingStrategy: data.tradingStrategy || undefined,
            gridTrading: data.gridTrading || undefined,
            // 网格交易扩展字段（与 getSaveData 一致）
            gridBasePrice: data.gridBasePrice ?? undefined,
            gridSellQty: data.gridSellQty ?? undefined,
            gridBuyQty: data.gridBuyQty ?? undefined,
            gridFrozenQty: data.gridFrozenQty ?? undefined,
            gridPriceLowerLimit: data.gridPriceLowerLimit ?? undefined,
            // 冻结点列表：map 存的是后端返回的 JSON 字符串，统一序列化提交
            gridFreezePoints: typeof data.gridFreezePoints === 'string'
              ? (data.gridFreezePoints || undefined)
              : (Array.isArray(data.gridFreezePoints) && data.gridFreezePoints.length
                  ? JSON.stringify(data.gridFreezePoints)
                  : undefined),
            stockLock: data.stockLock,
            amountLock: data.amountLock,
            // 条件交易字段（止盈止损 + 回落卖出/反弹买入 参数）
            // 止盈止损扩展字段（与 getSaveData 一致；基准价已从表单移除）
            takeProfitPrice: data.takeProfitPrice ?? undefined,
            isPullbackSell: data.isPullbackSell || undefined,
            pullbackSellPercent: data.pullbackSellPercent ?? undefined,
            stopLossPrice: data.stopLossPrice ?? undefined,
            orderQuantity: data.orderQuantity ?? undefined,
            pullbackSellPeak: data.pullbackSellPeak ?? undefined,
            pullbackSellCumulative: data.pullbackSellCumulative ?? undefined,
            bounceBuyLow: data.bounceBuyLow ?? undefined,
            bounceBuyCumulative: data.bounceBuyCumulative ?? undefined,
            // DK状态保存到 stock_pool
            dkStatus: data.dkStatus || undefined,
            // BOLL指标保存到 stock_pool
            bollStatus: data.bollStatus || undefined,
          }, activeTypes))
        })
      await Promise.allSettled(savePromises)

      // 批量完成所有持股复盘（DRAFT → COMPLETED）
      const res = await batchCompleteHoldings(reviewId.value)
      if (res.code === 0) {
        ElMessage.success('所有持股复盘已完成！')
        router.push({ path: '/reviews/detail', query: { uuid: review.value?.uuid } })
      } else {
        ElMessage.error(res.message || '保存失败，请重试')
      }
    } catch (error) {
      console.error('保存失败:', error)
      ElMessage.error(error?.message || '保存失败，请重试')
    } finally {
      submitting.value = false
    }
  }

  const handleBack = () => {
    router.back()
  }

  /** 跳转到复盘详情页查看已完成复盘 */
  const handleViewHistory = () => {
    router.push({ path: '/reviews/detail', query: { uuid: review.value?.uuid } })
  }

  /** 点击卡片栏切换股票 */
  function handleTabClick(index) {
    if (index === currentIndex.value) return
    currentIndex.value = index
    // 切换后自动滚动到 main 顶部
    nextTick(() => {
      document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
    })
  }

  /**
   * 跳转到指定股票的条件交易（「需更新止损价」推荐卡片/提交门禁「去上调」用）：
   * 切换股票 + 展开条件交易卡片 + 滚动到条件交易锚点
   */
  function focusConditionTradingByCode(stockCode) {
    const idx = holdings.value.findIndex(h => h.stockCode === stockCode)
    if (idx < 0) return
    if (activePhase.value !== 1) setPhase(1)
    currentIndex.value = idx
    sectionCollapseMap.conditionTrading = true  // 展开条件交易卡片
    scrollToConditionTrading()
  }

  /** 切换折叠卡片展开/收起 */
  function toggleSection(key) {
    sectionCollapseMap[key] = !sectionCollapseMap[key]
  }

  onMounted(() => {
    // 加载趋势参考字典（用于在股价趋势下方显示对应规律）
    loadTrendRules()
    // 预加载 grid_trading 字典（用于在指标网格显示"实际档位"标签）
    loadDictOptions('grid_trading')
    // 加载图表显示天数配置（常用配置统一控制）
    loadChartDisplayDays()
    // 加载「调整最高盈利」预览所需的系统配置和字典默认值
    loadAdjustPreludeConfigs()
    // 板块候选与概念板块页同源
    loadIndustryConceptOptions()
  })

  /**
   * 板块候选与概念板块页同源：拉取概念库名称作为 tagsSelect 候选（允许自由输入兜底）
   * 仅作用于个人复盘页板块字段；失败静默，allow-create 仍可自由输入
   */
  async function loadIndustryConceptOptions() {
    try {
      const res = await getConceptBoardList({ page: 1, pageSize: 1000 })
      const list = res.data?.list || []
      const names = [...new Set(list.map((b) => b?.name).filter(Boolean))]
      const industryField = strategyFields.find((f) => f.prop === 'industry')
      if (industryField) {
        industryField.options = names.map((name) => ({ label: name, value: name }))
      }
    } catch { /* 候选加载失败不阻塞：allow-create 仍可自由输入 */ }
  }

  // 路由 uuid/id 变化时重新加载（列表点「继续个人复盘」等同路由换参场景）
  watch(
    reviewId,
    (id, prevId) => {
      if (!id) return
      if (prevId !== undefined && id !== prevId) {
        resetReviewState()
      }
      loadReview()
    },
    { immediate: true },
  )

  /** 图表显示天数（从常用配置加载，默认 30） */
  const chartDisplayDays = ref(30)

  /** 加载图表显示天数配置 */
  async function loadChartDisplayDays() {
    try {
      const res = await getSysConfigByKey('chart_display_days')
      const val = Number(res.data?.configValue)
      if (val > 0) chartDisplayDays.value = val
    } catch { /* 加载失败使用默认值 30 */ }
  }

  return {
    // 状态
    loading, submitting, aiRetryLoading, review, holdings, currentIndex, notesMap, predictionMap, stockPlanMap,
    previousRecord, previousRecordLoading, previousRecordList, currentPreviousIndex,
    stockPoolDataMap, stockPoolLoading,
    sectionCollapseMap, strategyFormRef,
    assessmentRef, assessmentConditions, showPlanDialog, planSubmitting, planDefaultContent, planStock,
    // 关联计划相关状态
    stockPlansMap, stockPlansLoading,
    showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
    // 关联事件（每股卡片 + 总览区）
    eventsByStockMap, eventsLoading, currentStockEvents, reviewRelatedEvents,
    loadEventsByStock, loadAllEvents,
    // 近3天公告/重要资讯（每股卡片展示，妙想搜索）
    newsByStockMap, newsLoading, currentStockRecentNews, loadRecentNewsByStock,
    // 策略配置
    strategyForm, strategyFields, strategyRules,
    // 条件交易（多选栏 + 页签展示：启动类型状态 / 类型分组）
    conditionActiveTypes, conditionTypeGroups, applyConditionTypeClearing,
    // 股票指标
    indicatorForm, indicatorFields, indicatorRules, indicatorFormRef,
    // Store
    holdingStore,
    // 计算属性
    reviewId, currentReviewDate, currentHolding, aiReviewResult,
    canPersonalReview, aiProgressText, aiFullyDone, needAiRetry, isAiRunning, aiProgressPercent,
    currentNote, isLast,
    currentPrediction, todayChangeText, officialQuote, EXPECT_OPTIONS,
    currentStockPlan, stockPlanDictKey,
    completedCount, uneditedHoldings, allDraft, progress,
    watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading,
    channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading,
    currentStockPlans, pendingReviewPlans, reviewedPlans, normalizePlanDate,
    pnlInfo, currentRiskStatus, currentDrawdownFormatted, dangerReasonText, matchedTrendRule,
    currentWarningPrice, currentWithdrawalPrice,
    currentWarningLine, currentWithdrawalLine, currentGridTier,
    // 盈利+网格交易冻结数量规则（子组件页内告警使用）
    gridFrozenRuleActive, gridFrozenQtyValid,
    // 冻结上涨规则（子组件页内告警使用）：持仓全部冻结且现价涨过网格基准价
    gridFrozenRisen, gridFrozenRisenRequired,
    // 股价跌破价格线规则（子组件页内告警使用）：现价跌破网格价格下限/止损价，旧价格线失效
    gridPriceBrokenInfo,
    // 下次买入价与止损价间距 <1% 硬门禁（子组件页内红色告警使用）
    gridNextBuyStopTooClose,
    currentHighestProfit, adjustSubmittingRef,
    currentGridTradingLabel,
    costPriceText, brokerCostText, holdingCostText, stockLockText, amountLockText,
    // 图表配置
    chartDisplayDays,
    // 市场状态域（AI 推断 → 切股对比弹窗 → 确认保存 + 网格档位状态联动）
    marketStatusDialogVisible, marketStatusDialogState, marketStatusTierTip,
    currentMarketStatus, currentBasisTier, currentAdjustedTier,
    handleMarketStatusSkip, handleMarketStatusConfirm,
    // 方法
    loadReview, retryAiAnalysis, loadStockPoolData, fetchPreviousRecord,
    handleSwitchPreviousRecord,
    saveCurrentStrategy, saveCurrentHoldingReview, saveCurrentAssessment,
    validateBeforeSave,
    savingHoldingAiRef, saveHoldingAiResult,
    parsePrediction, stripPredictionLine, parseStockPlan, stripStructuredLines,
    runWatchlistPurchaseAi,
    runChannelHoldingCheckAiMethod, refreshChannelHoldingCheck,
    // 渠道商确认前置步骤 + 检查项 AI 自动启动链
    channelConfirmMode, exitChannelConfirmMode, removeChannelStock,
    handlePrev, handleNext, handleAddPlan, handlePlanConfirm, handleMemoConfirm,
    handleReviewPlan, handleReviewPlanConfirm, fetchStockPlans,
    handleComplete, handleBack, handleViewHistory, handleTabClick,
    toggleSection,
    // 盈利模式止损价 ≥ 成本价门禁（dialog 状态 + 当前股判定 + 去上调滚动）
    showStopLossBelowCostRequired, stopLossBelowCostMeta, stopLossBelowCostRequired,
    openStopLossBelowCostRequired,
    showStopLossBelowCostBatch, stopLossBelowCostBatchNames,
    scrollToConditionTrading,
    // 需更新止损价推荐卡片：跳转到指定股票的条件交易（切换 + 展开 + 滚动）
    focusConditionTradingByCode,
    // 环节进度条（4 环节导航）：常量/当前环节/实际可达环节/历史最高环节/可点击上限/切换方法
    REVIEW_PHASES, realPhase, activePhase, maxReachedPhase, maxClickablePhase, setPhase,
    // 环节2（关注股票检查）人工确认：标记 + 确认放行方法
    watchlistCheckConfirmed, confirmWatchlistCheckStep,
    previewAdjustHighestProfit, handleAdjustHighestProfit, loadAdjustPreludeConfigs,
  }
}