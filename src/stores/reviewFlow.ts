/**
 * reviewFlow — 个人复盘跨环节共享流程 Store（拆分多路由改造）
 *
 * 背景：个人复盘页拆分为「父壳（PersonalReviewShell）+ 4 个无名子路由环节页」后，
 * 原单页组件内共享的状态（复盘详情/持股/笔记/股池数据/AI 轮询/两类检查/环节导航门禁/
 * 会话级提醒去重）需要跨环节页面存续，统一收敛到本 store：
 *
 * - 环节1（channel-confirm）：只读渠道商检查数据（零个股数据）→ 个股提醒弹窗源头不存在
 * - 环节2（individual）：本 store 提供公共数据，个股数据（行情/快照/股池表单）由
 *   usePersonalReview composable 在环节页 mount 时加载，且是唯一挂提醒汇总弹窗的页面
 * - 环节3（watchlist）/ 环节4（channel-check）：只读各自检查数据
 *
 * 轮询清理说明：useReviewAi/useReviewChecks 以 manualCleanup 模式挂入本 store
 * （store 无组件生命周期），由父壳 onUnmounted 调用 stopAllPolling 统一停止。
 */
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import router from '@/router'
import { getReviewDetail, saveHoldingReview } from '@/api/review'
import { getStockPoolByCode, updateStockPool } from '@/api/stockPool'
import { getChannelList, getChannelStocks, deleteChannelStock } from '@/api/channel'
import { sortReviewHoldingsBySuggestion } from '@/utils/reviewHoldingSort'
import { isChannelStockSource, normalizeStockSource } from '@/constants/strategyConfig'
import { useReviewAi } from '@/composables/personalReview/useReviewAi'
import { useReviewChecks } from '@/composables/personalReview/useReviewChecks'
import { useReviewEvents } from '@/composables/personalReview/useReviewEvents'
import {
  REVIEW_NOTE_TEMPLATE,
  parsePrediction,
  parseStockPlan,
  stripStructuredLines,
  isTemplateOnlyNote,
} from '@/composables/personalReview/noteParser'
import { useActiveEtfCheck } from '@/composables/personalReview/useActiveEtfCheck'
import type { ComputedRef } from 'vue'

/** 5 个子路由 path（索引即环节序号，与 reviewPhases.js 的 REVIEW_PHASES 对齐） */
const PHASE_PATHS = [
  '/reviews/personal/channel-confirm',
  '/reviews/personal/individual',
  '/reviews/personal/watchlist',
  '/reviews/personal/channel-check',
  '/reviews/personal/active-etf',
]

/* ========== 环节进度本地持久化（sessionStorage，按复盘 ID 隔离） ==========
 * 「已到达环节」与「环节3 人工确认」原先只存内存，刷新页面会整体倒退：
 * 进度条上已完成环节变灰不可回跳，环节4 还要重新确认一次。
 * 这两项属于操作进度（不是后端业务数据），先落 sessionStorage 让刷新不掉；
 * 后续如需多端一致，再迁到 reviews 表的 max_reached_phase / watchlist_confirmed_at。
 */
const PHASE_STORAGE_PREFIX = 'qz:review-phase:'

/**
 * 渠道商取消检测的「已通过环节1」会话标记（key = uuid）。
 * 为什么不用 maxReachedPhase 做门禁：realPhase 在「AI 总览完成 + 未逐股复盘」时
 * 也会把 maxReachedPhase 推到 1（用户尚未点环节1确认按钮），会导致打开环节1
 * 页面就触发取消检测，违背「通过环节1 后才检测」的触发时机。
 */
const CHANNEL_CANCEL_CHECKED_PREFIX = 'qz:review-channel-cancel-checked:'

interface PersistedPhase {
  maxReached: number
  watchlistConfirmed: boolean
}

function readPersistedPhase(id: string | number): PersistedPhase | null {
  if (!id) return null
  try {
    const raw = sessionStorage.getItem(PHASE_STORAGE_PREFIX + String(id))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedPhase>
    return {
      maxReached: Number.isFinite(Number(parsed.maxReached)) ? Number(parsed.maxReached) : -1,
      watchlistConfirmed: parsed.watchlistConfirmed === true,
    }
  } catch {
    return null
  }
}

export const useReviewFlowStore = defineStore('reviewFlow', () => {
  /* ========== 基础状态 ========== */

  /** 当前复盘 ID（uuid 优先；由父壳 watch route.query.uuid 调 initForReview 写入） */
  const reviewId = ref<string | number>('')
  /** 公共数据加载中（父壳据此渲染骨架屏；子路由环节页在加载完成后才挂载） */
  const loading = ref(true)
  /** 复盘详情 */
  const review = ref<any>(null)
  /** 个人复盘是否已完成（COMPLETED）：第5环节「主动ETF」的进入条件 */
  const reviewCompleted = computed(() => review.value?.status === 'COMPLETED')
  /** 排序后的持股列表（按渠道商分组优先 + AI 建议优先级） */
  const holdings = ref<any[]>([])
  /** 复盘笔记（key = holding.id），环节 3/4 完成复盘时兜底保存也依赖它 */
  const notesMap = ref<Record<string, string>>({})
  /** 预计明日涨跌预测值（key = holding.id） */
  const predictionMap = ref<Record<string, string>>({})
  /** 股票方案值（key = holding.id） */
  const stockPlanMap = ref<Record<string, string>>({})

  /** 每只股票的股池数据缓存（key = stockCode，含风险状态 + 策略回显字段） */
  const stockPoolDataMap = ref<Record<string, any>>({})
  /** 股池数据加载状态（环节 2 市场状态确认提醒的触发源之一，跨环节共享） */
  const stockPoolLoading = ref(false)

  /* ========== 当前股票（环节 2 切股的唯一事实源） ========== */

  /** 当前股票代码：环节 2 切股函数写入；holdings 重排后由 currentIndex 派生重定位 */
  const currentStockCode = ref('')

  /** 当前股票序号（由 currentStockCode 派生：AI 轮询合并重排后自动跟随，无需手动恢复） */
  const currentIndex = computed(() => {
    const idx = holdings.value.findIndex((h) => h?.stockCode === currentStockCode.value)
    return idx >= 0 ? idx : 0
  })

  /** 当前展示股票 */
  const currentHolding = computed(() => holdings.value[currentIndex.value] || null)

  /** 持股数量口径刷新令牌：个人复盘页「设为基数 / 忽略并设为基数」后递增，指标网格据此重载基数与做T数 */
  const shareQtyRefreshToken = ref(0)
  function bumpShareQtyRefresh() {
    shareQtyRefreshToken.value += 1
  }

  /* ========== 会话级提醒去重 Set（跨环节存续，防止环节页来回切换重复弹窗） ========== */

  const remindedKeys = new Set<string>()
  const priceBrokenPromptedCodes = new Set<string>()
  const frozenRisenPromptedCodes = new Set<string>()
  const marketStatusPromptedCodes = new Set<string>()

  /* ========== 派生状态 ========== */

  /** 复盘日期（YYYY-MM-DD，计划弹窗默认日期用） */
  const currentReviewDate = computed(() => {
    const reviewTime = (review.value as any)?.reviewTime
    if (!reviewTime) return ''
    return String(reviewTime).slice(0, 10)
  })

  /** 是否所有持股都已编辑（无 personalReviewStatus 为空的记录；可由接口数据推导，刷新可恢复） */
  const allDraft = computed(() =>
    holdings.value.length > 0
    && holdings.value.every(
      (h: any) => h.personalReviewStatus !== null && h.personalReviewStatus !== undefined,
    ),
  )

  /* ========== AI 总览与轮询域（manualCleanup：父壳卸载时统一停） ========== */

  /** 重新生成 AI 复盘中（独立于整页 loading） */
  const aiRetryLoading = ref(false)

  /** 合并服务端持股 AI 字段并重排序：currentStockCode 保持不变，currentIndex 派生自动跟随 */
  function mergeHoldingsAiFields(serverHoldings: any[] = []) {
    const byId = new Map((serverHoldings || []).map((h: any) => [h.id, h]))
    holdings.value = sortReviewHoldingsBySuggestion(
      holdings.value.map((h: any) => {
        const updated = byId.get(h.id)
        if (!updated) return h
        return { ...h, aiAnalysis: updated.aiAnalysis, aiSuggestion: updated.aiSuggestion }
      }),
    )
  }

  const {
    aiReviewResult, canPersonalReview, isAiRunning,
    aiProgress, aiProgressPercent, aiProgressText, aiFullyDone, needAiRetry,
    retryAiAnalysis, stopAiPolling,
  } = useReviewAi({
    review,
    holdings,
    reviewId: reviewId as unknown as ComputedRef<string | number>,
    aiRetryLoading,
    mergeHoldingsAiFields,
    manualCleanup: true,
  })

  /* ========== 检查项域（关注股购入检查 / 渠道商持仓检查，跨环节共享 + 轮询存续） ========== */

  const {
    watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading,
    purchaseCheckLoaded, purchaseCheckReady, purchaseCheckConfirmed,
    loadWatchlistPurchaseCheck, runWatchlistPurchaseAi,
    channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading,
    channelHoldingCheckLoaded,
    loadChannelHoldingCheck, runChannelHoldingCheckAiMethod, refreshChannelHoldingCheck,
    startCheckAiTask, maybeStartCheckPolling, stopCheckPolling, resumeCheckPollingIfNeeded,
    resetCheckState,
  } = useReviewChecks({
    reviewId: reviewId as unknown as ComputedRef<string | number>,
    canPersonalReview: canPersonalReview as unknown as ComputedRef<boolean>,
    allDraft: allDraft as unknown as ComputedRef<boolean>,
    manualCleanup: true,
  })

  /* ========== 主动ETF域（个人复盘第5环节，跨环节共享 + RUNNING 轮询存续） ========== */

  const {
    activeEtfCheck, activeEtfLoading, activeEtfLoaded, activeEtfRunning,
    loadActiveEtfCheck, rerunActiveEtfCheck, refreshActiveEtfCheck,
    stopActiveEtfPolling, resetActiveEtfState,
  } = useActiveEtfCheck({
    reviewId: reviewId as unknown as ComputedRef<string | number>,
    reviewCompleted,
    manualCleanup: true,
  })

  /* ========== 关联事件域（全量预载，AI 复盘总览关联事件区块 + 环节 2 每股卡片共用） ========== */

  const {
    eventContext, eventView, eventsLoading, eventScreening, eventScopeSaving,
    eventsByStockMap, currentStockEvents, reviewRelatedEvents,
    loadEventContext, loadEventsByStock, loadAllEvents,
    switchEventView, screenEventContext, saveEventScope, resetEventState,
    newsByStockMap, newsLoading, currentStockRecentNews, loadRecentNewsByStock,
  } = useReviewEvents({
    holdings,
    currentHolding: currentHolding as unknown as ComputedRef<any>,
    reviewId,
    reviewDate: currentReviewDate,
  })

  /* ========== 股池数据 + 渠道商自动填充 ========== */

  /** 加载所有持股的股池数据（风险状态 + 策略回显字段；表单同步由环节 2 页负责） */
  async function loadStockPoolData() {
    const codeList = holdings.value.map((h: any) => h.stockCode)
    if (codeList.length === 0) return
    stockPoolLoading.value = true
    const results = await Promise.allSettled(
      codeList.map((code: string) => getStockPoolByCode(code)),
    )
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') {
        const data = (result.value as any)?.data
        // 股票不在股池时接口返回 data 为 null，跳过该股（避免读 null.dangerLevel 崩溃）
        if (!data) return
        stockPoolDataMap.value[codeList[i]] = {
          dangerLevel: data.dangerLevel || '',
          stockStatus: data.stockStatus || '',
          marketStatus: data.marketStatus || '',
          marketStatusAck: data.marketStatusAck || '',
          tradingStrategy: data.tradingStrategy || '',
          gridTrading: data.gridTrading || '',
          gridTier: data.gridTier || '',
          gridBasePrice: data.gridBasePrice,
          gridSellQty: data.gridSellQty,
          gridBuyQty: data.gridBuyQty,
          gridFrozenQty: data.gridFrozenQty,
          gridPriceLowerLimit: data.gridPriceLowerLimit,
          gridFreezePoints: data.gridFreezePoints || '[]',
          stockLock: data.stockLock,
          amountLock: data.amountLock,
          pullbackSellPeak: data.pullbackSellPeak,
          pullbackSellCumulative: data.pullbackSellCumulative,
          bounceBuyLow: data.bounceBuyLow,
          bounceBuyCumulative: data.bounceBuyCumulative,
          stockPoolId: data.id,
          warningLine: data.warningLine,
          withdrawalLine: data.withdrawalLine,
          industry: data.industry || '',
          stockSource: data.stockSource || '',
          channelBuyRange: data.channelBuyRange || '',
          channelStopLossRange: data.channelStopLossRange || '',
          channelPosition: data.channelPosition || '',
          note: data.note || '',
          remark: data.remark || '',
          currentDrawdown: data.currentDrawdown,
          warningPrice: data.warningPrice,
          withdrawalPrice: data.withdrawalPrice,
          dkStatus: data.dkStatus || '',
          bollStatus: data.bollStatus || '',
          takeProfitPrice: data.takeProfitPrice,
          isPullbackSell: data.isPullbackSell || '',
          pullbackSellPercent: data.pullbackSellPercent,
          stopLossPrice: data.stopLossPrice,
          orderQuantity: data.orderQuantity,
          isProfit: data.isProfit ?? false,
          highestProfit: data.highestProfit != null ? Number(data.highestProfit) : 0,
          lowestProfit: data.lowestProfit != null ? Number(data.lowestProfit) : 0,
        }
      }
    })
    stockPoolLoading.value = false
  }

  /** 渠道商及其股票缓存（[{ name, source, stocks }]），切换复盘记录时清空 */
  let channelMatchCache: any[] | null = null
  /** 已告警过的渠道商名称（防止字典不匹配时反复弹 warning 刷屏） */
  const warnedChannelNames = new Set<string>()

  /** 一次性拉取全部渠道商及其股票（失败返回空数组，不阻塞复盘流程）
   *  @param force true 时丢弃缓存强制重新拉取（渠道商清单是动态的，环节1 确认后必须以最新清单为准） */
  async function loadChannelMatches(force = false) {
    if (force) channelMatchCache = null
    if (channelMatchCache) return channelMatchCache
    const list: any[] = []
    try {
      const res = await getChannelList({ page: 1, pageSize: 100 })
      const channels = res.data?.list || []
      await Promise.allSettled(channels.map(async (ch: any) => {
        try {
          const sRes = await getChannelStocks(ch.id)
          const src = normalizeStockSource(ch.name)
          // 渠道商名称映射到股票来源字典失败时：告警一次方便排查；不参与自动回填
          if (src && src === ch.name && !isChannelStockSource(src) && !warnedChannelNames.has(ch.name)) {
            warnedChannelNames.add(ch.name)
            ElMessage.warning(`渠道商「${ch.name}」未在 stock_source 字典中注册，命中的股票将无法自动回填股票来源，请检查字典或渠道商命名是否一致`)
          }
          list.push({
            name: ch.name,
            source: src,
            stocks: sRes.data || [],
          })
        } catch { /* 单个渠道商股票拉取失败，跳过 */ }
      }))
    } catch { /* 渠道商列表拉取失败，跳过自动填充 */ }
    channelMatchCache = list
    return list
  }

  /** 按股票代码在所有渠道商股票中查找匹配项；未命中返回 null */
  async function findChannelMatchByCode(stockCode: string) {
    const code = String(stockCode || '').trim()
    if (!code) return null
    const channels = await loadChannelMatches()
    for (const ch of channels) {
      const stock = ch.stocks.find((s: any) => String(s.stockCode) === code)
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

  /** 单只股票自动填充：股池记录存在且来源为空时，按渠道商命中回填（来源 + 参考区间） */
  async function autoFillChannelSource(code: string) {
    if (!code) return false
    const data = stockPoolDataMap.value[code]
    if (!data || data.stockSource) return false
    const match = await findChannelMatchByCode(code)
    if (!match) return false
    if (!isChannelStockSource(match.source)) return false
    data.stockSource = match.source
    data.channelBuyRange = match.channelBuyRange
    data.channelStopLossRange = match.channelStopLossRange
    data.channelPosition = match.channelPosition
    return true
  }

  /** 全部持股自动填充（公共数据加载后调用） */
  async function autoFillChannelSourcesForAll() {
    const codes = holdings.value.map((h: any) => h.stockCode).filter(Boolean)
    if (!codes.length) return
    await Promise.allSettled(codes.map((code: string) => autoFillChannelSource(code)))
  }

  /* ========== 渠道商股票取消检测（环节1 确认后动态联动） ========== */

  /**
   * 渠道商股票是动态的：今天在渠道商清单里、明天可能被移出（渠道商管理页/
   * 聊天工作流/环节4 确认都会删）。检测逻辑在环节1 确认后触发，也可在
   * 刷新恢复（maxReachedPhase >= 1）时重放，保证标注与来源不回退。
   */

  /** 已被取消的渠道商股票代码集合（会话级，resetForReview 清空；幂等检测依赖它跳过已处理股票） */
  const channelCancelledCodes = ref<Set<string>>(new Set())

  /**
   * 检测持有股票中的渠道商股票是否已被取消，命中则自动落库并标注：
   * 1. 强制刷新渠道商清单（绕过缓存，以确认时刻的最新清单为准）；
   * 2. 判定口径：持股来源为渠道商来源，且股票代码不在任何渠道商的股票清单中 → 被取消；
   * 3. 命中处理：updateStockPool 把 stock_source 写为 NOT_HOLDING（不再持有）并清空渠道商三字段，
   *    同步本地股池数据与 holding 标注；单只失败不阻塞其余。
   * 全程 try/catch：清单拉取失败静默跳过，不阻塞进入环节2；重复执行幂等。
   */
  async function detectCancelledChannelStocks() {
    try {
      const channels = await loadChannelMatches(true)
      if (!channels.length) return
      // 最新清单中的全部股票代码集合（任一渠道商命中即视为未取消）
      const latestCodes = new Set<string>(
        channels.flatMap((ch: any) => (ch.stocks || []).map((s: any) => String(s.stockCode))),
      )

      const cancelled: string[] = []
      for (const h of holdings.value) {
        const code = String(h?.stockCode || '')
        if (!code || channelCancelledCodes.value.has(code)) continue
        const poolData = stockPoolDataMap.value[code]
        // 归一化后判定来源（兼容历史中文值）。股池实时值优先：首次检测已把
        // stock_pool.stock_source 写为 NOT_HOLDING，review_holdings 固化值仍是
        // 旧渠道来源，不能作为判定依据（否则重放时会重复弹窗/重复落库）
        const source = normalizeStockSource(poolData?.stockSource || h.stockSource || '')

        // 回到渠道商清单（用户重新加入）：撤销取消标注，来源值由用户自行调整
        if (latestCodes.has(code)) {
          if (channelCancelledCodes.value.has(code) || h.channelCancelled) {
            channelCancelledCodes.value.delete(code)
            h.channelCancelled = false
          }
          continue
        }

        // 已被取消的两种形态：仍是渠道商来源但不在清单（首次）；来源已是 NOT_HOLDING
        // 但本次会话尚未标注（刷新重放，只恢复标注、不重复落库/弹窗）
        const isChannelSource = isChannelStockSource(source)
        const isProcessed = source === 'NOT_HOLDING'
        if (!isChannelSource && !isProcessed) continue

        channelCancelledCodes.value.add(code)
        h.channelCancelled = true

        // 仅首次取消需要落库（来源 → 不再持有，清空渠道商参考三字段，后端支持空串覆盖）
        if (isChannelSource && poolData?.stockPoolId) {
          cancelled.push(`${h.stockName || ''}(${code})`.trim())
          try {
            await updateStockPool(poolData.stockPoolId, {
              stockSource: 'NOT_HOLDING',
              channelBuyRange: '',
              channelStopLossRange: '',
              channelPosition: '',
            })
            poolData.stockSource = 'NOT_HOLDING'
            poolData.channelBuyRange = ''
            poolData.channelStopLossRange = ''
            poolData.channelPosition = ''
          } catch (error) {
            console.error('渠道商取消股票来源落库失败:', code, error)
            // 落库失败保留标注，环节2 保存策略/复盘时会以表单/股池值再次落库兜底
          }
        }
      }

      if (cancelled.length > 0) {
        ElMessage.warning(
          `检测到 ${cancelled.length} 只渠道商股票已被取消（${cancelled.join('、')}），股票来源已调整为「不再持有」`,
        )
      }
    } catch (error) {
      // 渠道商清单拉取失败：静默跳过，下次进入/刷新重放检测兜底
      console.error('渠道商股票取消检测失败:', error)
    }
  }

  /* ========== 环节导航（进度条门禁 + 路由跳转） ========== */

  /** 环节 3（关注股检查）人工确认标记：确认后才放行环节 4（纯前端态，与原行为一致刷新丢失回落） */
  const watchlistCheckConfirmed = ref(false)

  /** 数据实际所处的最新环节（-1=AI 未完成锁定；拆分后环节由路由决定，此值只作门禁基准） */
  const realPhase = computed(() => {
    if (!canPersonalReview.value) return -1
    if (reviewCompleted.value) return 4
    if (allDraft.value) return watchlistCheckConfirmed.value ? 3 : 2
    return 1
  })

  /** 历史最高到达环节（只增不减，进度条「可回跳上限」基准） */
  const maxReachedPhase = ref(-1)
  watch(realPhase, (p) => {
    if (p > maxReachedPhase.value) maxReachedPhase.value = p
  })

  /** 落盘当前环节进度（reviewId 变化时由 initForReview 恢复，避免写入到别的复盘） */
  function persistPhaseProgress() {
    const id = reviewId.value
    if (!id) return
    try {
      sessionStorage.setItem(
        PHASE_STORAGE_PREFIX + String(id),
        JSON.stringify({ maxReached: maxReachedPhase.value, watchlistConfirmed: watchlistCheckConfirmed.value }),
      )
    } catch { /* 存储异常忽略：最多退化为原有「刷新丢失」行为 */ }
  }
  watch([maxReachedPhase, watchlistCheckConfirmed], persistPhaseProgress)

  /** 进度条可点击上限（关注股检查完成待人工确认时提前放开环节 4，点击即确认放行） */
  const maxClickablePhase = computed(() => {
    if (reviewCompleted.value) return Math.max(maxReachedPhase.value, 4)
    if (canPersonalReview.value && allDraft.value && !watchlistCheckConfirmed.value) return 3
    return Math.max(maxReachedPhase.value, realPhase.value)
  })

  /**
   * 进度条每个环节下方的一行状态小字
   * 目的：让用户一眼看出「卡在哪、差什么」，而不是只看到一个灰色的圆点。
   */
  const phaseHints = computed<string[]>(() => {
    const total = holdings.value.length
    const done = holdings.value.filter((h: any) => h?.personalReviewStatus != null).length
    const etfStatus = activeEtfCheck.value?.status
    return [
      maxReachedPhase.value >= 1 ? '已确认' : '待确认渠道股',
      total ? `${done}/${total} 已填` : '待上传持股',
      purchaseCheckReady.value ? '已就绪待确认' : (isAiRunning.value ? 'AI 分析中' : '待 AI 分析'),
      channelHoldingCheckLoaded.value ? '可查看' : '未开始',
      etfStatus === 'DONE' ? '已生成' : etfStatus === 'RUNNING' ? '采集中' : etfStatus === 'FAILED' ? '生成失败' : '待生成',
    ]
  })

  /** 环节 3「确认」：检查就绪（无候选或 AI 完成）后置标记放行环节 4；未就绪提示拦截 */
  function confirmWatchlistCheckStep() {
    if (!purchaseCheckReady.value) {
      ElMessage.warning('请先完成关注股票购入检查（AI 分析）后再确认')
      return false
    }
    watchlistCheckConfirmed.value = true
    return true
  }

  /**
   * 进度条灰态环节的拦截原因（点不动时告诉用户「差什么」，而不是静默丢弃）
   * 原先 setPhase 里是 `if (index > maxClickablePhase) return`，用户点了没反应，
   * 分不清是页面坏了还是不让点。
   */
  function phaseBlockReason(index: number): string {
    if (!canPersonalReview.value) return 'AI 总览尚未完成，完成后才能切换环节'
    if (index === 4 && !reviewCompleted.value) return '请先完成个人复盘，再查看主动ETF'
    if (index >= 2 && !allDraft.value) {
      const pending = holdings.value.filter((h: any) => h?.personalReviewStatus == null).length
      return `还有 ${pending} 只股票未完成个股分析，完成后才能进入关注股检查`
    }
    if (index === 3 && !purchaseCheckReady.value) {
      return '请先在「关注股检查」完成 AI 分析并确认，再进入渠道商持仓检查'
    }
    return '当前环节暂不可进入'
  }

  /**
   * 进度条点击切换环节：门禁校验（环节 4 需环节 3 人工确认 / 禁止跳越未达环节）+ 路由跳转，
   * 并对检查数据做幂等加载；uuid 随 query 保留
   */
  function setPhase(index: number) {
    if (index === 3 && !watchlistCheckConfirmed.value) {
      if (!confirmWatchlistCheckStep()) return
    }
    if (index < 0 || index > maxClickablePhase.value) {
      ElMessage.warning(phaseBlockReason(index))
      return
    }
    const uuid = (router.currentRoute.value.query.uuid as string) || String(reviewId.value || '')
    router.push({ path: PHASE_PATHS[index], query: { uuid } })
    if (index === 2 && !purchaseCheckLoaded.value) loadWatchlistPurchaseCheck()
    if (index === 3 && !channelHoldingCheckLoaded.value) loadChannelHoldingCheck()
    if (index === 4 && !activeEtfLoaded.value) loadActiveEtfCheck()
  }

  /* ========== 环节 1（渠道商确认）：确认退出 + AI 自动链 + 渠道股增删 ========== */

  /** 自动链是否已启动（会话级幂等：防重复触发；刷新丢失后由手动按钮兜底） */
  const autoRunStarted = ref(false)

  /**
   * 检查项 AI 自动启动链（新建复盘流程）：
   * 等待个人复盘 AI 完成（确认环节期间后台跑）→ 顺序启动：关注股 AI → 渠道商 AI。
   * 挂 store 保证用户确认后跳转环节 2 页面时链继续跑（跨页存续）
   */
  async function startPostPersonalAiAutoRun() {
    if (autoRunStarted.value) return
    autoRunStarted.value = true
    if (!canPersonalReview.value) {
      if ((aiReviewResult.value as any)?.progress?.phase === 'failed') return
      await new Promise((resolve) => {
        const stop = watch(canPersonalReview, (ready) => {
          if (ready) {
            stop()
            resolve(null)
          }
        })
      })
    }
    // 严格顺序：先关注股、后渠道商（避免并发争抢 AI 配额）
    await startCheckAiTask('watchlist')
    await startCheckAiTask('channel')
  }

  /** 环节 1 确认按钮：跳转环节 2（个股复盘）+ 启动检查项 AI 自动链 */
  function exitChannelConfirm() {
    maxReachedPhase.value = Math.max(maxReachedPhase.value, 1)
    const uuid = (router.currentRoute.value.query.uuid as string) || String(reviewId.value || '')
    router.push({ path: PHASE_PATHS[1], query: { uuid } })
    // 落「已通过环节1」会话标记：刷新后 loadCommonData 据此重放取消检测
    try {
      sessionStorage.setItem(CHANNEL_CANCEL_CHECKED_PREFIX + String(reviewId.value || uuid), '1')
    } catch { /* 存储异常忽略 */ }
    startPostPersonalAiAutoRun()
    // 通过环节1 后拉取最新渠道商清单检测被取消的股票（不 await，不阻塞跳转）：
    // 命中者自动把股票来源落库为「不再持有」，环节2 页签条/总览区据此标注
    detectCancelledChannelStocks()
  }

  /** 确认环节移除渠道商股票（软删），成功后刷新候选 */
  async function removeChannelStock(channelId: number, stockId: number) {
    try {
      await deleteChannelStock(channelId, stockId)
      ElMessage.success('已移除')
      await refreshChannelHoldingCheck()
    } catch {
      /* 错误已由 request 拦截器提示 */
    }
  }

  /* ========== 兜底保存「已填写但尚未落库」的持股笔记（完成复盘前最后防线） ========== */

  /**
   * 兜底保存 notesMap 中笔记非空且非模板骨架的股票（页签切换漏存场景）；
   * 保存成功同步本地状态为 DRAFT，失败静默。环节 2 的 handleComplete 与
   * autoComplete 自动完成链共用。
   */
  async function persistPendingNotes() {
    const savedNames: string[] = []
    const pending = holdings.value.filter((h: any) => {
      if (h.personalReviewStatus === 'DRAFT' || h.personalReviewStatus === 'COMPLETED') return false
      const note = (notesMap.value[h.id] || '').trim()
      if (!note) return false
      if (isTemplateOnlyNote(note)) return false
      return true
    })
    if (pending.length === 0) return savedNames
    const results = await Promise.allSettled(
      pending.map((h: any) => saveHoldingReview(h.id, { personalNote: (notesMap.value[h.id] || '').trim() })),
    )
    results.forEach((r, i) => {
      const h = pending[i]
      if (r.status === 'fulfilled') {
        h.personalReviewStatus = 'DRAFT'
        savedNames.push(`${h.stockName}(${h.stockCode})`)
      } else {
        console.error('兜底保存未复盘笔记失败:', h?.stockCode, (r as PromiseRejectedResult).reason)
      }
    })
    if (savedNames.length > 0) {
      ElMessage.success(`已自动保存未提交的复盘笔记：${savedNames.join('、')}`)
    }
    return savedNames
  }

  /* ========== 初始化 / 重置（父壳 watch uuid 触发） ========== */

  /** 切换复盘记录时清空会话状态（避免同路由换参展示上一条数据） */
  function resetForReview() {
    currentStockCode.value = ''
    review.value = null
    holdings.value = []
    notesMap.value = {}
    predictionMap.value = {}
    stockPlanMap.value = {}
    stockPoolDataMap.value = {}
    channelMatchCache = null
    channelCancelledCodes.value = new Set()
    maxReachedPhase.value = -1
    watchlistCheckConfirmed.value = false
    autoRunStarted.value = false
    // 重置两类检查状态与轮询：切换复盘记录后允许重新触发
    resetCheckState()
    // 重置主动ETF结果与轮询：切换复盘记录后重新加载
    resetActiveEtfState()
    // 重置事件上下文与视图
    resetEventState()
    // 重置提醒去重记录：切换复盘记录后允许重新提醒
    remindedKeys.clear()
    priceBrokenPromptedCodes.clear()
    frozenRisenPromptedCodes.clear()
    marketStatusPromptedCodes.clear()
  }

  /**
   * 初始化指定复盘（父壳 watch route.query.uuid 触发；uuid 变化先 reset）：
   * 加载公共数据（详情/持股排序/笔记解析/股池/渠道自动填充/事件预载/检查预载）。
   * @param id 复盘 uuid 或数字 id
   * @param initialActivePhase 进入时所在环节（用于 maxReachedPhase 初始化，保持进度条可回跳）
   */
  async function initForReview(id: string | number, initialActivePhase = 1) {
    const changed = String(id) !== String(reviewId.value)
    if (changed) resetForReview()
    reviewId.value = id
    // 恢复本会话已到达的环节（刷新/切环节回来不倒退）
    const persisted = readPersistedPhase(id)
    if (persisted) {
      if (persisted.watchlistConfirmed) watchlistCheckConfirmed.value = true
      if (persisted.maxReached > maxReachedPhase.value) maxReachedPhase.value = persisted.maxReached
    }
    maxReachedPhase.value = Math.max(maxReachedPhase.value, initialActivePhase)
    await loadCommonData()
  }

  /** 公共数据加载（原 usePersonalReview.loadReview 的公共部分，个股数据由环节 2 页另载） */
  async function loadCommonData() {
    try {
      loading.value = true
      const res = await getReviewDetail(reviewId.value as any)
      if (res.code === 0) {
        review.value = res.data
        // 排序：按渠道商分组优先，渠道商组内按 AI 建议优先级（继续持有优先）
        holdings.value = sortReviewHoldingsBySuggestion(res.data.holdings || [])

        // 初始化笔记/预测/方案：已有笔记直接使用（解析结构化行），空笔记自动填模板
        holdings.value.forEach((h: any) => {
          if (h.id) {
            const rawNote = h.personalNote?.trim() || ''
            predictionMap.value[h.id] = parsePrediction(rawNote)
            stockPlanMap.value[h.id] = parseStockPlan(rawNote)
            notesMap.value[h.id] = stripStructuredLines(rawNote) || REVIEW_NOTE_TEMPLATE
          }
        })

        // 加载股池数据（风险状态 + 策略回显字段）
        await loadStockPoolData()
        // 股票来源为空时，对比渠道商自动填充（来源 + 调入区间/止损区间/仓位）
        await autoFillChannelSourcesForAll()

        // 渠道商股票取消检测重放：仅在「已通过环节1 确认」（会话标记存在）时，
        // 用最新清单重放检测，恢复「已取消」标注并兜底落库（幂等，已处理的股票自动跳过）。
        // 不能用 maxReachedPhase 做门禁：AI 总览完成时它也会变 1，会导致未确认就检测。
        let channelCancelChecked = false
        try {
          channelCancelChecked = sessionStorage.getItem(CHANNEL_CANCEL_CHECKED_PREFIX + String(reviewId.value)) === '1'
        } catch { /* 存储异常忽略 */ }
        if (channelCancelChecked) {
          await detectCancelledChannelStocks()
        }

        // 股票指标：仅对本次复盘「尚未开始」的持股清空（新复盘打开即空，要求当天重填）；
        // 已保存过（DRAFT/COMPLETED）的持股保留 review_holdings 已存值，
        // 避免重新进入复盘页/切回该股时把当天已填的 DK/BOLL 显示成空（用户反馈“被清空”）
        holdings.value.forEach((h: any) => {
          if (h.personalReviewStatus === 'DRAFT' || h.personalReviewStatus === 'COMPLETED') return
          h.dkStatus = null
          h.bollStatus = null
          h.skdjStatus = null
          h.macdStatus = null
        })

        // 统一事件上下文（AS_OF/LATEST + 板块范围 + 纳入/待确认/排除）
        loadEventContext({ force: true })
      } else {
        ElMessage.error(res.message || '加载复盘详情失败')
      }
    } catch (error) {
      console.error('加载复盘详情失败:', error)
      ElMessage.error('加载复盘详情失败')
    } finally {
      loading.value = false
      // 全部持股草稿完成且 AI 总览就绪时预载关注股检查
      if (allDraft.value && canPersonalReview.value) {
        loadWatchlistPurchaseCheck()
      }
      // 预载两类检查候选 + AI 运行中恢复轮询（刷新页面/渠道商确认环节均需要候选数据）
      resumeCheckPollingIfNeeded()
    }
  }

  /** 父壳卸载时停止所有轮询（store 无组件生命周期，由父壳 onUnmounted 调用） */
  function stopAllPolling() {
    stopAiPolling()
    stopCheckPolling()
    stopActiveEtfPolling()
  }

  return {
    // 基础状态
    reviewId, loading, review, holdings,
    notesMap, predictionMap, stockPlanMap,
    stockPoolDataMap, stockPoolLoading,
    currentStockCode, currentIndex, currentHolding,
    // 持股数量口径刷新令牌（个人复盘指标网格联动基数/做T数）
    shareQtyRefreshToken, bumpShareQtyRefresh,
    currentReviewDate, allDraft,
    // 提醒去重 Set（会话级，环节 2 composable 注入使用）
    remindedKeys, priceBrokenPromptedCodes, frozenRisenPromptedCodes, marketStatusPromptedCodes,
    // AI 域
    aiReviewResult, canPersonalReview, isAiRunning,
    aiProgress, aiProgressPercent, aiProgressText, aiFullyDone, needAiRetry,
    aiRetryLoading, retryAiAnalysis,
    // 检查项域
    watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading,
    purchaseCheckLoaded, purchaseCheckReady, purchaseCheckConfirmed,
    loadWatchlistPurchaseCheck, runWatchlistPurchaseAi,
    channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading,
    channelHoldingCheckLoaded,
    loadChannelHoldingCheck, runChannelHoldingCheckAiMethod, refreshChannelHoldingCheck,
    maybeStartCheckPolling, resumeCheckPollingIfNeeded,
    // 主动ETF域（第5环节）
    activeEtfCheck, activeEtfLoading, activeEtfLoaded, activeEtfRunning,
    reviewCompleted, loadActiveEtfCheck, rerunActiveEtfCheck, refreshActiveEtfCheck,
    // 事件域（统一上下文 + 视图切换 + 手动板块 + 语义筛选）
    eventContext, eventView, eventScreening, eventScopeSaving,
    eventsByStockMap, eventsLoading, currentStockEvents, reviewRelatedEvents,
    loadEventContext, loadEventsByStock, loadAllEvents,
    switchEventView, screenEventContext, saveEventScope,
    newsByStockMap, newsLoading, currentStockRecentNews, loadRecentNewsByStock,
    // 股池/渠道商自动填充
    loadStockPoolData, autoFillChannelSource,
    // 服务端持股 AI 字段合并（单股 AI 保存后重排，currentStockCode 派生自动跟随）
    mergeHoldingsAiFields,
    // 环节导航
    realPhase, maxReachedPhase, maxClickablePhase, watchlistCheckConfirmed,
    // 进度条状态小字 + 灰态拦截原因（点击无反应时给出说明）
    phaseHints, phaseBlockReason,
    confirmWatchlistCheckStep, setPhase,
    // 环节 1 确认 + 自动链
    autoRunStarted, exitChannelConfirm, removeChannelStock, startPostPersonalAiAutoRun,
    // 兜底保存笔记
    persistPendingNotes,
    // 初始化/清理
    initForReview, resetForReview, stopAllPolling,
  }
})
