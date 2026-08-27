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
  getPreviousHoldingReviewList,
  completeReview,
  getWatchlistPurchaseCheck,
  runWatchlistPurchaseCheckAi,
  saveWatchlistPurchaseCheck,
  getChannelHoldingCheck,
  runChannelHoldingCheckAi,
  saveChannelHoldingCheck,
} from '@/api/review'
import { getStockKline } from '@/api/stockKline'
import { getStockPoolByCode, updateStockPool, adjustHighestProfit as adjustHighestProfitApi } from '@/api/stockPool'
import { getEventsByStock } from '@/api/investmentEvent'
import { getStockRecentNews } from '@/api/stockNews'
import { createWeeklyPlan, createBatchPlans, getWeeklyPlans, reviewWeeklyPlan } from '@/api/weeklyPlan'
import { getChannelList, getChannelStocks, addChannelStock } from '@/api/channel'
import { useStrategyConfig } from '@/composables/useStrategyConfig'
import { isChannelStockSource, normalizeStockSource } from '@/constants/strategyConfig'
import { useStockIndicator } from '@/composables/useStockIndicator'
import { getDataDicts } from '@/api/dataDict'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'
import { getSysConfigByKey } from '@/api/sysConfig'
import { SCORE_TAG, formatScoreLine } from '@/utils/stockScore'
import { getGridTradingDictKeyByCode } from '@/utils/gridTradingDict'
import { getSecurityType } from '@/utils/securityType'

/**
 * 复盘笔记格式模板
 * 用于在笔记为空时自动填入,引导用户按结构化方式记录复盘思考
 * 包含两个标题：今天复盘、明天计划
 */
const REVIEW_NOTE_TEMPLATE = `【今天复盘】

【明天计划】`

/** 从复盘笔记中提取【明天计划】段落，作为「添加计划」弹窗的默认计划内容 */
function extractTomorrowPlanContent(note) {
  if (!note) return ''
  // 取首个【明天计划】后直到下一个【 标题（如【预计明日】【股票方案】等）或文本结尾之间的内容
  const match = note.match(/【明天计划】\s*([\s\S]*?)(?=\s*【|$)/)
  return match ? match[1].trim() : ''
}

/** 预计明日涨跌标签（以文字形式写入复盘笔记，供次日解析展示） */
const EXPECT_TAG = '【预计明日】'
/** 预计明日涨跌选项（与下拉框、解析值一致） */
const EXPECT_OPTIONS = ['上涨', '下跌', '横盘']

/** 股票方案标签（以文字形式写入复盘笔记，供次日解析展示） */
const STOCK_PLAN_TAG = '【股票方案】'
/** 盈利模式股票方案字典 key */
const STOCK_PLAN_PROFIT_DICT = 'stock_plan_profit'
/** 亏本模式股票方案字典 key */
const STOCK_PLAN_LOSS_DICT = 'stock_plan_loss'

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

  /** 上一条复盘记录（该股票的历史复盘记录） */
  const previousRecord = ref(null)
  const previousRecordLoading = ref(false)
  /** 该股票的全部历史复盘记录列表（按复盘时间倒序，供时间下拉切换） */
  const previousRecordList = ref([])
  /** 当前展示的历史复盘记录在列表中的下标 */
  const currentPreviousIndex = ref(0)

  /** 每只股票的股池数据缓存，key 为 stockCode（含风险状态 + 策略表单） */
  const stockPoolDataMap = ref({})

  /** 策略表单加载状态 */
  const stockPoolLoading = ref(false)

  /**
   * 权威日K行情（与 K 线图同一接口）：{ close, changePct, tradeDate, volume } | null
   * 用于「今日涨跌」与 AI 面板涨跌幅同屏一致；失败时置 null，禁止用快照价凑数
   */
  const officialQuote = ref(null)
  /** 防止切换股票时旧请求回写 */
  let officialQuoteRequestId = 0

  /** 各折叠卡片展开/收起状态 */
  const sectionCollapseMap = reactive({
    aiReview: true,  // AI 复盘总览卡片默认展开
    assessment: true,
    strategyConfig: true,
    conditionTrading: true,  // 条件交易卡片默认展开
    indicator: true,  // 股票指标卡片默认展开
    channelRef: true,  // 渠道商参考卡片默认展开（仅渠道商来源渲染）
    reviewNotes: true,
    planReview: true,  // 关联计划卡片默认展开
    eventTracking: true,  // 关联事件卡片默认展开
  })

  /** BaseForm 组件 ref */
  const strategyFormRef = ref()

  /**
   * 策略配置表单校验规则
   * 股票来源为保存必填项
   * 渠道商 3 字段（调入区间/止损区间/仓位）抽离为独立「渠道商参考」卡片，
   * 必填校验由 channelRules 提供，仅在股票来源为渠道商时校验（见 validateBeforeSave）
   * 点击「下一只」/「完成个人复盘」时触发校验
   */
  const strategyRules = {
    stockSource: [
      { required: true, message: '请选择股票来源', trigger: 'change' }
    ],
  }

  /** 渠道商参考表单校验规则（调入区间/止损区间/仓位，渠道商来源时必填） */
  const channelRules = {
    channelBuyRange: [{ required: true, message: '请填写调入区间', trigger: 'blur' }],
    channelStopLossRange: [{ required: true, message: '请填写止损区间', trigger: 'blur' }],
    channelPosition: [{ required: true, message: '请填写仓位', trigger: 'blur' }],
  }

  /** 渠道商参考 BaseForm 组件 ref（独立卡片，仅渠道商来源渲染） */
  const channelFormRef = ref()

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

  /** 添加计划弹框显隐 */
  const showPlanDialog = ref(false)
  /** 添加计划提交中状态 */
  const planSubmitting = ref(false)
  /** 添加计划弹窗的默认计划内容（取自复盘笔记【明天计划】段落） */
  const planDefaultContent = ref('')

  /** 当前股票的关联计划列表（按股票代码缓存，避免重复查询） */
  const stockPlansMap = ref({})
  /** 关联计划加载状态 */
  const stockPlansLoading = ref(false)
  /** 计划复盘弹窗显隐 */
  const showReviewPlanDialog = ref(false)
  /** 当前复盘的计划对象 */
  const currentReviewPlan = ref(null)
  /** 计划复盘提交状态 */
  const reviewPlanSubmitting = ref(false)

  /** 关联事件缓存：stockCode -> 关联事件列表（个人复盘每股卡片 + 总览区展示） */
  const eventsByStockMap = ref({})
  /** 关联事件加载状态 */
  const eventsLoading = ref(false)

  /** 近3天公告/重要资讯缓存：stockCode -> StockRecentNewsResult（含 items） */
  const newsByStockMap = ref({})
  /** 近3天公告/重要资讯加载状态 */
  const newsLoading = ref(false)

  /** 策略配置组合式函数（共享字段配置、表单模型、同步/重置逻辑） */
  const { form: strategyForm, fields: strategyFields, channelFields, conditionActiveTypes, conditionTypeGroups, applyConditionTypeClearing, inferActiveTypesFromData, syncFromData, resetForm, getSaveData, setupWatchers, setGridTradingDictKey } = useStrategyConfig()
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

  /** 已提醒过的股票（会话级去重：按「股票代码:触发类型」区分，切回同一股票不重复弹框） */
  const remindedKeys = new Set()

  /** 接近警戒线容忍度：当前价距警戒价在 3% 以内视为「接近」（尚未跌破） */
  const LOSS_WARNING_TOLERANCE = 0.03

  /**
   * 多模式提醒检测：
   * - 盈利模式：创新高（当前盈亏 >= 股池最高盈利 且为正），原警戒线基于旧 highestProfit 已过时，提醒更新
   * - 亏损模式：创新低（当前盈亏 <= 股池历史最大亏损 且为负），已达更深的低点，提醒注意风险
   * - 亏损模式：接近警戒线（当前价距警戒价在容忍度内但未跌破），提醒控制风险
   */
  function checkMultiModeReminder(holding) {
    if (!holding?.stockCode) return
    const code = holding.stockCode
    const pool = stockPoolDataMap.value[code]
    if (!pool) return

    const pnl = Number(holding.unrealizedPnl) || 0
    const ratio = Number(holding.pnlRatio) || 0

    if (pool.isProfit === true) {
      // 1. 盈利模式：创新高提醒
      const key = `${code}:high`
      if (remindedKeys.has(key)) return
      const highest = Number(pool.highestProfit) || 0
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
    // 2. 亏损模式：创新低提醒
    const lowKey = `${code}:low`
    if (!remindedKeys.has(lowKey)) {
      const lowest = Number(pool.lowestProfit) || 0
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
    // 未破警戒线且距警戒价在容忍度内 → 视为「接近」
    if (warningPrice > 0 && currentPrice >= warningPrice && currentPrice <= warningPrice * (1 + LOSS_WARNING_TOLERANCE)) {
      remindedKeys.add(warnKey)
      ElMessageBox.alert(
        `「${holding.stockName}（${code}）」接近警戒线：当前价 ${currentPrice.toFixed(3)} 元，距警戒价 ${warningPrice.toFixed(3)} 元仅 ${((currentPrice / warningPrice - 1) * 100).toFixed(2)}% 以内，请注意控制风险。`,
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

  /**
   * 顶栏动态标题：完整标题 + 当前股票
   * 随「上一只/下一只」切换实时变化，写入 layout store 驱动 AppLayout 顶栏
   * 加载中/无复盘时回退为「个人复盘」
   */
  const dynamicPageTitle = computed(() => {
    const reviewTitle = review.value?.title ? ` - ${review.value.title}` : ''
    const h = currentHolding.value
    const stockPart = h?.stockCode ? ` - ${h.stockName || ''} (${h.stockCode})` : ''
    return `个人复盘${reviewTitle}${stockPart}`
  })

  // 标题变化时同步到 layout store（AppLayout 的 pageTitle 响应式读取该值）
  watch(dynamicPageTitle, (val) => { layoutStore.setPageTitle(val) }, { immediate: true })

  // 离开个人复盘页时清空动态标题，回退到路由静态 meta.title，避免影响其他页面
  onUnmounted(() => { layoutStore.setPageTitle('') })

  /** AI 复盘结果（JSON 对象；创建时后端异步执行大模型 AI 复盘，失败时为 null） */
  const aiReviewResult = computed(() => review.value?.aiReviewResult || null)

  /** 总览已完成即可开始个人复盘（不必等全部个股 AI 跑完） */
  const canPersonalReview = computed(() => !!aiReviewResult.value?.summary)

  /** 后端串行进度 */
  const aiProgress = computed(() => aiReviewResult.value?.progress || null)

  /** AI 分析运行中（后端 progress 的 overall/stock 阶段） */
  const isAiRunning = computed(() => {
    const phase = aiProgress.value?.phase
    return phase === 'overall' || phase === 'stock'
  })

  /** AI 进度百分比：overall 显示 0%（总览阶段），stock 按 currentIndex/total 计算，收敛 0-100 */
  const aiProgressPercent = computed(() => {
    const p = aiProgress.value
    if (!p) return 0
    const totalCount = Number(p.total) || 0
    if (p.phase === 'stock' && totalCount > 0) {
      const idx = Number(p.currentIndex) || 0
      return Math.max(0, Math.min(100, Math.round((idx / totalCount) * 100)))
    }
    return 0
  })

  const aiProgressText = computed(() => {
    const p = aiProgress.value
    if (p?.message) return p.message
    if (!aiReviewResult.value) return '尚未完成 AI 总览，请先重新生成'
    if (p?.phase === 'done') return 'AI复盘全部完成'
    return ''
  })

  /** 逐股 AI 是否全部完成 */
  const aiFullyDone = computed(() => {
    if (aiProgress.value?.phase === 'done') return true
    if (!canPersonalReview.value || !holdings.value.length) return false
    return holdings.value.every((h) => h.aiAnalysis && String(h.aiAnalysis).trim())
  })

  /** 是否需要展示续跑按钮（无总览，或总览有但未全部完成且非进行中） */
  const needAiRetry = computed(() => {
    // AI 运行中不显示重试按钮：避免用户在后台任务执行期间并发触发
    if (isAiRunning.value) return false
    if (!canPersonalReview.value) return true
    if (aiFullyDone.value) return false
    const phase = aiProgress.value?.phase
    return phase === 'failed' || phase === 'stock' || phase === 'overall' || !phase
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

  /** 当前股票的股票方案（与下拉框双向绑定） */
  const currentStockPlan = computed({
    get: () => {
      if (!currentHolding.value?.id) return ''
      return stockPlanMap.value[currentHolding.value.id] || ''
    },
    set: (val) => {
      if (currentHolding.value?.id) {
        stockPlanMap.value[currentHolding.value.id] = val || ''
      }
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

  /** 关注股购入检查 */
  const watchlistPurchaseCheck = ref(null)
  const purchaseCheckLoading = ref(false)
  const purchaseCheckAiLoading = ref(false)
  const purchaseCheckSaving = ref(false)
  const purchaseCheckLoaded = ref(false)

  /** 无候选或已确认 → 允许完成个人复盘 */
  const purchaseCheckReady = computed(() => {
    const check = watchlistPurchaseCheck.value
    if (!check) return false
    if (!Array.isArray(check.items) || check.items.length === 0) return true
    return check.status === 'CONFIRMED'
      && check.items.every((it) => Boolean(String(it.manualDecision || '').trim()))
  })

  async function loadWatchlistPurchaseCheck() {
    if (!reviewId.value) return
    purchaseCheckLoading.value = true
    try {
      const res = await getWatchlistPurchaseCheck(reviewId.value)
      if (res.code === 0) {
        watchlistPurchaseCheck.value = res.data
        purchaseCheckLoaded.value = true
      } else {
        ElMessage.error(res.message || '加载关注股购入检查失败')
      }
    } catch (e) {
      console.error('加载关注股购入检查失败:', e)
      ElMessage.error(e?.message || '加载关注股购入检查失败')
    } finally {
      purchaseCheckLoading.value = false
    }
  }

  async function runWatchlistPurchaseAi() {
    if (!reviewId.value) return
    purchaseCheckAiLoading.value = true
    try {
      const res = await runWatchlistPurchaseCheckAi(reviewId.value)
      if (res.code === 0) {
        watchlistPurchaseCheck.value = res.data
        ElMessage.success('AI 购入检查已完成')
      } else {
        ElMessage.error(res.message || 'AI 购入检查失败')
      }
    } catch (e) {
      console.error('AI 购入检查失败:', e)
      ElMessage.error(e?.message || 'AI 购入检查失败')
      await loadWatchlistPurchaseCheck().catch(() => {})
    } finally {
      purchaseCheckAiLoading.value = false
    }
  }

  /** 本地更新单条人工决策 */
  function updatePurchaseCheckItem({ watchlistId, manualDecision, manualNote }) {
    const check = watchlistPurchaseCheck.value
    if (!check?.items) return
    const idx = check.items.findIndex((it) => Number(it.watchlistId) === Number(watchlistId))
    if (idx < 0) return
    check.items[idx] = {
      ...check.items[idx],
      manualDecision: manualDecision || '',
      manualNote: manualNote || '',
    }
    if (check.status === 'CONFIRMED') {
      check.status = 'AI_DONE'
    }
  }

  async function confirmWatchlistPurchaseCheck() {
    if (!reviewId.value || !watchlistPurchaseCheck.value) return
    const items = (watchlistPurchaseCheck.value.items || []).map((it) => ({
      watchlistId: it.watchlistId,
      stockCode: it.stockCode,
      manualDecision: it.manualDecision || '',
      manualNote: it.manualNote || '',
    }))
    purchaseCheckSaving.value = true
    try {
      const res = await saveWatchlistPurchaseCheck(reviewId.value, { items, confirm: true })
      if (res.code === 0) {
        watchlistPurchaseCheck.value = res.data
        ElMessage.success('关注股购入检查已确认')
      } else {
        ElMessage.error(res.message || '确认失败')
      }
    } catch (e) {
      console.error('确认关注股购入检查失败:', e)
      ElMessage.error(e?.message || '确认失败')
    } finally {
      purchaseCheckSaving.value = false
    }
  }

  // 全部持股草稿完成后加载购入检查
  watch(allDraft, (ready) => {
    if (ready && canPersonalReview.value && !purchaseCheckLoaded.value) {
      loadWatchlistPurchaseCheck()
    }
  })

  /* ========== 渠道商持仓检查 ========== */

  const channelHoldingCheck = ref(null)
  const channelHoldingCheckLoading = ref(false)
  const channelHoldingCheckAiLoading = ref(false)
  const channelHoldingCheckSaving = ref(false)
  const channelHoldingCheckLoaded = ref(false)

  /** 关注股购入检查已确认（无候选或 CONFIRMED）——渠道商持仓检查的前置条件 */
  const purchaseCheckConfirmed = computed(() => {
    const check = watchlistPurchaseCheck.value
    if (!check) return false
    if (!Array.isArray(check.items) || check.items.length === 0) return true
    return check.status === 'CONFIRMED'
      && check.items.every((it) => Boolean(String(it.manualDecision || '').trim()))
  })

  /** 无候选或已确认 → 允许完成个人复盘 */
  const channelHoldingCheckReady = computed(() => {
    const check = channelHoldingCheck.value
    if (!check) return false
    if (!Array.isArray(check.items) || check.items.length === 0) return true
    return check.status === 'CONFIRMED'
      && check.items.every((it) => Boolean(String(it.manualDecision || '').trim()))
  })

  async function loadChannelHoldingCheck(refresh = false) {
    if (!reviewId.value) return
    channelHoldingCheckLoading.value = true
    try {
      const res = await getChannelHoldingCheck(reviewId.value, refresh)
      if (res.code === 0) {
        channelHoldingCheck.value = res.data
        channelHoldingCheckLoaded.value = true
      } else {
        ElMessage.error(res.message || '加载渠道商持仓检查失败')
      }
    } catch (e) {
      console.error('加载渠道商持仓检查失败:', e)
      ElMessage.error(e?.message || '加载渠道商持仓检查失败')
    } finally {
      channelHoldingCheckLoading.value = false
    }
  }

  async function runChannelHoldingCheckAiMethod() {
    if (!reviewId.value) return
    channelHoldingCheckAiLoading.value = true
    try {
      const res = await runChannelHoldingCheckAi(reviewId.value)
      if (res.code === 0) {
        channelHoldingCheck.value = res.data
        ElMessage.success('渠道商持仓检查 AI 已完成')
      } else {
        ElMessage.error(res.message || '渠道商持仓检查 AI 失败')
      }
    } catch (e) {
      console.error('渠道商持仓检查 AI 失败:', e)
      ElMessage.error(e?.message || '渠道商持仓检查 AI 失败')
      await loadChannelHoldingCheck().catch(() => {})
    } finally {
      channelHoldingCheckAiLoading.value = false
    }
  }

  /** 本地更新单条人工决策 */
  function updateChannelHoldingCheckItem({ stockId, manualDecision, manualNote }) {
    const check = channelHoldingCheck.value
    if (!check?.items) return
    const idx = check.items.findIndex((it) => Number(it.stockId) === Number(stockId))
    if (idx < 0) return
    check.items[idx] = {
      ...check.items[idx],
      manualDecision: manualDecision || '',
      manualNote: manualNote || '',
    }
    if (check.status === 'CONFIRMED') {
      check.status = 'AI_DONE'
    }
  }

  async function confirmChannelHoldingCheck() {
    if (!reviewId.value || !channelHoldingCheck.value) return
    const items = (channelHoldingCheck.value.items || []).map((it) => ({
      stockId: it.stockId,
      channelId: it.channelId,
      stockCode: it.stockCode,
      manualDecision: it.manualDecision || '',
      manualNote: it.manualNote || '',
    }))
    channelHoldingCheckSaving.value = true
    try {
      const res = await saveChannelHoldingCheck(reviewId.value, { items, confirm: true })
      if (res.code === 0) {
        channelHoldingCheck.value = res.data
        ElMessage.success('渠道商持仓检查已确认')
      } else {
        ElMessage.error(res.message || '确认失败')
      }
    } catch (e) {
      console.error('确认渠道商持仓检查失败:', e)
      ElMessage.error(e?.message || '确认失败')
    } finally {
      channelHoldingCheckSaving.value = false
    }
  }

  /** 渠道商新增股票后刷新检查候选（由页面组件调用 addChannelStock 落库后触发；强制重建合并，让新股票立即出现） */
  async function refreshChannelHoldingCheck() {
    if (!reviewId.value) return
    
    // 1. 保存当前已有的人工决策状态（stockId -> { manualDecision, manualNote }）
    //    防止刷新后用户之前选择但尚未保存的决策丢失
    const existingDecisions = {}
    if (channelHoldingCheck.value?.items) {
      for (const item of channelHoldingCheck.value.items) {
        if (item.stockId && (item.manualDecision || item.manualNote)) {
          existingDecisions[item.stockId] = {
            manualDecision: item.manualDecision || '',
            manualNote: item.manualNote || '',
          }
        }
      }
    }
    
    // 2. 加载新数据
    await loadChannelHoldingCheck(true)
    
    // 3. 将保存的决策状态合并回新数据（按 stockId 匹配）
    if (Object.keys(existingDecisions).length > 0 && channelHoldingCheck.value?.items) {
      for (const item of channelHoldingCheck.value.items) {
        const saved = existingDecisions[item.stockId]
        if (saved) {
          item.manualDecision = saved.manualDecision
          item.manualNote = saved.manualNote
        }
      }
    }
  }

  // 关注股购入检查确认后加载渠道商持仓检查
  watch(purchaseCheckConfirmed, (ready) => {
    if (ready && canPersonalReview.value && !channelHoldingCheckLoaded.value) {
      loadChannelHoldingCheck()
    }
  })

  const progress = computed(() => {
    if (holdings.value.length === 0) return 0
    return Math.round((completedCount.value / holdings.value.length) * 100)
  })

  /** 当前股票的全部关联计划 */
  const currentStockPlans = computed(() => {
    const code = currentHolding.value?.stockCode
    return code ? (stockPlansMap.value[code] || []) : []
  })

  /** 待复盘计划（PENDING + EXECUTED） */
  const pendingReviewPlans = computed(() => {
    return currentStockPlans.value.filter(p => p.status === 'PENDING' || p.status === 'EXECUTED')
  })

  /** 已复盘计划（REVIEWED） */
  const reviewedPlans = computed(() => {
    return currentStockPlans.value.filter(p => p.status === 'REVIEWED')
  })

  /** 当前股票的关联事件（每股「关联事件」卡片数据源） */
  const currentStockEvents = computed(() => {
    const code = currentHolding.value?.stockCode
    return code ? (eventsByStockMap.value[code] || []) : []
  })

  /** 本次复盘全部关联事件（总览区展示，按股票分组） */
  const reviewRelatedEvents = computed(() => {
    const result = []
    for (const h of holdings.value) {
      const code = h.stockCode
      const events = eventsByStockMap.value[code] || []
      if (!events.length) continue
      result.push({ stockCode: code, stockName: h.stockName, events })
    }
    return result
  })

  /** 按股票代码拉取关联事件（缓存命中则直接返回；force=true 时强制刷新） */
  async function loadEventsByStock(stockCode, { force = false } = {}) {
    const code = String(stockCode || '').trim()
    if (!code) return []
    if (!force && eventsByStockMap.value[code]) return eventsByStockMap.value[code]
    try {
      const res = await getEventsByStock(code)
      const list = res.data || []
      eventsByStockMap.value = { ...eventsByStockMap.value, [code]: list }
      return list
    } catch {
      eventsByStockMap.value = { ...eventsByStockMap.value, [code]: [] }
      return []
    }
  }

  /** 批量加载全部持股的关联事件（供总览区聚合展示） */
  async function loadAllEvents() {
    const codes = holdings.value.map(h => h.stockCode).filter(Boolean)
    if (!codes.length) return
    eventsLoading.value = true
    await Promise.allSettled(codes.map(code => loadEventsByStock(code)))
    eventsLoading.value = false
  }

  /** 当前股票近3天公告/重要资讯列表 */
  const currentStockRecentNews = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return []
    return newsByStockMap.value[code]?.items || []
  })

  /**
   * 加载某只股票近3天公告/重要资讯（妙想搜索），缓存命中则直接返回
   * @param {string} stockCode 股票代码
   * @param {object} opts.force 是否强制刷新
   */
  async function loadRecentNewsByStock(stockCode, { force = false } = {}) {
    const code = String(stockCode || '').trim()
    if (!code) return []
    if (!force && newsByStockMap.value[code]) return newsByStockMap.value[code]
    try {
      newsLoading.value = true
      const res = await getStockRecentNews(code, 3)
      const result = res.data || { items: [] }
      newsByStockMap.value = { ...newsByStockMap.value, [code]: result }
      return result
    } catch (e) {
      // 异常时设置为空，避免重复请求
      newsByStockMap.value = { ...newsByStockMap.value, [code]: { items: [] } }
      return { items: [] }
    } finally {
      newsLoading.value = false
    }
  }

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

  /** 成本价（摊入持有成本后的每股成本） */
  const costPriceText = computed(() => {
    const v = costBreakdown.value.costPrice
    return v != null ? v.toFixed(3) : '-'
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

  /* ========== 今日涨跌（权威日K）+ 预计明日涨跌解析 ========== */

  /**
   * 从日K按复盘日计算收盘与涨跌幅（与后端 getClosePrice 口径一致）
   */
  function calcOfficialQuoteFromKlines(klines, targetDate) {
    if (!Array.isArray(klines) || klines.length === 0) return null
    const target = String(targetDate || '').slice(0, 10)
      || new Date().toISOString().slice(0, 10)
    let idx = -1
    for (let i = klines.length - 1; i >= 0; i--) {
      const d = String(klines[i]?.date || '').slice(0, 10)
      if (d && d <= target) {
        idx = i
        break
      }
    }
    if (idx < 0) return null
    const bar = klines[idx]
    const tradeDate = String(bar.date || '').slice(0, 10)
    const close = Number(bar.close)
    if (!tradeDate || !Number.isFinite(close) || close <= 0) return null
    const targetMs = Date.parse(`${target}T00:00:00`)
    const barMs = Date.parse(`${tradeDate}T00:00:00`)
    if (Number.isFinite(targetMs) && Number.isFinite(barMs) && targetMs - barMs > 14 * 24 * 3600 * 1000) {
      return null
    }
    const prevClose = idx > 0 ? Number(klines[idx - 1].close) : null
    const changePct = prevClose != null && Number.isFinite(prevClose) && prevClose > 0
      ? Number((((close - prevClose) / prevClose) * 100).toFixed(2))
      : null
    // 成交量单位为股（腾讯日K第6个字段），前端按 formatVolumeText 口径格式化展示
    return { close, changePct, tradeDate, volume: Number(bar.volume) }
  }

  /** 拉取权威日K并写入 officialQuote */
  async function loadOfficialQuote(stockCode) {
    const code = String(stockCode || '').trim()
    const reqId = ++officialQuoteRequestId
    if (!code) {
      officialQuote.value = null
      return
    }
    officialQuote.value = null
    try {
      const res = await getStockKline(code, 320)
      if (reqId !== officialQuoteRequestId) return
      if (res.code !== 0) {
        officialQuote.value = null
        return
      }
      const klines = res.data?.klines || []
      officialQuote.value = calcOfficialQuoteFromKlines(klines, currentReviewDate.value)
    } catch (e) {
      if (reqId !== officialQuoteRequestId) return
      console.error('加载权威日K失败', e)
      officialQuote.value = null
    }
  }

  /**
   * 今日涨跌文案（红涨绿跌）：权威日K changePct
   * 无有效涨跌幅时返回空串（不注入、不展示）
   */
  const todayChangeText = computed(() => {
    const pct = officialQuote.value?.changePct
    if (pct == null || !Number.isFinite(Number(pct))) return ''
    const ratio = Number(pct)
    const direction = ratio >= 0 ? '上涨' : '下跌'
    return `${direction} ${ratio >= 0 ? '+' : ''}${ratio.toFixed(2)}%`
  })

  /** 从笔记文本中解析【预计明日】预测值（无则返回 ''） */
  function parsePrediction(note = '') {
    const m = String(note).match(new RegExp(`${EXPECT_TAG}([^\n【】]+)`))
    return m ? m[1].trim() : ''
  }

  /** 去除笔记中的【预计明日】行（含行尾换行），返回剩余内容 */
  function stripPredictionLine(note = '') {
    return String(note).replace(new RegExp(`${EXPECT_TAG}[^\n]*\n?`), '').trim()
  }

  /** 从笔记文本中解析【股票方案】值（无则返回 ''） */
  function parseStockPlan(note = '') {
    const m = String(note).match(new RegExp(`${STOCK_PLAN_TAG}([^\n【】]+)`))
    return m ? m[1].trim() : ''
  }

  /** 去除笔记中的【股票方案】行（含行尾换行），返回剩余内容 */
  function stripStockPlanLine(note = '') {
    return String(note).replace(new RegExp(`${STOCK_PLAN_TAG}[^\n]*\n?`), '').trim()
  }

  /** 去除笔记中的【综合评分】行（含行尾换行），返回剩余内容 */
  function stripScoreLine(note = '') {
    return String(note).replace(new RegExp(`${SCORE_TAG}[^\n]*\n?`), '').trim()
  }

  /** 去除笔记中的结构化标签行（综合评分 + 预计明日 + 股票方案），返回纯笔记内容 */
  function stripStructuredLines(note = '') {
    return stripScoreLine(stripStockPlanLine(stripPredictionLine(note)))
  }

  /** 构建含今日涨跌注入的基础模板（用于空笔记填充 + 空提交校验） */
  function buildBaseTemplate() {
    return todayChangeText.value
      ? REVIEW_NOTE_TEMPLATE.replace('【今天复盘】', `【今天复盘】今日：${todayChangeText.value}`)
      : REVIEW_NOTE_TEMPLATE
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

  /** 查询当前股票的历史复盘记录列表（默认展示最新一条） */
  async function fetchPreviousRecord() {
    const holding = currentHolding.value
    if (!holding?.stockCode || !review.value?.id) {
      previousRecord.value = null
      previousRecordList.value = []
      currentPreviousIndex.value = 0
      return
    }
    try {
      previousRecordLoading.value = true
      const res = await getPreviousHoldingReviewList(holding.stockCode, review.value.id)
      previousRecordList.value = res.data || []
      // 默认展示最新一条（列表按时间倒序），保持原「上一条」行为
      previousRecord.value = previousRecordList.value[0] || null
      currentPreviousIndex.value = 0
    } catch {
      previousRecord.value = null
      previousRecordList.value = []
      currentPreviousIndex.value = 0
    } finally {
      previousRecordLoading.value = false
    }
  }

  /** 切换展示的历史复盘记录（通过时间下拉选择下标） */
  function handleSwitchPreviousRecord(index) {
    const target = previousRecordList.value[index]
    if (!target) return
    currentPreviousIndex.value = index
    previousRecord.value = target
  }

  /**
   * 将计划日期归一为 YYYY-MM-DD（接口可能返回 ISO 时间串）
   */
  function normalizePlanDate(planDate) {
    if (!planDate) return ''
    return String(planDate).slice(0, 10)
  }

  /**
   * 查询当前股票的关联计划
   * - 默认 force=false（页面切股票、首次加载等「允许走缓存」场景）
   * - 复盘保存/新建计划后必须**显式传 { force: true }**，否则无法消除陈旧缓存
   * - ⭐ 服务器返回数据**全量替换**数组（而非 append），杜绝旧 PENDING 对象残留
   * - 返回最终 plans 数组，方便调用方链式消费
   */
  async function fetchStockPlans(stockCode, { force = false } = {}) {
    if (!stockCode) return []
    if (!force && stockPlansMap.value[stockCode]) return stockPlansMap.value[stockCode]
    try {
      stockPlansLoading.value = true
      const res = await getWeeklyPlans({ stockCode, pageSize: 100 })
      const plans = (res.data?.list || []).sort((a, b) => {
        return normalizePlanDate(b.planDate).localeCompare(normalizePlanDate(a.planDate))
      })
      // ⭐ 全量替换：即使 res 为空也用空数组覆盖，不再使用旧 { ...obj, [code]: plans } 但不清除旧 PENDING
      stockPlansMap.value[stockCode] = plans
      return plans
    } catch {
      stockPlansMap.value[stockCode] = []
      return []
    } finally {
      stockPlansLoading.value = false
    }
  }

  /** 打开计划复盘弹窗（已复盘计划禁止修改） */
  function handleReviewPlan(plan) {
    if (plan.status === 'REVIEWED') {
      ElMessage.info('该计划已复盘，无法修改')
      return
    }
    currentReviewPlan.value = plan
    showReviewPlanDialog.value = true
  }

  /** 计划复盘提交确认：调用 API 保存并强制刷新计划列表
   *  ⭐ 关键修复（保存成功→卡片立刻消失）：
   *   1. 乐观更新内存：API 成功后先替换内存中的 plan 对象（即使后续 force fetch 还没返回，UI 也已经是 REVIEWED）
   *   2. 明确 await fetchStockPlans(force=true)：用服务器权威值覆盖内存，避免竞态
   *   3. 返回 true/false 给子组件 ReviewPlanDialog：true → 子关弹窗；false → 子不关门，用户知道保存失败
   */
  async function handleReviewPlanConfirm(planId, data) {
    reviewPlanSubmitting.value = true
    try {
      const res = await reviewWeeklyPlan(planId, data)
      if (res?.code != null && res.code !== 0) {
        ElMessage.error(res.message || '计划复盘保存失败')
        return false  // ⭐ 子组件弹窗保持打开
      }
      ElMessage.success('计划复盘已保存')

      // 1. ⭐ 乐观更新内存：立刻把这只股票对应的 planId 替换为服务器返回的 REVIEWED 对象
      //    不依赖后续 fetchStockPlans 网络是否及时返回
      const code = currentHolding.value?.stockCode
      if (code) {
        const list = stockPlansMap.value[code]
        if (Array.isArray(list) && list.length) {
          const reviewedObj = res?.data
            ? { ...list[0], ...res.data, status: 'REVIEWED' }
            : null
          const idx = list.findIndex(p => p?.id === planId)
          if (idx >= 0) {
            if (reviewedObj) list.splice(idx, 1, reviewedObj)
            else list[idx] = { ...list[idx], status: 'REVIEWED', reviewedAt: new Date().toISOString() }
          }
        }

        // 2. ⭐ 强制刷新服务器权威值：全量替换，避免乐观更新时的信息不完整
        //    必须 await，避免「跳到下一只股票」的 watch 触发非强制 fetch 塞回旧值
        await fetchStockPlans(code, { force: true })
      }

      showReviewPlanDialog.value = false
      return true
    } catch (err) {
      ElMessage.error('计划复盘保存失败')
      return false
    } finally {
      reviewPlanSubmitting.value = false
    }
  }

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
        stockPoolDataMap.value[codeList[i]] = {
          dangerLevel: data.dangerLevel || '',
          stockStatus: data.stockStatus || '',
          tradingStrategy: data.tradingStrategy || '',
          gridTrading: data.gridTrading || '',
          gridTier: data.gridTier || '',
          // 网格交易扩展字段（回显依赖，与 saveCurrentStrategy/getSaveData 口径对齐）
          gridBasePrice: data.gridBasePrice,
          gridSellQty: data.gridSellQty,
          gridBuyQty: data.gridBuyQty,
          // 冻结点列表（后端返回 JSON 字符串，syncFromData 内部会 JSON.parse）
          gridFreezePoints: data.gridFreezePoints || '[]',
          stockLock: data.stockLock,
          amountLock: data.amountLock,
          // 条件交易字段（止盈止损 + 回落卖出/反弹买入 参数，切换股票回填依赖此映射）
          stopProfitLoss: data.stopProfitLoss || '',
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
          // 止盈止损扩展字段（回显依赖，与 syncFromData 口径对齐）
          stopLossBasePrice: data.stopLossBasePrice,
          takeProfitPrice: data.takeProfitPrice,
          isPullbackSell: data.isPullbackSell || '',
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

  /**
   * 套餐变化后重新计算警戒价/撤离价（与后端 calculateProfitMetrics 公式保持一致）
   * 盈利模式：warningPnl = highestProfit × (100 - warningLine) / 100
   * 亏损模式：warningPnl = -totalCost × warningLine / 100
   * 价格 = costPrice + warningPnl / quantity，保留 3 位小数对齐后端 decimal(10,3)
   * @param {string} code 股票代码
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

    // 保留 3 位小数，与后端 decimal(10,3) 对齐
    data.warningPrice = Math.round((costPrice + warningPnl / quantity) * 1000) / 1000
    data.withdrawalPrice = Math.round((costPrice + withdrawalPnl / quantity) * 1000) / 1000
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
    const warningPrice = Math.round((costPrice + warningPnl / quantity) * 1000) / 1000
    const withdrawalPrice = Math.round((costPrice + withdrawalPnl / quantity) * 1000) / 1000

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
      // 用后端返回值全量替换本地缓存，避免预览与落库值不一致的风险
      if (stockPoolDataMap.value && stockPoolDataMap.value[code]) {
        stockPoolDataMap.value = {
          ...stockPoolDataMap.value,
          [code]: fresh,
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

  /** 将服务端持股 AI 字段合并到本地列表（保留笔记与排序） */
  function mergeHoldingsAiFields(serverHoldings = []) {
    const byId = new Map((serverHoldings || []).map((h) => [h.id, h]))
    holdings.value = holdings.value.map((h) => {
      const updated = byId.get(h.id)
      if (!updated) return h
      return {
        ...h,
        aiAnalysis: updated.aiAnalysis,
        aiSuggestion: updated.aiSuggestion,
      }
    })
  }

  /**
   * 继续/重新生成 AI 复盘（对接 POST /reviews/:id/complete，后端默认续跑）
   * 后端异步执行：接口返回时仅同步"总览进行中"初始态，后续进度由轮询刷新
   */
  const retryAiAnalysis = async () => {
    if (!reviewId.value || aiRetryLoading.value) return
    aiRetryLoading.value = true
    try {
      const res = await completeReview(reviewId.value)
      if (res.code !== 0 || !res.data) {
        throw new Error(res.message || 'AI复盘启动失败')
      }
      review.value = {
        ...(review.value || {}),
        ...res.data,
        holdings: holdings.value,
        aiReviewResult: res.data.aiReviewResult,
      }
      mergeHoldingsAiFields(res.data.holdings)
      ElMessage.success('AI复盘已启动，进度将在上方实时展示')
    } catch (error) {
      try {
        const detail = await getReviewDetail(reviewId.value)
        if (detail.code === 0 && detail.data) {
          review.value = {
            ...(review.value || {}),
            ...detail.data,
            holdings: holdings.value,
            aiReviewResult: detail.data.aiReviewResult,
          }
          mergeHoldingsAiFields(detail.data.holdings)
        }
      } catch (_) { /* 忽略刷新失败 */ }
      const msg = error?.response?.data?.message || error?.message || 'AI复盘失败，请重试'
      if (!error?.response || error?.response?.status === 200) {
        ElMessage.error(msg)
      }
      console.error('重新生成AI复盘失败', error)
    } finally {
      aiRetryLoading.value = false
    }
  }

  // ---------- AI 复盘进度轮询（创建/续跑在后端异步执行，progress 实时落库） ----------
  /** 轮询间隔（毫秒） */
  const AI_POLL_INTERVAL = 3000
  /** 轮询次数上限（约 20 分钟）：防后端进程重启后进度停留中间态导致死轮询 */
  const AI_POLL_MAX_COUNT = 400
  let aiPollTimer = null
  let aiPollCount = 0

  /** 轻量刷新：仅更新 review（含 aiReviewResult）与持股 AI 字段，不重置用户编辑态（笔记/策略等） */
  async function refreshAiProgress() {
    if (!reviewId.value) return
    try {
      const res = await getReviewDetail(reviewId.value)
      if (res.code === 0 && res.data) {
        review.value = {
          ...(review.value || {}),
          ...res.data,
          holdings: holdings.value,
          aiReviewResult: res.data.aiReviewResult,
        }
        mergeHoldingsAiFields(res.data.holdings)
      }
    } catch { /* 轮询单次失败静默，等待下一轮 */ }
  }

  /** 停止轮询 */
  function stopAiPolling() {
    if (aiPollTimer) {
      clearInterval(aiPollTimer)
      aiPollTimer = null
    }
  }

  /** 启动轮询（已在轮询中则跳过）；超上限停止并提示（后端进程重启会留下中间态） */
  function startAiPolling() {
    if (aiPollTimer) return
    aiPollCount = 0
    aiPollTimer = setInterval(async () => {
      aiPollCount++
      if (aiPollCount > AI_POLL_MAX_COUNT) {
        stopAiPolling()
        ElMessage.warning('AI 分析时间过长，请稍后刷新页面或重新生成')
        return
      }
      if (!isAiRunning.value) {
        stopAiPolling()
        return
      }
      await refreshAiProgress()
    }, AI_POLL_INTERVAL)
  }

  // AI 运行态变化：进入运行→启动轮询；完成/失败→停止轮询
  // immediate：进入页面时若 AI 已在跑（从创建页跳转过来），立即开始轮询
  watch(isAiRunning, (running) => {
    if (running) startAiPolling()
    else stopAiPolling()
  }, { immediate: true })

  // 组件卸载清理轮询定时器，防止内存泄漏
  onUnmounted(stopAiPolling)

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
    watchlistPurchaseCheck.value = null
    purchaseCheckLoaded.value = false
    channelHoldingCheck.value = null
    channelHoldingCheckLoaded.value = false
    channelMatchCache = null
    // 重置盈利新高提醒记录：切换复盘记录后允许重新提醒
    newHighRemindedCodes.clear()
  }

  const loadReview = async () => {
    try {
      loading.value = true
      const res = await getReviewDetail(reviewId.value)
      if (res.code === 0) {
        review.value = res.data
        // 排序：未编辑（NULL）排前面，草稿（DRAFT）次之，已完成（COMPLETED）最后
        const rawHoldings = res.data.holdings || []
        rawHoldings.sort((a, b) => {
          const order = { 'COMPLETED': 2, 'DRAFT': 1 }
          const aOrder = a.personalReviewStatus ? (order[a.personalReviewStatus] ?? 0) : 0
          const bOrder = b.personalReviewStatus ? (order[b.personalReviewStatus] ?? 0) : 0
          return aOrder - bOrder
        })
        holdings.value = rawHoldings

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

        // ★ 首次加载时 currentIndex 保持为 0，watch 不会触发
        // 需手动加载第一只股票的快照历史、权威日K、上一条复盘与关联计划
        if (currentHolding.value?.stockCode) {
          const code = currentHolding.value.stockCode
          holdingStore.fetchSnapshotHistory(code)
          loadOfficialQuote(code)
          fetchStockPlans(code)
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
   * - 渠道商参考：股票来源为渠道商时，校验调入区间/止损区间/仓位（独立卡片 BaseForm）
   * - 复盘笔记：手动校验非空，且不能只是模板原文（避免用户未补充内容直接提交）
   * @returns {Promise<boolean>} 校验是否通过
   */
  async function validateBeforeSave() {
    // 1. 校验策略配置 BaseForm（股票来源）
    if (strategyFormRef?.value) {
      try {
        await strategyFormRef.value.validate()
      } catch {
        ElMessage.error('请完善策略配置必填项（股票来源）')
        return false
      }
    }

    // 2. 股票来源为渠道商时，校验「渠道商参考」卡片（调入区间/止损区间/仓位）
    if (isChannelStockSource(strategyForm.stockSource) && channelFormRef?.value) {
      try {
        await channelFormRef.value.validate()
      } catch {
        ElMessage.error('请完善渠道商参考必填项（调入区间/止损区间/仓位）')
        return false
      }
    }

    // 3. 校验股票指标 BaseForm（DK状态）
    if (indicatorFormRef?.value) {
      try {
        await indicatorFormRef.value.validate()
      } catch {
        ElMessage.error('请选择DK状态')
        return false
      }
    }

    // 4. 手动校验复盘笔记非空
    const note = currentNote.value?.trim() || ''
    if (!note) {
      ElMessage.error('请填写复盘笔记')
      return false
    }

    // 5. 额外校验：复盘笔记不能只是模板原文（含今日涨跌注入后），避免用户未补充内容直接提交
    if (note === buildBaseTemplate().trim()) {
      ElMessage.error('请在复盘笔记模板基础上补充内容')
      return false
    }

    return true
  }

  const handlePrev = () => {
    if (currentIndex.value > 0) {
      currentIndex.value--
    }
  }

  const handleNext = async () => {
    // 如果没有未编辑的持股，不执行
    if (!holdings.value.some(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)) return

    // 保存前必填校验：股票来源、DK状态、复盘笔记
    const isValid = await validateBeforeSave()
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

    // note 必填校验已通过，直接保存笔记和策略
    const tasks = [
      saveCurrentStrategy().catch(() => {}),
      saveCurrentHoldingReview().catch(() => {}),
    ]
    await Promise.all(tasks)

    if (assessmentSaved) {
      ElMessage.success('已保存')
    } else {
      ElMessage.warning('部分数据保存失败，请检查评估条件')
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

  /** 打开添加计划弹框：默认预填复盘笔记中的【明天计划】段落作为计划内容 */
  const handleAddPlan = () => {
    planDefaultContent.value = extractTomorrowPlanContent(currentNote.value)
    showPlanDialog.value = true
  }

  /** 计划表单确认提交 */
  const handlePlanConfirm = async (data) => {
    planSubmitting.value = true
    try {
      if (data.planEndDate) {
        // 多天计划：调用批量创建接口，后端按日期范围展开并跳过周末
        await createBatchPlans(data)
      } else {
        // 单日计划
        await createWeeklyPlan(data)
      }
      showPlanDialog.value = false
      ElMessage.success('计划已创建')
      const code = currentHolding.value?.stockCode || data.stockCode
      if (code) {
        await fetchStockPlans(code, { force: true })
      }
    } catch {
      ElMessage.error('创建计划失败')
    } finally {
      planSubmitting.value = false
    }
  }

  const handleComplete = async () => {
    if (holdings.value.length === 0) {
      ElMessage.warning('没有需要复盘的股票')
      return
    }

    // 检查是否有仍未编辑的持股（personalReviewStatus 为 NULL）
    const unedited = holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
    if (unedited.length > 0) {
      const names = unedited.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.warning(`还有 ${unedited.length} 只股票未完成个人复盘，请先逐只完成后提交：${names}`)
      return
    }

    if (!purchaseCheckLoaded.value) {
      await loadWatchlistPurchaseCheck()
    }
    if (!purchaseCheckReady.value) {
      ElMessage.warning('请先完成关注股票购入检查（AI 分析并人工确认）后再提交')
      return
    }

    // 渠道商持仓检查：关注股购入检查确认后加载，未完成则拦截
    if (!channelHoldingCheckLoaded.value) {
      await loadChannelHoldingCheck()
    }
    if (!channelHoldingCheckReady.value) {
      ElMessage.warning('请先完成渠道商持仓检查（AI 分析并人工确认）后再提交')
      return
    }

    // 保存前必填校验：当前股票的股票来源、DK状态、复盘笔记
    const isValid = await validateBeforeSave()
    if (!isValid) return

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
      // 先保存当前股票的评估条件（确保在完成前持久化）
      await saveCurrentAssessment().catch((e) => {
        console.error('保存评估条件失败(完成复盘时):', e)
      })

      // 保存当前股票的笔记 + 风控指标固化（确保最后一只股票的 gridTier/warningPrice/withdrawalPrice 被固化）
      await saveCurrentHoldingReview().catch((e) => {
        console.error('保存当前持股风控指标失败(完成复盘时):', e)
      })

      // 保存当前股票的策略/条件交易字段到 stock_pool
      // 最后一只股票可能未经过「下一只」的 saveCurrentStrategy，表单最新值尚未写回 stockPoolDataMap，
      // 若直接用 map 旧值批量保存会把刚填写的数据覆盖丢失，必须先保存当前股票
      await saveCurrentStrategy().catch((e) => {
        console.error('保存当前持股策略失败(完成复盘时):', e)
      })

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
            // 冻结点列表：map 存的是后端返回的 JSON 字符串，统一序列化提交
            gridFreezePoints: typeof data.gridFreezePoints === 'string'
              ? (data.gridFreezePoints || undefined)
              : (Array.isArray(data.gridFreezePoints) && data.gridFreezePoints.length
                  ? JSON.stringify(data.gridFreezePoints)
                  : undefined),
            stockLock: data.stockLock,
            amountLock: data.amountLock,
            // 条件交易字段（止盈止损 + 回落卖出/反弹买入 参数）
            stopProfitLoss: data.stopProfitLoss || undefined,
            // 止盈止损扩展字段（与 getSaveData 一致）
            stopLossBasePrice: data.stopLossBasePrice ?? undefined,
            takeProfitPrice: data.takeProfitPrice ?? undefined,
            isPullbackSell: data.isPullbackSell || undefined,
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
  })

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
    assessmentRef, assessmentConditions, showPlanDialog, planSubmitting, planDefaultContent,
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
    // 渠道商参考（独立卡片）
    channelFields, channelRules, channelFormRef,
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
    watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading, purchaseCheckSaving,
    purchaseCheckConfirmed,
    channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading, channelHoldingCheckSaving,
    channelHoldingCheckReady,
    currentStockPlans, pendingReviewPlans, reviewedPlans, normalizePlanDate,
    pnlInfo, currentRiskStatus, currentDrawdownFormatted, dangerReasonText, matchedTrendRule,
    currentWarningPrice, currentWithdrawalPrice,
    currentWarningLine, currentWithdrawalLine, currentGridTier,
    currentHighestProfit, adjustSubmittingRef,
    currentGridTradingLabel,
    costPriceText, brokerCostText, holdingCostText, stockLockText, amountLockText,
    // 图表配置
    chartDisplayDays,
    // 方法
    loadReview, retryAiAnalysis, loadStockPoolData, fetchPreviousRecord,
    handleSwitchPreviousRecord,
    saveCurrentStrategy, saveCurrentHoldingReview, saveCurrentAssessment,
    validateBeforeSave,
    parsePrediction, stripPredictionLine, parseStockPlan, stripStructuredLines,
    runWatchlistPurchaseAi, updatePurchaseCheckItem, confirmWatchlistPurchaseCheck,
    runChannelHoldingCheckAiMethod, updateChannelHoldingCheckItem, confirmChannelHoldingCheck,
    refreshChannelHoldingCheck,
    handlePrev, handleNext, handleAddPlan, handlePlanConfirm,
    handleReviewPlan, handleReviewPlanConfirm, fetchStockPlans,
    handleComplete, handleBack, handleViewHistory, handleTabClick,
    toggleSection,
    previewAdjustHighestProfit, handleAdjustHighestProfit, loadAdjustPreludeConfigs,
  }
}