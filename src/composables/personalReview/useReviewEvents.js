/**
 * 个人复盘 - 关联事件 / 近3天公告域
 * 从 usePersonalReview.js 抽离（拆分计划步骤 2）：
 * 每股「关联事件」卡片与「公告资讯」缓存加载逻辑，彼此独立、无轮询。
 */
import { ref, computed } from 'vue'
import { getEventsByStock } from '@/api/investmentEvent'
import { getStockRecentNews } from '@/api/stockNews'

/**
 * @param {object} deps
 * @param {import('vue').Ref} deps.holdings 全部持股列表
 * @param {import('vue').ComputedRef} deps.currentHolding 当前股票
 */
export function useReviewEvents({ holdings, currentHolding }) {
  /** 关联事件缓存：stockCode -> 关联事件列表（个人复盘每股卡片 + 总览区展示） */
  const eventsByStockMap = ref({})
  /** 关联事件加载状态 */
  const eventsLoading = ref(false)

  /** 近3天公告/重要资讯缓存：stockCode -> StockRecentNewsResult（含 items） */
  const newsByStockMap = ref({})
  /** 近3天公告/重要资讯加载状态 */
  const newsLoading = ref(false)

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

  return {
    eventsByStockMap, eventsLoading, currentStockEvents, reviewRelatedEvents,
    loadEventsByStock, loadAllEvents,
    newsByStockMap, newsLoading, currentStockRecentNews, loadRecentNewsByStock,
  }
}
