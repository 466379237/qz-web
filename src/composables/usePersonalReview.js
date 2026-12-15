/**
 * usePersonalReview 个人复盘 - 环节2（个股复盘）专用 Composable
 * 拆分多路由改造：公共数据（复盘详情/持股列表/笔记/股池数据/AI 总览/检查项/环节导航）
 * 已上收到 stores/reviewFlow.ts；本 composable 只承载环节 2 页的个股逻辑：
 * 策略/指标表单、切股（store.currentStockCode 驱动 + URL stock 参数同步）、逐股保存与门禁校验、
 * 复盘提醒汇总弹窗（多模式/冻结上涨/跌破价格线/市场状态确认——仅本页挂载，环节1/3/4 页零个股数据不触发）。
 */
import { ref, reactive, computed, watch, onMounted, onUnmounted, nextTick, toRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHoldingStore } from '@/stores/holding'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  saveHoldingReview,
  batchCompleteHoldings,
  saveHoldingAiResult as apiSaveHoldingAiResult,
} from '@/api/review'
import { updateStockPool } from '@/api/stockPool'
import { getConceptBoardList } from '@/api/conceptBoard'
import { useStrategyConfig } from '@/composables/useStrategyConfig'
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
import { useReviewPreviousRecord } from './personalReview/useReviewPreviousRecord'
import { useReviewPlans } from './personalReview/useReviewPlans'
import { useReviewRisk, isProfitStopLossBelowCost } from './personalReview/useReviewRisk'
import { useMarketStatus } from './personalReview/useMarketStatus'
import { useReviewReminders } from './personalReview/useReviewReminders'
import { runReviewRules } from './personalReview/reviewRules'

export function usePersonalReview() {
  const route = useRoute()
  const router = useRouter()
  const holdingStore = useHoldingStore()
  const store = useReviewFlowStore()

  /* ========== store 转发的公共状态（toRef 双向绑定，数据由父壳 initForReview 加载） ========== */

  const review = toRef(store, 'review')
  const holdings = toRef(store, 'holdings')
  const currentIndex = toRef(store, 'currentIndex') // store computed，只读（切股经 selectStockByCode 写 currentStockCode）
  const currentHolding = toRef(store, 'currentHolding')
  const notesMap = toRef(store, 'notesMap')
  /** 预计明日涨跌预测值（按 holding.id 记录，保存时以文字形式追加进复盘笔记） */
  const predictionMap = toRef(store, 'predictionMap')
  /** 股票方案值（按 holding.id 记录，保存时以文字形式追加进复盘笔记） */
  const stockPlanMap = toRef(store, 'stockPlanMap')
  /** 每只股票的股池数据缓存，key 为 stockCode（含风险状态 + 策略回显字段） */
  const stockPoolDataMap = toRef(store, 'stockPoolDataMap')
  /** 股池数据加载状态（市场状态确认提醒的触发源之一） */
  const stockPoolLoading = toRef(store, 'stockPoolLoading')
  const reviewId = toRef(store, 'reviewId')
  const currentReviewDate = toRef(store, 'currentReviewDate')
  const canPersonalReview = toRef(store, 'canPersonalReview')
  const aiReviewResult = toRef(store, 'aiReviewResult')
  const allDraft = toRef(store, 'allDraft')
  // 检查项域（handleComplete 完成门禁使用；检查数据本页不加载，仅读取状态）
  const purchaseCheckLoaded = toRef(store, 'purchaseCheckLoaded')
  const purchaseCheckReady = toRef(store, 'purchaseCheckReady')
  const channelHoldingCheckLoaded = toRef(store, 'channelHoldingCheckLoaded')
  // 完成复盘前的「未完成项」检测：两类检查数据 + 环节3 人工确认标记
  const watchlistPurchaseCheck = toRef(store, 'watchlistPurchaseCheck')
  const channelHoldingCheck = toRef(store, 'channelHoldingCheck')
  const watchlistCheckConfirmed = toRef(store, 'watchlistCheckConfirmed')
  // 事件域（数据由 store 全量预载，此处仅转发当前股视图）
  const eventsLoading = toRef(store, 'eventsLoading')
  const currentStockEvents = toRef(store, 'currentStockEvents')
  const eventContext = toRef(store, 'eventContext')
  const eventView = toRef(store, 'eventView')
  const eventScreening = toRef(store, 'eventScreening')
  const eventScopeSaving = toRef(store, 'eventScopeSaving')
  const switchEventView = store.switchEventView
  const screenEventContext = store.screenEventContext
  const saveEventScope = store.saveEventScope
  const newsLoading = toRef(store, 'newsLoading')
  const currentStockRecentNews = toRef(store, 'currentStockRecentNews')

  /* ========== 环节2 页本地状态 ========== */

  const submitting = ref(false)

  /** 完成复盘流程防重入标记（非响应式）：
   *  「完成个人复盘」在弹确认框前有兜底保存/门禁/检查项加载等多段异步，
   *  这段时间 submitting 仍为 false（按钮不禁用），连点会并发跑完整流程，
   *  每个流程各弹一个「确认完成」，出现多个弹窗叠在一起（用户反馈）
   */
  let completingInFlight = false

  /** 各折叠卡片展开/收起状态
   *  默认展开「必须填写」的卡片（策略配置 / 条件交易 / 股票指标 / 复盘笔记）与 AI 复盘、指标图；
   *  股票评估、关联计划、关联事件默认收起：
   *  原先 10 张卡全展开，一屏塞不下，用户要滑 3-4 屏才能到「复盘笔记」——而那才是本环节的必做项。
   *  @type {Record<string, boolean>} 模板按锚点 key 动态索引，需声明字符串索引签名 */
  const sectionCollapseMap = reactive({
    aiReview: true,  // AI 复盘总览卡片（父壳渲染，保持展开）
    stockAiReview: true,  // 单股 AI 复盘：初始化默认展开
    kline: true,  // 指标图卡片：默认展开
    assessment: false,  // 股票评估：收起
    strategyConfig: true,  // 股票来源为必填项，保持展开
    conditionTrading: true,  // 止损价/网格为必填门禁项，保持展开
    indicator: true,  // DK状态/BOLL为必填项，保持展开
    reviewNotes: true,  // 复盘笔记为必填项，保持展开
    planReview: false,  // 关联计划：收起
    eventTracking: false,  // 关联事件：收起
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

  /* ========== 子域 composables ========== */

  /** 权威日K行情域（officialQuote / 今日涨跌文案）——环节2 页专用（个股数据，不跨环节） */
  const { officialQuote, loadOfficialQuote, todayChangeText } = useReviewQuote({ currentReviewDate })

  /** 事件加载函数（事件数据/缓存由 store 全量预载，此处仅取加载入口供切股联动） */
  const loadEventsByStock = store.loadEventsByStock
  const loadRecentNewsByStock = store.loadRecentNewsByStock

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

  /* ========== 复盘提醒收集器（多类自动提醒合并为一个汇总弹窗）========== */
  const {
    pendingReminders, remindersDialogVisible,
    collectReminder, registerReminderHandler,
    handleReminderAction, closeRemindersDialog,
    discardRemindersForOtherStocks,
  } = useReviewReminders()

  /** 已提醒过的股票（会话级去重，store 级 Set：环节页来回切换不重置、切回同一股票不重复弹框） */
  const remindedKeys = store.remindedKeys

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
    if (!holding?.stockCode) return
    // 已完成复盘的股票不再打扰
    if (holding.personalReviewStatus === 'COMPLETED') return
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
        collectReminder({
          kind: 'notice',
          level: 'warning',
          title: '盈利创新高',
          message: `「${holding.stockName}（${code}）」盈利创新高：当前盈亏 ${pnl} 元（${ratio}%），最高盈利 ${highest} 元。原警戒线按历史高点计算已过时，建议在「策略配置」中更新警戒线（当前 ${pool.warningLine}%）。`,
          payload: { stockCode: code },
          dedupeSet: remindedKeys,
          dedupeKey: key,
        })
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
        collectReminder({
          kind: 'notice',
          level: 'error',
          title: '亏损创新低',
          message: `「${holding.stockName}（${code}）」亏损创新低：当前盈亏 ${pnl} 元（${ratio}%），历史最大亏损 ${lowest} 元，已达最新低点，请注意风险。`,
          payload: { stockCode: code },
          dedupeSet: remindedKeys,
          dedupeKey: lowKey,
        })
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
      collectReminder({
        kind: 'notice',
        level: 'warning',
        title: '接近警戒线',
        message: `「${holding.stockName}（${code}）」接近警戒线：当前价 ${currentPrice.toFixed(digits)} 元，距警戒价 ${warningPrice.toFixed(digits)} 元仅 ${((currentPrice / warningPrice - 1) * 100).toFixed(2)}% 以内，请注意控制风险。`,
        payload: { stockCode: code },
        dedupeSet: remindedKeys,
        dedupeKey: warnKey,
      })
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

  /* ========== 市场状态域（AI 推断 → 切股对比收集到汇总弹窗 → 确认保存 + 网格档位状态联动）========== */
  /* 仅环节2 页挂载：环节1/3/4 页不加载个股数据、无本 watch，市场状态提醒源头不存在 */
  const {
    marketStatusTierTip,
    currentMarketStatus, currentBasisTier, currentAdjustedTier, currentStrategyMode,
    strategyModePreviews,
    // 首屏补评估入口：初始化定位到持仓首只时 watch 检测不到变化，需显式调一次
    evaluateMarketStatus,
  } = useMarketStatus({
    currentHolding, currentStockCode: store.currentStockCode,
    aiReviewResult, stockPoolDataMap, stockPoolLoading, strategyForm,
    reminders: { pendingReminders, remindersDialogVisible, collectReminder, registerReminderHandler },
    // store 级去重 Set：环节页来回切换（组件销毁重建）不重置，切回同一股票不重复弹
    sessionPromptedCodes: store.marketStatusPromptedCodes,
  })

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

  /* ========== 保存状态 / 必填进度（页面顶部状态条用） ========== */

  /** 每只股票最近一次保存成功的时间（HH:mm），未保存过则为空 */
  const lastSavedAtMap = reactive({})
  /** 当前股票最近保存时间；空串表示本次会话还没存过 */
  const lastSavedAt = computed(() => lastSavedAtMap[currentHolding.value?.id] || '')

  /** 笔记基线：切股/加载完成时的笔记内容，用于判断「有没有没保存的改动」 */
  const noteBaseline = reactive({})
  /** 当前股票笔记是否有未保存改动 */
  const noteDirty = computed(() => {
    const id = currentHolding.value?.id
    if (!id) return false
    if (!(id in noteBaseline)) return false
    return (currentNote.value || '') !== (noteBaseline[id] || '')
  })
  /** 记录笔记基线（加载完成 / 保存成功后调用） */
  function markNoteBaseline() {
    const id = currentHolding.value?.id
    if (!id) return
    noteBaseline[id] = currentNote.value || ''
  }

  /**
   * 本次复盘中所有「笔记有未保存改动」的股票（按持股顺序）
   * 为什么不复用 noteDirty：noteDirty 只看当前股票，改完 A 股切到 B 股再离开会静默丢失；
   * 这里遍历全部持股对比基线，离开拦截与顶部页签标记都以它为准。
   */
  const dirtyNoteHoldings = computed(() =>
    holdings.value
      .filter(h => h?.id != null && h.id in noteBaseline)
      .filter(h => (notesMap.value[h.id] || '') !== (noteBaseline[h.id] || ''))
      .map(h => ({ id: h.id, stockCode: h.stockCode, stockName: h.stockName })),
  )

  /**
   * 当前股票必填项完成情况（与提交门禁同一口径：股票来源 / DK·BOLL / 复盘笔记）
   * 顶部状态条据此显示「本只必填 2/3」，点某一项可直接跳到对应卡片。
   */
  const currentFillState = computed(() => {
    const note = (currentNote.value || '').trim()
    const items = [
      { key: 'strategyConfig', label: '股票来源', done: !!String(strategyForm.stockSource || '').trim() },
      { key: 'indicator', label: 'DK/BOLL', done: !!String(indicatorForm.dkStatus || '').trim() && !!String(indicatorForm.bollStatus || '').trim() },
      { key: 'reviewNotes', label: '复盘轨迹', done: !!note && !isTemplateOnlyNote(note) },
    ]
    return { items, done: items.filter(i => i.done).length, total: items.length }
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

  /* ========== 检查项域：环节导航/检查数据/渠道商确认已上收 reviewFlow store ==========
     本页仅在 handleComplete 完成门禁时读取检查状态（purchaseCheckReady 等，见 store 转发）；
     检查数据的加载、AI 运行与轮询由 store 持有（环节3/4 页与父壳消费） */

  const progress = computed(() => {
    if (holdings.value.length === 0) return 0
    return Math.round((completedCount.value / holdings.value.length) * 100)
  })

  /* ========== 切股（store.currentStockCode 驱动 + URL stock 参数同步） ========== */

  /**
   * 切换当前股票：写入 store.currentStockCode（currentIndex/currentHolding 派生更新）
   * 并同步 URL stock 参数（URL 为个股定位的唯一事实源，刷新/分享链接可直达该股）
   */
  async function selectStockByCode(code) {
    if (!code || code === store.currentStockCode) return
    store.currentStockCode = code
    if (route.query.stock !== code) {
      router.replace({ query: { ...route.query, stock: code } })
    }
  }

  /** 环节2 页数据准备标记：mount 初始化定位期间挂起 watch(currentIndex)，避免与手动预载重复请求 */
  let preparingStockData = false

  /**
   * 环节2 页挂载后的个股数据准备（父壳已加载公共数据）：
   * 1. URL stock 参数优先定位当前股票（缺省时定位第一只「未复盘」，与原 uneditedIdx 逻辑一致）
   * 2. 同步策略/指标表单 + 手动预载当前股个股数据（快照/权威日K/计划/事件/资讯 + 上一条记录）
   * 3. autoComplete=1 自动完成链（渠道商持仓检查独立页点「完成个人复盘」跳回时触发完整完成流程）
   */
  async function prepareIndividualData() {
    if (!holdings.value.length) return
    preparingStockData = true
    // --- 1. 定位当前股票：URL stock 参数优先，缺省定位首个未复盘 ---
    const qStock = typeof route.query.stock === 'string' ? route.query.stock : ''
    let targetCode = qStock
    if (!targetCode) {
      const uneditedIdx = holdings.value.findIndex(
        h => h.personalReviewStatus === null || h.personalReviewStatus === undefined,
      )
      targetCode = holdings.value[uneditedIdx > 0 ? uneditedIdx : 0]?.stockCode || ''
    }
    store.currentStockCode = targetCode
    if (route.query.stock !== targetCode) {
      router.replace({ query: { ...route.query, stock: targetCode } })
    }
    // 等待被 preparingStockData 挂起的 watch(currentIndex) 回调排空，防止与下方手动预载重复请求
    await nextTick()
    const code = currentHolding.value?.stockCode
    // 兜底清场：初始化定位可能直接换股（watch(currentIndex) 在 preparingStockData 期间挂起），
    // 残留的上一只股票提醒不能带进当前股
    discardRemindersForOtherStocks(code)
    // --- 2. 表单同步：策略表单从股池 map（含渠道商自动填充），指标表单从本次复盘行 ---
    if (code && stockPoolDataMap.value[code]) {
      await store.autoFillChannelSource(code)
      syncFromData(stockPoolDataMap.value[code])
    } else {
      resetForm()
    }
    syncIndicatorFromData(currentHolding.value)
    fetchPreviousRecord()
    // 记录笔记基线：此时表单/笔记已同步完成，后续差异即「用户未保存的改动」
    markNoteBaseline()
    // --- 3. 手动预载当前股个股数据（store.currentStockCode 初始化前后 index 不变时 watch 不触发） ---
    if (code) {
      holdingStore.fetchSnapshotHistory(code)
      loadOfficialQuote(code)
      fetchStockPlans(code)
      // 关联事件（已全量预载，缓存命中不重复请求）
      loadEventsByStock(code)
      // 近3天公告/重要资讯（妙想搜索）
      loadRecentNewsByStock(code)
    }
    preparingStockData = false
    // 首屏补评估：初始化定位的股票若恰为持仓列表首只，store.currentIndex「找不到兜底 0」
    // 会让 currentHolding 在赋值前后指向同一对象，挂在它上的提醒 watch 全部不触发（首屏漏弹）。
    // 此处显式评估一次，保证首次进入页面也能收到市场状态/多模式提醒；
    // 两类提醒各有会话级去重（marketStatusPromptedCodes / remindedKeys），不会与后续 watch 重复弹。
    evaluateMarketStatus()
    checkMultiModeReminder(currentHolding.value)
    // --- 4. autoComplete 自动完成链：需等 handleComplete 结束后再清理参数，防止误跳转 ---
    if (route.query.autoComplete === '1') {
      handleComplete().finally(() => {
        if (route.path.startsWith('/reviews/personal')) {
          router.replace({ query: { ...route.query, autoComplete: undefined } })
        }
      })
    }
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

  /**
   * 切换股票时加载快照历史 + 权威日K + 同步表单数据 + 查询历史复盘记录 + 查询关联计划
   * preparingStockData 期间（页面 mount 初始化定位）挂起，由 prepareIndividualData 手动预载，
   * 避免 store.currentStockCode 初始化触发 watch 与手动预载重复请求
   */
  watch(currentIndex, async () => {
    if (preparingStockData) return
    const code = currentHolding.value?.stockCode
    // 切股清场：移除上一只股票尚未处理的提醒（回滚其去重键），
    // 避免提醒迟到弹在新股票上，同时保证切回原股票时还能再次提示
    discardRemindersForOtherStocks(code)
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
      await store.autoFillChannelSource(code)
      syncFromData(stockPoolDataMap.value[code])
    } else {
      resetForm()
    }
    // 股票指标：从本次复盘的 review_holdings 同步（新复盘为空，续填恢复已保存值）
    syncIndicatorFromData(currentHolding.value)
    fetchPreviousRecord()
    // 切股后重置笔记基线（上一只的未保存改动不应算到这一只头上）
    markNoteBaseline()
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
      // 这是系统自动注入的「今日涨跌」，不是用户改动：
      // 同步刷新笔记基线，否则会被「未保存改动」误判，离开页面时白弹一次确认框
      markNoteBaseline()
    }
    // 冻结股票已上涨：收盘价加载完成后，若持仓已全部冻结且现价涨过网格基准价，
    // 一次性提醒更新基准价（用 Set 记录已提示过的股票，切换后再回来不重复弹窗）
    const code = currentHolding.value?.stockCode
    const holdingStatus = currentHolding.value?.personalReviewStatus
    if (code && holdingStatus !== 'COMPLETED' && gridFrozenRisen.value && !frozenRisenPromptedCodes.has(code)) {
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
     已抽离至 personalReview/useReviewPreviousRecord.js、useReviewPlans.js；
     股池数据加载（loadStockPoolData）与渠道商对比自动填充已上收 reviewFlow store */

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
      store.mergeHoldingsAiFields(res.data.holdings)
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

  /* retryAiAnalysis / AI 进度轮询 / 公共数据加载（loadReview 拆分的公共部分）
     已上收 reviewFlow store（父壳 watch route.query.uuid 触发 initForReview）；
     本页个股数据准备见上方 prepareIndividualData */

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
   *  @param {{ staged?: boolean }} [options] staged=true 为「暂存」：只落库不标 DRAFT（进度状态保持未复盘）
   */
  async function saveCurrentHoldingReview(options = {}) {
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
    // 口径说明：评分只取「用户本次填写的指标」（indicatorForm），与页面 StockScorePanel 完全一致；
    // 下方固化到 review_holdings 的指标则是「表单优先、股池兜底」——
    // 原实现评分取表单、固化取股池，而完成复盘时本函数早于 saveCurrentStrategy，
    // 股池里可能还是上一轮旧值，于是同一次保存会写下「8.2 分 + 旧指标」这种自相矛盾的数据。
    const code = holding.stockCode
    const poolData = stockPoolDataMap.value[code] || {}
    const effectiveIndicators = {
      dkStatus: indicatorForm.dkStatus || poolData.dkStatus || undefined,
      bollStatus: indicatorForm.bollStatus || poolData.bollStatus || undefined,
      skdjStatus: indicatorForm.skdjStatus || poolData.skdjStatus || undefined,
      macdStatus: indicatorForm.macdStatus || poolData.macdStatus || undefined,
      volumeStatus: indicatorForm.volumeStatus || poolData.volumeStatus || undefined,
    }

    const scoreLine = formatScoreLine(indicatorForm, assessmentConditions.value)
    if (scoreLine && !note.includes(SCORE_TAG)) {
      note = note ? `${note}\n${scoreLine}` : scoreLine
    }

    // 从 stockPoolDataMap 读取当前股票的实时风控指标，固化到 review_holdings
    const metrics = {
      gridTier: poolData.gridTier || undefined,
      warningPrice: poolData.warningPrice != null ? Number(poolData.warningPrice) : undefined,
      withdrawalPrice: poolData.withdrawalPrice != null ? Number(poolData.withdrawalPrice) : undefined,
      // 股票指标固化：表单优先（本次用户填的），缺失才回落到股池旧值——
      // 保证「评分用的指标」与「存下来的指标」不会再出现两套值
      dkStatus: effectiveIndicators.dkStatus,
      bollStatus: effectiveIndicators.bollStatus,
      skdjStatus: effectiveIndicators.skdjStatus,
      macdStatus: effectiveIndicators.macdStatus,
      // 股票来源 + 渠道商 3 字段固化到 review_holdings（保存后下次打开不再依赖 stock_pool / autoFill 兜底）
      // 优先 strategyForm（当前用户在表单里选择/编辑过的），其次 poolData（autoFill 或股池原始值）
      stockSource: strategyForm.stockSource || poolData.stockSource || undefined,
      channelBuyRange: strategyForm.channelBuyRange || poolData.channelBuyRange || undefined,
      channelStopLossRange: strategyForm.channelStopLossRange || poolData.channelStopLossRange || undefined,
      channelPosition: strategyForm.channelPosition || poolData.channelPosition || undefined,
    }

    await saveHoldingReview(holding.id, { personalNote: note, ...metrics, staged: !!options.staged })

    // 记录本次保存时间 + 刷新笔记基线（顶部状态条显示「已保存 09:42」，离开拦截据此判断有无改动）
    const now = new Date()
    lastSavedAtMap[holding.id] = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    noteBaseline[holding.id] = currentNote.value || ''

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

  /** 暂存按钮 loading（防重复提交） */
  const staging = ref(false)

  /**
   * 暂存当前股票：跳过「下一只」全部门禁校验与确认弹窗，直接落库当前输入
   * （评估条件 + 策略/指标/网格到 stock_pool + 笔记/风控固化到 review_holdings），
   * 不切换股票、不改变复盘进度状态（staged=true 时后端不标 DRAFT），下次打开自动回显
   */
  async function handleStage() {
    const holding = currentHolding.value
    if (!holding?.id || staging.value) return
    staging.value = true
    try {
      // 评估条件单独处理，确保错误不被静默吞掉（与「下一只」保存链路口径一致）
      let assessmentSaved = false
      try {
        await saveCurrentAssessment()
        assessmentSaved = true
      } catch (e) {
        console.error('暂存评估条件失败:', e)
      }

      const saveResults = await Promise.allSettled([
        saveCurrentStrategy(),
        saveCurrentHoldingReview({ staged: true }),
      ])
      const failedSaves = saveResults.filter((r) => r.status === 'rejected')
      if (failedSaves.length > 0) {
        console.error('暂存笔记/策略失败:', failedSaves.map((r) => r.reason))
        ElMessage.error(`暂存失败（${failedSaves.length} 项），请重试`)
        return
      }
      if (!assessmentSaved) {
        ElMessage.warning('部分数据暂存失败，请检查评估条件')
        return
      }
      ElMessage.success('已暂存，下次打开自动回显')
    } finally {
      staging.value = false
    }
  }

  /* ==========================================================================
   * 提交门禁（规则表聚合 · 一次列全）
   * 原实现把 10 余条规则写成串行 if，一轮只报一条，用户要反复点击 10 次；
   * 且同一规则在「下一只 / 完成个人复盘」两处各写一遍，口径已漂移。
   * 现在：规则集中在 personalReview/reviewRules.js，本文件只负责组装上下文、
   * 一次跑完、把问题交给 ReviewIssueDialog 统一展示。
   * ========================================================================== */

  /** 门禁问题清单（ReviewIssueDialog 渲染源） */
  const reviewIssueDialogVisible = ref(false)
  const reviewIssueAction = ref('提交')
  const reviewIssues = ref([])

  /**
   * 组装规则上下文
   * 关键约定：当前股优先取「表单实时值」（用户刚改但还没走「下一只」写库），
   * 其余股取股池已落库值。这条约定原先是每个 if 各自判断一次，漏一处就会绕开门禁，
   * 现在统一收在这里，规则表不用再关心取值来源。
   * @param {'current'|'all'} scope
   */
  function buildRuleContext(scope = 'current') {
    const currentCode = currentHolding.value?.stockCode || ''

    /** 取某只股票某字段的有效值（当前股取表单，其余取股池） */
    const valueOf = (code, field) => {
      if (code === currentCode) {
        if (field in strategyForm) {
          const v = strategyForm[field]
          return v === '' || v == null ? (field in indicatorForm ? indicatorForm[field] : v) : v
        }
        return indicatorForm[field]
      }
      return (stockPoolDataMap.value[code] || {})[field]
    }

    /** 是否已启动网格交易（当前股看表单勾选，其余按自身字段推断） */
    const isGridActive = (code) => {
      if (code === currentCode) return conditionActiveTypes.value.includes('gridTrading')
      const map = stockPoolDataMap.value[code]
      return map ? inferActiveTypesFromData(map).includes('gridTrading') : false
    }

    /** 是否盈利模式（优先 isProfit 字段，缺失时按盈亏率回退） */
    const isProfit = (code) => {
      const map = stockPoolDataMap.value[code] || {}
      if (map.isProfit != null) return map.isProfit === true
      const h = holdings.value.find((x) => x.stockCode === code)
      return Number(h?.pnlRatio) >= 0
    }

    /** 成本价：当前股优先资金持有成本，其余用复盘行成本 */
    const costOf = (h) => {
      if (h.stockCode === currentCode) {
        return Number(costBreakdown.value?.costPrice) || Number(h.costPrice) || 0
      }
      return Number(h.costPrice) || 0
    }

    return {
      scope,
      holdings: holdings.value,
      currentCode,
      minGapPct: GRID_NEXT_BUY_STOP_MIN_GAP_PCT,
      valueOf,
      isGridActive,
      isProfit,
      costOf,
      calcGridGap: calcGridNextBuyGap,
      fmtPrice: formatPrice,
      noteOf: (h) => notesMap.value[h.id] || '',
      isTemplateOnlyNote,
    }
  }

  /**
   * 静默触发两个 BaseForm 校验：只为让缺填字段在页面上画红框，
   * 具体缺什么由规则表统一汇总到弹窗（不再逐个 ElMessage.error）。
   */
  async function paintFormErrors() {
    const tasks = []
    if (typeof strategyFormRef?.value?.validate === 'function') {
      tasks.push(Promise.resolve(strategyFormRef.value.validate()).catch(() => {}))
    }
    if (typeof indicatorFormRef?.value?.validate === 'function') {
      tasks.push(Promise.resolve(indicatorFormRef.value.validate()).catch(() => {}))
    }
    await Promise.all(tasks)
  }

  /**
   * 保存/提交前的统一门禁
   * @param {string} actionText 被拦截的动作文案（用于弹窗标题说明）
   * @param {'current'|'all'} scope current=只校验当前股；all=校验全部持股（完成复盘时用）
   * @returns {Promise<boolean>} 是否全部通过
   */
  async function validateBeforeSave(actionText = '保存', scope = 'current') {
    await paintFormErrors()
    const issues = runReviewRules(buildRuleContext(scope))
    reviewIssues.value = issues
    if (!issues.length) {
      reviewIssueDialogVisible.value = false
      return true
    }
    reviewIssueAction.value = actionText
    reviewIssueDialogVisible.value = true
    return false
  }

  /**
   * 问题清单「去修」：切到对应股票 → 展开折叠卡 → 滚到锚点
   * @param {{stockCode?: string, anchor?: string, key?: string, reason?: string}} issue
   */
  async function focusReviewIssue(issue) {
    reviewIssueDialogVisible.value = false
    if (!issue?.anchor) return
    if (issue.stockCode && issue.stockCode !== currentHolding.value?.stockCode) {
      await selectStockByCode(issue.stockCode)
      await nextTick()
    }
    if (sectionCollapseMap[issue.anchor] === false) sectionCollapseMap[issue.anchor] = true
    // 条件交易在「条件单」卡片里面：外层收起时锚点不可见，先通知它展开
    if (issue.anchor === 'conditionTrading') {
      try { window.dispatchEvent(new CustomEvent('qz:expand-buy-plan')) } catch { /* ignore */ }
    }
    await nextTick()
    // 与 FloatingToc scrollDelay 一致：等折叠展开动画结束再滚动
    setTimeout(() => {
      document.querySelector(`[data-toc-key="${issue.anchor}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 320)
  }

  /** 上一只：切股经 store.currentStockCode（URL stock 参数同步） */
  const handlePrev = () => {
    const prev = holdings.value[currentIndex.value - 1]
    if (prev?.stockCode) {
      selectStockByCode(prev.stockCode)
      nextTick(() => {
        document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
      })
    }
  }

  /** 定位到当前股票的复盘笔记：展开笔记折叠卡 → 滚动到锚点（笔记卡片在本环节页内） */
  async function jumpToCurrentStockNote() {
    sectionCollapseMap.reviewNotes = true
    await nextTick()
    // 与 FloatingToc scrollDelay=300 一致，等待折叠卡展开动画完成后再滚动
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

  // 已提示过「冻结上涨需更新基准价」的股票代码集合（store 级 Set，环节页切换不重置）
  const frozenRisenPromptedCodes = store.frozenRisenPromptedCodes

  // 切换股票时发现「冻结上涨」，收集到汇总弹窗引导更新网格基准价：
  // 确认 → 基准价更新为现价，并清空旧冻结点（旧冻结点基于旧基准价，价格上移后失效）
  const promptUpdateGridFrozenBase = () => {
    const holding = currentHolding.value
    const code = holding?.stockCode || ''
    const close = Number(officialQuote.value?.close)
    const base = Number(strategyForm.gridBasePrice) || 0
    // 注册动作处理器：确认时更新基准价并清空旧冻结点；跳过不动。
    // 弹窗可能因页面操作滞后于切股，必须校验当前展示股票，避免把 A 股的现价写进 B 股表单
    registerReminderHandler('frozenRisen', async (reminder, action) => {
      if (action !== 'confirm') return
      if (currentHolding.value?.stockCode !== reminder.payload?.stockCode) return
      const price = Number(reminder.payload?.close)
      strategyForm.gridBasePrice = Number(price.toFixed(3))
      strategyForm.gridFreezePoints = []
    })
    collectReminder({
      kind: 'frozenRisen',
      level: 'warning',
      title: '冻结股票已上涨',
      message: `股票「${holding?.stockName}（${code}）」已全部冻结，且价格已上涨至 ${close}（基准价 ${base}），建议更新网格基准价以跟进获利。\n是否将基准价更新为现价 ${close}，并清除旧冻结点？`,
      payload: { stockCode: code, close, base },
      dedupeSet: frozenRisenPromptedCodes,
      dedupeKey: code,
    })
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

  // 已提示过「股价跌破需置空」的股票代码集合（store 级 Set，环节页切换不重置）
  const priceBrokenPromptedCodes = store.priceBrokenPromptedCodes

  // 切换股票时发现现价已跌破网格价格下限/止损价，收集到汇总弹窗：
  // 确认 → 置空失效的「网格基准价」/「止损价」（旧价格线已被跌破，继续沿用无意义）；
  // 置空后由「止损价必填」「网格基准价必填」提交门禁强制重新设定新价格，形成闭环
  const promptResetBrokenPrices = () => {
    const holding = currentHolding.value
    const info = gridPriceBrokenInfo.value
    if (!holding || !info) return
    const code = holding.stockCode
    const brokenText = [
      info.belowLimit ? `网格价格下限 ${formatPrice(info.limit, code)}` : null,
      info.belowStop ? `止损价 ${formatPrice(info.stop, code)}` : null,
    ].filter(Boolean).join('、')
    const clearText = [
      info.belowLimit ? '「网格基准价」' : null,
      info.belowStop ? '「止损价」' : null,
    ].filter(Boolean).join('与')
    // 注册动作处理器：确认时仅置空被跌破侧对应的字段（跌破下限清基准价、跌破止损清止损价）。
    // 弹窗可能因页面操作滞后于切股，必须校验当前展示股票，避免把 A 股的价格线置空到 B 股表单
    registerReminderHandler('priceBroken', async (reminder, action) => {
      if (action !== 'confirm') return
      if (currentHolding.value?.stockCode !== reminder.payload?.stockCode) return
      const detail = reminder.payload
      if (detail.belowLimit) strategyForm.gridBasePrice = undefined
      if (detail.belowStop) strategyForm.stopLossPrice = undefined
      ElMessage.success('已置空失效价格，请在「条件交易」中重新设定')
    })
    collectReminder({
      kind: 'priceBroken',
      level: 'warning',
      title: '股价已跌破价格线',
      message: `股票「${holding.stockName}（${code}）」现价 ${formatPrice(info.close, code)} 已跌破${brokenText}，旧价格线已失效。\n是否置空${clearText}？置空后请在「条件交易」中重新设定。`,
      payload: { ...info, stockCode: code },
      dedupeSet: priceBrokenPromptedCodes,
      dedupeKey: code,
    })
  }

  // 跌破检测触发：切股时行情（officialQuote）与表单回填（syncFromData）是两条异步链、先后不定，
  // 合并监听两边关键字段，任一就绪即判定（两边都就绪前 info 为 null 不触发）；每股每次会话仅提示一次
  watch(
    () => [officialQuote.value, strategyForm.gridPriceLowerLimit, strategyForm.stopLossPrice],
    () => {
      const code = currentHolding.value?.stockCode
      if (!code || priceBrokenPromptedCodes.has(code)) return
      // 已完成复盘的股票不再打扰
      if (currentHolding.value?.personalReviewStatus === 'COMPLETED') return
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

    // 提交门禁：一次跑完全部规则（止损价 / 网格基准价 / 盈利止损低于成本 / 价格下限 /
    // 买卖间距 / 冻结数量 / 股票来源 / 股票指标 / 复盘笔记），有问题时弹「还差什么」清单，
    // 每条可一键定位；不再一轮只报一条（规则见 personalReview/reviewRules.js）
    const isValid = await validateBeforeSave('进入下一只', 'current')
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

        // 记录原股票代码，用户取消时回退到原股票
        const originalCode = currentHolding.value?.stockCode

        // 先切换到下一只股票，让用户看到页面
        await selectStockByCode(nextCode)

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
          await selectStockByCode(originalCode)
          await nextTick()
          document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
          return
        }
      }

      // 无锁定配置 → 正常切换（store.currentStockCode 驱动，URL stock 参数同步）
      await selectStockByCode(nextCode)
      // 切换后自动滚动到 main 顶部
      nextTick(() => {
        document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
      })
    }
  }

  /* 添加计划弹窗（handleAddPlan/handlePlanConfirm）已抽离至 personalReview/useReviewPlans.js */

  /* 兜底保存「已填写但尚未落库」的持股笔记（persistPendingNotes）
     已上收 reviewFlow store（环节2 的 handleComplete 与 autoComplete 链共用） */

  /**
   * 完成个人复盘（入口，全程单飞 + 全程 loading）
   * 弹确认框前有兜底保存/门禁/检查项加载等多段异步，原先这段窗口按钮未禁用，
   * 连点会并发跑多份流程、各弹一个「确认完成」，出现弹窗叠加（用户反馈）
   */
  const handleComplete = async () => {
    // 并发触发只保留第一个流程（autoComplete 自动链与手动点击共用此闸）
    if (completingInFlight) return
    if (holdings.value.length === 0) {
      ElMessage.warning('没有需要复盘的股票')
      return
    }
    completingInFlight = true
    // 全程置 loading：门禁/保存期间按钮即进入禁用态，不必依赖用户自觉不点
    submitting.value = true
    try {
      await doCompleteReview()
    } finally {
      completingInFlight = false
      submitting.value = false
    }
  }

  /** 「完成个人复盘」实际流程（门禁 → 保存当前股 → 检查项门禁 → 确认弹窗 → 批量完成） */
  const doCompleteReview = async () => {
    // 兜底保存已填写但未落库的持股笔记（页签切换漏存场景），保存后 unedited 检查只拦截真正未写的股票
    await store.persistPendingNotes()

    // 检查是否有仍未编辑的持股（personalReviewStatus 为 NULL）
    const unedited = holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
    if (unedited.length > 0) {
      const names = unedited.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.warning(`还有 ${unedited.length} 只股票未完成个人复盘，请先逐只完成后提交：${names}`)
      return
    }

    // 提交门禁：一次跑完全部规则，问题按股票分组列全（可逐条定位）
    const gateOk = await validateBeforeSave('完成个人复盘', 'all')
    if (!gateOk) return

    // 先保存当前股票（评估条件 + 笔记 + 策略）：确保即使后续被关注股门禁拦截，
    // 当前股票笔记也已落库，不再因「完成」被拦截而丢失（历史 bug：门禁先于保存导致最后一只笔记丢失）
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
    }

    // 关注股购入检查：仅确保候选已加载且已确认（AI 自动确认 / 无候选），未确认时拦截
    // （检查数据由 store 持有，环节3/4 页与自动链共用同一份）
    if (!purchaseCheckLoaded.value) {
      await store.loadWatchlistPurchaseCheck()
    }
    if (!purchaseCheckReady.value) {
      ElMessage.warning('当前股票复盘内容已自动保存。请先在环节3完成关注股票购入检查（AI 分析）后再提交')
      return
    }

    // 渠道商持仓检查：仅确保候选已加载（仅展示 AI 分析，不再作为完成复盘的门禁）
    if (!channelHoldingCheckLoaded.value) {
      await store.loadChannelHoldingCheck()
    }

    // 收集未完成项：仅在存在未完成项时才弹「确认完成」并列出；全部完成则直接批量完成
    const unfinishedItems = []
    // 关注股检查：AI 已就绪但用户尚未在环节3 点击「确认」（确认仅写前端标记，后端 status 仍为 AI_DONE）
    const watchlistCheck = watchlistPurchaseCheck.value
    if (watchlistCheck?.items?.length && !watchlistCheckConfirmed.value) {
      unfinishedItems.push('关注股票检查：AI 分析已就绪，尚未确认')
    }
    // 渠道商检查：未开始或 AI 仍在运行（渠道商检查不设完成门禁，仅在此提示）
    const channelCheck = channelHoldingCheck.value
    if (channelCheck?.items?.length && (channelCheck.status === 'PENDING' || channelCheck.status === 'AI_RUNNING')) {
      unfinishedItems.push('渠道商股票检查：AI 分析未完成')
    }

    if (unfinishedItems.length > 0) {
      // 未完成项文案为固定中文常量（非用户输入），使用 HTML 拼接仅为分行展示
      const listHtml = unfinishedItems.map((it) => `<div>· ${it}</div>`).join('')
      try {
        await ElMessageBox.confirm(
          `以下内容尚未完成：<div style="margin-top:8px;">${listHtml}</div>提交后将批量标记为"已完成"，不可再编辑。`,
          '确认完成',
          {
            confirmButtonText: '确认完成',
            cancelButtonText: '返回检查',
            type: 'warning',
            dangerouslyUseHTMLString: true,
          }
        )
      } catch {
        return
      }
    }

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
            // 已处理的 AI 市场状态建议（确认/跳过均记录）：即时保存失败时随完成复盘兜底重试
            marketStatusAck: data.marketStatusAck || undefined,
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
        // 同步本地状态：第5环节「主动ETF」以 COMPLETED 作为进入条件
        if (review.value) review.value.status = 'COMPLETED'
        // 第5环节：主动ETF（后端已在完成时触发采集，页面负责轮询与展示）
        router.push({ path: '/reviews/personal/active-etf', query: { uuid: review.value?.uuid } })
      } else {
        ElMessage.error(res.message || '保存失败，请重试')
      }
    } catch (error) {
      console.error('保存失败:', error)
      ElMessage.error(error?.message || '保存失败，请重试')
    }
  }

  const handleBack = () => {
    router.back()
  }

  /** 点击卡片栏切换股票（store.currentStockCode 驱动，URL stock 参数同步） */
  function handleTabClick(index) {
    if (index === currentIndex.value) return
    const target = holdings.value[index]
    if (!target?.stockCode) return
    selectStockByCode(target.stockCode)
    // 切换后自动滚动到 main 顶部
    nextTick(() => {
      document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
    })
  }

  /**
   * 跳转到指定股票的条件交易（「需更新止损价」推荐卡片/提交门禁「去上调」用）：
   * 切换股票 + 展开条件交易卡片 + 滚动到条件交易锚点
   * （调用方均在环节2 页内，无需跨环节跳转）
   */
  function focusConditionTradingByCode(stockCode) {
    const target = holdings.value.find(h => h.stockCode === stockCode)
    if (!target) return
    selectStockByCode(target.stockCode)
    sectionCollapseMap.conditionTrading = true  // 展开条件交易区块
    // 条件交易已并入「条件单」卡片：通知外层卡片展开，否则滚过去是收起的
    try { window.dispatchEvent(new CustomEvent('qz:expand-buy-plan')) } catch { /* ignore */ }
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

  // 公共数据就绪后执行个股数据准备（公共数据由父壳经 store.initForReview 加载；
  // 环节2 页每次挂载（首次进入/切环节回来/刷新）都会重新定位并预载当前股）
  watch(
    () => store.loading,
    (isLoading) => {
      if (isLoading) return
      prepareIndividualData()
    },
    { immediate: true },
  )

  // 全部个股复盘完成（最后一个未复盘股票经「下一只」保存并标记完成）：
  // 自动进入环节3（关注股票检查）——恢复拆分多路由前 watch(realPhase) 数据驱动的自动推进行为；
  // 同时避免停留在环节2 时「下一只」按钮原位切换为「完成个人复盘」造成误点直接完成整个复盘。
  // !store.loading 护栏：公共数据加载中 holdings 由空→满会让 allDraft 发生一次「空翻转」
  // （直接打开全已复盘复盘的环节2 URL 场景），此时不跳转、尊重 URL 定位（初始化不抢占用户选择）
  watch(allDraft, (ready, prev) => {
    if (ready && prev === false && !store.loading) {
      store.setPhase(2)
      ElMessage.success('个股复盘全部完成，已进入「关注股票检查」')
    }
  })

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
    // 状态（公共数据由 reviewFlow store 提供，此处 toRef 双向绑定转发）
    submitting, review, holdings, currentIndex, notesMap, predictionMap, stockPlanMap,
    previousRecord, previousRecordLoading, previousRecordList, currentPreviousIndex,
    stockPoolDataMap, stockPoolLoading,
    sectionCollapseMap, strategyFormRef,
    assessmentRef, assessmentConditions, showPlanDialog, planSubmitting, planDefaultContent, planStock,
    // 关联计划相关状态
    stockPlansMap, stockPlansLoading,
    showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
    // 关联事件（统一上下文视图 + 每股卡片数据）
    eventsLoading, currentStockEvents,
    eventContext, eventView, eventScreening, eventScopeSaving,
    switchEventView, screenEventContext, saveEventScope,
    // 近3天公告/重要资讯（每股卡片展示，妙想搜索）
    newsLoading, currentStockRecentNews,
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
    canPersonalReview,
    currentNote, isLast,
    currentPrediction, todayChangeText, officialQuote, EXPECT_OPTIONS,
    currentStockPlan, stockPlanDictKey,
    completedCount, uneditedHoldings, allDraft, progress,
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
    costBreakdown,
    // 图表配置
    chartDisplayDays,
    // 市场状态域（AI 推断 → 切股对比收集到汇总弹窗 → 确认保存 + 网格档位状态联动）
    marketStatusTierTip,
    currentMarketStatus, currentBasisTier, currentAdjustedTier, currentStrategyMode,
    strategyModePreviews,
    // 复盘提醒汇总弹窗（多类自动提醒合并展示 + 各区块动作处理）——仅环节2 页挂载
    pendingReminders, remindersDialogVisible, handleReminderAction, closeRemindersDialog,
    // 方法
    fetchPreviousRecord,
    handleSwitchPreviousRecord,
    saveCurrentStrategy, saveCurrentHoldingReview, saveCurrentAssessment,
    // 暂存（跳过门禁直接落库、不切股、不改进度状态，下次打开回显）
    staging, handleStage,
    validateBeforeSave,
    // 提交门禁问题清单（一次列全 + 逐条定位）
    reviewIssueDialogVisible, reviewIssueAction, reviewIssues, focusReviewIssue,
    // 保存状态条（已保存时间 / 本只必填进度）与未保存改动标记
    lastSavedAt, currentFillState, noteDirty, dirtyNoteHoldings, markNoteBaseline,
    savingHoldingAiRef, saveHoldingAiResult,
    parsePrediction, stripPredictionLine, parseStockPlan, stripStructuredLines,
    // 切股（store.currentStockCode 驱动 + URL stock 参数同步）
    selectStockByCode,
    handlePrev, handleNext, handleAddPlan, handlePlanConfirm, handleMemoConfirm,
    handleReviewPlan, handleReviewPlanConfirm, fetchStockPlans,
    handleComplete, handleBack, handleTabClick,
    toggleSection,
    // 盈利模式止损价 ≥ 成本价门禁（dialog 状态 + 当前股判定 + 去上调滚动）
    showStopLossBelowCostRequired, stopLossBelowCostMeta, stopLossBelowCostRequired,
    openStopLossBelowCostRequired,
    showStopLossBelowCostBatch, stopLossBelowCostBatchNames,
    scrollToConditionTrading,
    // 需更新止损价推荐卡片：跳转到指定股票的条件交易（切换 + 展开 + 滚动）
    focusConditionTradingByCode,
    previewAdjustHighestProfit, handleAdjustHighestProfit, loadAdjustPreludeConfigs,
  }
}