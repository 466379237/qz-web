import { computed, onActivated, onDeactivated, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { addStocksToEmFavorites, deleteWatchlist, getWatchlist } from '@/api/watchlist'
import { deleteDoTWatch, getDoTWatchlist } from '@/api/doT'
import type { ColumnConfig } from '@/components/base'
import type { WatchlistItem, StockQuoteSnapshot } from '@/types'
import type { DoTMonitorDuration, DoTQuoteReason, DoTWatchItem } from '@/types/doT'

/**
 * 关注股票页：关注列表 + 非做T监听股票 的合并列表逻辑
 *
 * 为什么抽出来：页面同时要维护两类数据源、类型筛选、两套行操作与 30s 静默刷新，
 * 放页面会超过单文件 300 行规范；页面只保留模板接线。
 *
 * 口径：
 *   - 监听行只取 `hasActiveRecord=false` 的（有未完成做T记录的监听留在「日内做T」页）；
 *   - 两类数据都带 withQuote=1 行情，展示口径与做T页一致；
 *   - 合并表按加入时间倒序，客户端筛选 + 客户端分页。
 */

export type InvestmentStockRowType = 'WATCHLIST' | 'DOT_WATCH'

export interface InvestmentStockRow {
  key: string
  rowType: InvestmentStockRowType
  id: number
  stockCode: string
  stockName: string
  createdAt: string
  /** 关注行 */
  watchStatus?: string
  watchLevel?: string | null
  watchScore?: number | null
  /** 关注标识：STOP_LOSS_BREAK=止损破位 */
  watchTag?: string | null
  aiSummary?: string | null
  assessmentMet?: Array<{ value: string; label: string }>
  /** 监听行 */
  monitorStatus?: 'ACTIVE' | 'EXPIRED'
  monitorDuration?: DoTMonitorDuration
  monitorEndAt?: string
  remainingText?: string
  targetPrice?: number | null
  note?: string | null
  /** 实时行情（两类行都有） */
  quote?: StockQuoteSnapshot
  /** 原始对象（操作时使用） */
  watchlist?: WatchlistItem
  dotWatch?: DoTWatchItem
}

interface Filters {
  rowType: 'ALL' | InvestmentStockRowType | ''
  stockCode: string
  stockName: string
  status: string
  watchLevel: string
  monitorStatus: '' | 'ACTIVE' | 'EXPIRED'
}

/** 静默刷新间隔：关注股票页需要动态展示股价与趋势 */
const QUOTE_REFRESH_MS = 30_000

/** 时间字符串 → 毫秒时间戳（兼容 ISO 与空格分隔格式；非法值排最后） */
function timeOf(value: string): number {
  if (!value) return 0
  const t = new Date(value.replace(' ', 'T')).getTime()
  return Number.isNaN(t) ? 0 : t
}

export function useInvestmentStocks() {
  const route = useRoute()
  const router = useRouter()

  const loading = ref(false)
  const addingEm = ref(false)
  const watchlistRef = ref<WatchlistItem[]>([])
  const dotWatchRef = ref<DoTWatchItem[]>([])
  const watchTotalRef = ref(0)
  const watchMaxRef = ref(0)
  const watchExpiredRef = ref(0)

  const page = ref(1)
  const pageSize = ref(10)
  const selectedRows = ref<InvestmentStockRow[]>([])
  const tableRef = ref<{ clearSelection?: () => void } | null>(null)

  const filters = reactive<Filters>({
    rowType: 'ALL',
    stockCode: '',
    stockName: '',
    status: '',
    watchLevel: '',
    monitorStatus: '',
  })

  const columns: ColumnConfig[] = [
    { prop: 'stockName', label: '股票', minWidth: 150 },
    { prop: 'rowType', label: '类型', width: 80 },
    { prop: 'status', label: '状态', width: 110 },
    { prop: 'watchTag', label: '标识', width: 100 },
    { prop: 'quote', label: '实时行情', minWidth: 170 },
    { prop: 'watchLevel', label: '关注级别', width: 100 },
    { prop: 'watchScore', label: '积分', width: 70 },
    { prop: 'aiSummary', label: 'AI摘要', minWidth: 200 },
    { prop: 'assessmentMet', label: '关注/持有原因', minWidth: 180 },
    { prop: 'monitor', label: '监听时段', width: 170 },
    { prop: 'targetPrice', label: '目标买入价', width: 110 },
    { prop: 'note', label: '备注', minWidth: 120 },
    { prop: 'createdAt', label: '加入时间', width: 170 },
  ]

  /** 监听名单用量提示（有效 n/max，过期不占额度） */
  const watchSummaryText = computed(() => {
    if (!watchMaxRef.value) return ''
    const expired = watchExpiredRef.value > 0 ? `，已过期 ${watchExpiredRef.value}` : ''
    return `监听 ${watchTotalRef.value}/${watchMaxRef.value}${expired}`
  })

  /** 关注行 → 合并行 */
  function toWatchlistRow(item: WatchlistItem): InvestmentStockRow {
    return {
      key: `wl-${item.id}`,
      rowType: 'WATCHLIST',
      id: item.id,
      stockCode: item.stockCode,
      stockName: item.stockName,
      createdAt: item.createdAt,
      watchStatus: item.status,
      watchLevel: item.watchLevel ?? null,
      watchScore: item.watchScore ?? null,
      watchTag: item.watchTag ?? null,
      aiSummary: item.aiSummary ?? null,
      assessmentMet: item.assessmentMet,
      quote: {
        currentPrice: item.currentPrice ?? null,
        priceDirection: item.priceDirection ?? null,
        changePct: item.changePct ?? null,
        divergence: item.divergence ?? null,
        quoteReason: (item.quoteReason as DoTQuoteReason | null) ?? 'not_applicable',
        quoteTime: item.quoteTime ?? null,
      },
      watchlist: item,
    }
  }

  /** 监听行 → 合并行（调用方已过滤掉做T中的监听） */
  function toDotWatchRow(item: DoTWatchItem): InvestmentStockRow {
    return {
      key: `dot-${item.id}`,
      rowType: 'DOT_WATCH',
      id: item.id,
      stockCode: item.stockCode,
      stockName: item.stockName,
      createdAt: item.createdAt ?? item.updatedAt ?? '',
      monitorStatus: item.status,
      monitorDuration: item.monitorDuration,
      monitorEndAt: item.monitorEndAt,
      remainingText: item.remainingText,
      targetPrice: item.targetPrice,
      note: item.note,
      quote: {
        currentPrice: item.currentPrice ?? null,
        priceDirection: item.priceDirection ?? null,
        changePct: item.changePct ?? null,
        divergence: item.divergence ?? null,
        quoteReason: item.quoteReason ?? 'not_applicable',
        quoteTime: item.quoteTime ?? null,
      },
      dotWatch: item,
    }
  }

  /** 两类行合并：按加入时间倒序（兼容 ISO 与 `YYYY-MM-DD HH:mm:ss` 两种后端格式） */
  const mergedList = computed<InvestmentStockRow[]>(() => [
    ...watchlistRef.value.map(toWatchlistRow),
    ...dotWatchRef.value.map(toDotWatchRow),
  ].sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt)))

  /** 客户端筛选：类型 + 代码/名称 + 关注状态/级别 + 监听状态 */
  const filteredList = computed(() => {
    const code = filters.stockCode.trim().toLowerCase()
    const name = filters.stockName.trim().toLowerCase()
    return mergedList.value.filter((item) => {
      if (filters.rowType && filters.rowType !== 'ALL' && item.rowType !== filters.rowType) return false
      if (code && !String(item.stockCode || '').toLowerCase().includes(code)) return false
      if (name && !String(item.stockName || '').toLowerCase().includes(name)) return false
      if (filters.status && (item.rowType !== 'WATCHLIST' || item.watchStatus !== filters.status)) return false
      if (filters.watchLevel && (item.rowType !== 'WATCHLIST' || item.watchLevel !== filters.watchLevel)) return false
      if (filters.monitorStatus && (item.rowType !== 'DOT_WATCH' || item.monitorStatus !== filters.monitorStatus)) return false
      return true
    })
  })

  const pagedList = computed(() => {
    const start = (page.value - 1) * pageSize.value
    return filteredList.value.slice(start, start + pageSize.value)
  })

  /** 拉取两类数据；silent=true 时不显示 loading（供 30s 静默刷新） */
  async function fetchList(options: { silent?: boolean } = {}): Promise<void> {
    if (!options.silent) loading.value = true
    try {
      const [watchRes, dotRes] = await Promise.allSettled([
        getWatchlist({ withQuote: 1 }),
        getDoTWatchlist('all', true),
      ])

      watchlistRef.value = watchRes.status === 'fulfilled' && Array.isArray(watchRes.value.data)
        ? watchRes.value.data
        : []

      if (dotRes.status === 'fulfilled' && dotRes.value.code === 0 && dotRes.value.data) {
        const data = dotRes.value.data
        dotWatchRef.value = (data.list ?? []).filter((item) => !item.hasActiveRecord)
        watchTotalRef.value = data.total ?? 0
        watchMaxRef.value = data.max ?? 0
        watchExpiredRef.value = data.expiredCount ?? 0
      } else {
        dotWatchRef.value = []
        watchTotalRef.value = 0
        watchMaxRef.value = 0
        watchExpiredRef.value = 0
      }

      // 数据变少（如移除监听 / 静默刷新后）时把页码收敛到最后一页，避免停在空页
      const maxPage = Math.max(1, Math.ceil(filteredList.value.length / pageSize.value))
      if (page.value > maxPage) page.value = maxPage
    } finally {
      if (!options.silent) loading.value = false
    }
  }

  /* ---------- 30s 静默刷新：页面可见时动态更新股价与趋势 ---------- */
  let refreshTimer: ReturnType<typeof setInterval> | null = null

  function startQuoteRefresh(): void {
    if (refreshTimer) return
    refreshTimer = setInterval(() => {
      // 有勾选时跳过静默刷新，避免表格重渲染把用户的勾选清掉
      if (document.visibilityState === 'visible' && selectedRows.value.length === 0) {
        void fetchList({ silent: true })
      }
    }, QUOTE_REFRESH_MS)
  }

  function stopQuoteRefresh(): void {
    if (!refreshTimer) return
    clearInterval(refreshTimer)
    refreshTimer = null
  }

  /* ---------- 筛选/分页/勾选 ---------- */
  function handleSearch(): void {
    page.value = 1
  }

  function handleReset(): void {
    filters.rowType = 'ALL'
    filters.stockCode = ''
    filters.stockName = ''
    filters.status = ''
    filters.watchLevel = ''
    filters.monitorStatus = ''
    page.value = 1
  }

  function handleSizeChange(size: number): void {
    pageSize.value = size
    page.value = 1
  }

  function handleSelectionChange(rows: InvestmentStockRow[]): void {
    selectedRows.value = rows
  }

  /* ---------- 关注行删除 ---------- */
  const deleteDialogVisible = ref(false)
  const deleteTarget = ref<InvestmentStockRow | null>(null)
  const deleteMessage = computed(() => {
    const row = deleteTarget.value
    if (!row) return '确认删除该关注股票？'
    return `确认删除关注「${row.stockName}（${row.stockCode}）」？`
  })

  function handleDeleteWatchlist(row: InvestmentStockRow): void {
    deleteTarget.value = row
    deleteDialogVisible.value = true
  }

  async function handleDeleteConfirm(): Promise<void> {
    const row = deleteTarget.value
    if (!row) return
    try {
      await deleteWatchlist(row.id)
      ElMessage.success('已删除')
      await fetchList()
    } catch {
      /* 拦截器已提示 */
    } finally {
      deleteDialogVisible.value = false
      deleteTarget.value = null
    }
  }

  /* ---------- 监听行新增/编辑/续期/移除 ---------- */
  const watchDialogVisible = ref(false)
  const watchItem = ref<DoTWatchItem | null>(null)
  const watchRenew = ref(false)

  function openWatchAdd(): void {
    watchItem.value = null
    watchRenew.value = false
    watchDialogVisible.value = true
  }

  function openWatchEdit(row: InvestmentStockRow): void {
    if (!row.dotWatch) return
    watchItem.value = row.dotWatch
    watchRenew.value = false
    watchDialogVisible.value = true
  }

  function openWatchRenew(row: InvestmentStockRow): void {
    if (!row.dotWatch) return
    watchItem.value = row.dotWatch
    watchRenew.value = true
    watchDialogVisible.value = true
  }

  function handleWatchSuccess(): void {
    void fetchList()
  }

  const removeDialogVisible = ref(false)
  const removeTarget = ref<InvestmentStockRow | null>(null)
  const removeMessage = computed(() => {
    const row = removeTarget.value
    if (!row) return '确认移除该监听股票？'
    return `确定从监听名单中移除「${row.stockName || row.stockCode}」吗？`
  })

  function handleRemoveWatch(row: InvestmentStockRow): void {
    removeTarget.value = row
    removeDialogVisible.value = true
  }

  async function handleRemoveWatchConfirm(): Promise<void> {
    const row = removeTarget.value
    if (!row) return
    try {
      const res = await deleteDoTWatch(row.id)
      if (res.code !== 0) {
        ElMessage.error(res.message || '移除监听失败')
        return
      }
      ElMessage.success('已移除监听股票')
      await fetchList()
    } catch {
      /* 拦截器已提示 */
    } finally {
      removeDialogVisible.value = false
      removeTarget.value = null
    }
  }

  /* ---------- 批量添加东方财富自选（仅关注行可勾选） ---------- */
  async function handleAddToEmFavorites(): Promise<void> {
    const stocks = selectedRows.value
      .filter((row) => row.rowType === 'WATCHLIST')
      .map((row) => ({ code: row.stockCode, name: row.stockName || '' }))
    if (!stocks.length) return
    addingEm.value = true
    try {
      const res = await addStocksToEmFavorites(stocks)
      const data = res.data
      if (data.failCount === 0) {
        ElMessage.success(`已将 ${data.total} 只股票添加到东方财富自选`)
      } else {
        // 部分失败：汇总失败股票及原因提示（最多展示前 3 只，避免提示过长）
        const failedNames = data.results
          .filter((item) => !item.success)
          .map((item) => `${item.name || item.code}：${item.message}`)
        ElMessage.warning(`成功 ${data.successCount} 只，失败 ${data.failCount} 只` + (failedNames.length ? `：${failedNames.slice(0, 3).join('；')}` : ''))
      }
    } catch {
      /* 拦截器已提示 */
    } finally {
      addingEm.value = false
      tableRef.value?.clearSelection?.()
      selectedRows.value = []
    }
  }

  /** 监听提醒跳转：?rowType=DOT_WATCH&stockCode=xxx 定位到对应监听行 */
  function applyRouteQuery(): void {
    const rowType = route.query.rowType === 'DOT_WATCH' ? 'DOT_WATCH' : ''
    const stockCode = typeof route.query.stockCode === 'string' ? route.query.stockCode.trim() : ''
    if (rowType) filters.rowType = rowType
    if (stockCode) filters.stockCode = stockCode
    if (!rowType && !stockCode) return
    const query = { ...route.query }
    delete query.rowType
    delete query.stockCode
    void router.replace({ path: route.path, query })
  }

  onMounted(() => {
    applyRouteQuery()
    void fetchList()
    startQuoteRefresh()
  })

  // keep-alive 页面失活时停止刷新，重新激活时恢复并静默拉一次最新行情
  onActivated(() => {
    if (refreshTimer) return
    startQuoteRefresh()
    void fetchList({ silent: true })
  })
  onDeactivated(stopQuoteRefresh)

  onUnmounted(stopQuoteRefresh)

  // 页面已缓存时，提醒跳转的 query 变化也要重新定位（applyRouteQuery 内部会清掉 query）
  watch(
    () => [route.query.rowType, route.query.stockCode],
    () => applyRouteQuery(),
  )

  return {
    loading,
    addingEm,
    filters,
    columns,
    page,
    pageSize,
    selectedRows,
    tableRef,
    pagedList,
    filteredList,
    watchSummaryText,
    fetchList,
    handleSearch,
    handleReset,
    handleSizeChange,
    handleSelectionChange,
    deleteDialogVisible,
    deleteMessage,
    handleDeleteWatchlist,
    handleDeleteConfirm,
    watchDialogVisible,
    watchItem,
    watchRenew,
    openWatchAdd,
    openWatchEdit,
    openWatchRenew,
    handleWatchSuccess,
    removeDialogVisible,
    removeMessage,
    handleRemoveWatch,
    handleRemoveWatchConfirm,
    handleAddToEmFavorites,
  }
}
