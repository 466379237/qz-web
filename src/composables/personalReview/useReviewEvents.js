/**
 * 个人复盘 - 关联事件 / 近3天公告域
 * 关联事件改为统一上下文接口（AS_OF/LATEST + 板块范围 + 纳入/待确认/排除 + 排除原因）；
 * 公告资讯逻辑保持独立不变。
 */
import { ref, computed, unref } from 'vue'
import { getReviewEventContext, saveReviewEventScope, screenReviewEventContext } from '@/api/reviewEventContext'
import { getStockRecentNews } from '@/api/stockNews'

function resolveValue(value) {
  if (typeof value === 'function') return value()
  return unref(value)
}

/**
 * @param {object} deps
 * @param {import('vue').Ref} deps.holdings 全部持股列表
 * @param {import('vue').ComputedRef} deps.currentHolding 当前股票
 * @param {import('vue').Ref} deps.reviewId 当前复盘 id/uuid
 * @param {import('vue').ComputedRef} deps.reviewDate 当前复盘日期
 */
export function useReviewEvents({ holdings, currentHolding, reviewId, reviewDate }) {
  /** 复盘事件上下文快照 */
  const eventContext = ref(null)
  /** 当前视图：AS_OF 截至复盘日 / LATEST 最新进展 */
  const eventView = ref('AS_OF')
  /** 事件上下文加载/筛选状态 */
  const eventsLoading = ref(false)
  const eventScreening = ref(false)
  const eventScopeSaving = ref(false)

  /** 近3天公告/重要资讯缓存：stockCode -> StockRecentNewsResult（含 items） */
  const newsByStockMap = ref({})
  /** 近3天公告/重要资讯加载状态 */
  const newsLoading = ref(false)

  /** eventId -> included 事件 */
  const includedEventMap = computed(() => {
    const map = new Map()
    const ctx = eventContext.value
    for (const ev of (ctx?.included || [])) map.set(ev.eventId, ev)
    return map
  })

  /** 兼容旧字段：stockCode -> 该股纳入事件列表 */
  const eventsByStockMap = computed(() => {
    const map = {}
    const ctx = eventContext.value
    if (!ctx) return map
    for (const group of (ctx.byStock || [])) {
      const events = (group.eventIds || [])
        .map((id) => includedEventMap.value.get(id))
        .filter(Boolean)
      if (events.length) map[group.stockCode] = events
    }
    return map
  })

  /** 当前股票的关联事件（纳入项，来自统一上下文 byStock） */
  const currentStockEvents = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return []
    return eventsByStockMap.value[code] || []
  })

  /** 本次复盘全部关联事件（按股票分组，仅 included） */
  const reviewRelatedEvents = computed(() => {
    const result = []
    const map = eventsByStockMap.value
    for (const h of (holdings.value || [])) {
      const events = map[h.stockCode] || []
      if (!events.length) continue
      result.push({ stockCode: h.stockCode, stockName: h.stockName, events })
    }
    return result
  })

  async function loadEventContext({ force = false } = {}) {
    const id = resolveValue(reviewId)
    if (!id) {
      eventContext.value = null
      return null
    }
    if (!force && eventContext.value) return eventContext.value
    eventsLoading.value = true
    try {
      const res = await getReviewEventContext(id, eventView.value)
      eventContext.value = res.data || null
      return eventContext.value
    } catch {
      eventContext.value = null
      return null
    } finally {
      eventsLoading.value = false
    }
  }

  /** 兼容旧入口：确保上下文已加载并返回该股票纳入事件（切股不重复请求） */
  async function loadEventsByStock(stockCode, { force = false } = {}) {
    const code = String(stockCode || '').trim()
    if (!code) return []
    if (!eventContext.value || force) {
      await loadEventContext({ force })
    }
    return eventsByStockMap.value[code] || []
  }

  /** 批量加载（改为一次统一上下文请求） */
  async function loadAllEvents() {
    await loadEventContext({ force: true })
  }

  /** 切换 AS_OF / LATEST 视图 */
  async function switchEventView(view) {
    const next = view === 'LATEST' ? 'LATEST' : 'AS_OF'
    if (eventView.value === next) return
    eventView.value = next
    eventContext.value = null
    await loadEventContext({ force: true })
  }

  /** 重新执行一次批量 AI 语义筛选 */
  async function screenEventContext() {
    const id = resolveValue(reviewId)
    if (!id) return null
    eventScreening.value = true
    try {
      const res = await screenReviewEventContext(id, eventView.value)
      eventContext.value = res.data || null
      return eventContext.value
    } catch {
      return null
    } finally {
      eventScreening.value = false
    }
  }

  /** 保存手动板块范围并重新筛选 */
  async function saveEventScope(manualSectors) {
    const id = resolveValue(reviewId)
    if (!id) return null
    eventScopeSaving.value = true
    try {
      const saved = await saveReviewEventScope(id, manualSectors)
      if (saved?.data?.context) eventContext.value = saved.data.context
      return await screenEventContext()
    } catch {
      return null
    } finally {
      eventScopeSaving.value = false
    }
  }

  /** 切换复盘记录时重置事件状态 */
  function resetEventState() {
    eventContext.value = null
    eventView.value = 'AS_OF'
    eventsLoading.value = false
    eventScreening.value = false
    eventScopeSaving.value = false
  }

  /** 当前股票近3天公告/重要资讯列表 */
  const currentStockRecentNews = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return []
    return newsByStockMap.value[code]?.items || []
  })

  /**
   * 加载某只股票近3天公告/重要资讯（妙想搜索），缓存命中则直接返回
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
      newsByStockMap.value = { ...newsByStockMap.value, [code]: { items: [] } }
      return { items: [] }
    } finally {
      newsLoading.value = false
    }
  }

  return {
    eventContext, eventView, eventsLoading, eventScreening, eventScopeSaving,
    eventsByStockMap, currentStockEvents, reviewRelatedEvents,
    loadEventContext, loadEventsByStock, loadAllEvents,
    switchEventView, screenEventContext, saveEventScope, resetEventState,
    newsByStockMap, newsLoading, currentStockRecentNews, loadRecentNewsByStock,
  }
}
