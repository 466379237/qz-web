import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDoTRecords } from '@/composables/useDoTRecords'
import type {
  DoTConditionOrderStatus,
  DoTDirection,
  DoTListQuery,
  DoTRecord,
  DoTStats,
  DoTStatus,
} from '@/types/doT'

/**
 * 做T 列表页逻辑（筛选 / 服务端分页 / 白名单排序 / 统计联动）
 * 为什么抽出来：页面文件只保留模板与弹窗编排，避免单组件超过 300 行。
 */

/** 默认每页 20 条，与拆解文档口径一致 */
const DEFAULT_PAGE_SIZE = 20
/** 后端限制 1-100，前端只给到 100 */
const PAGE_SIZES = [20, 50, 100]
/** 排序字段白名单（与后端 SORT_FIELD_MAP 一致，禁止传用户任意输入） */
const SORT_FIELD_MAP: Record<string, NonNullable<DoTListQuery['sortField']>> = {
  tradeDate: 'tradeDate',
  openPrice: 'openAmount',
  openAmount: 'openAmount',
  realizedProfit: 'realizedProfit',
  openTime: 'openTime',
  createdAt: 'createdAt',
}

interface DoTListFilters {
  direction: DoTDirection | ''
  status: DoTStatus | ''
  conditionOrderStatus: DoTConditionOrderStatus | ''
  stockCode: string
  dateRange: [string, string] | null
}

function emptyFilters(): DoTListFilters {
  return { direction: '', status: '', conditionOrderStatus: '', stockCode: '', dateRange: null }
}

export function useDoTListPage() {
  const route = useRoute()
  const { loadingRef, recordsRef, totalRef, loadList, loadStats, closeRecord } = useDoTRecords()

  const filters = reactive<DoTListFilters>(emptyFilters())
  const page = ref(1)
  const pageSize = ref(DEFAULT_PAGE_SIZE)
  const sortField = ref<NonNullable<DoTListQuery['sortField']>>('openTime')
  const sortOrder = ref<'asc' | 'desc'>('desc')
  const statsRef = ref<DoTStats | null>(null)
  const statsLoadingRef = ref(false)
  const selectedRows = ref<DoTRecord[]>([])

  /** 仅筛选条件（列表与统计共用，保证口径一致） */
  function buildFilterQuery(): DoTListQuery {
    const query: DoTListQuery = {}
    if (filters.direction) query.direction = filters.direction
    if (filters.status) query.status = filters.status
    if (filters.conditionOrderStatus) query.conditionOrderStatus = filters.conditionOrderStatus
    if (filters.stockCode.trim()) query.stockCode = filters.stockCode.trim()
    if (filters.dateRange?.[0]) query.dateFrom = filters.dateRange[0]
    if (filters.dateRange?.[1]) query.dateTo = filters.dateRange[1]
    return query
  }

  /** 列表查询 = 筛选 + 分页 + 排序 */
  function buildListQuery(): DoTListQuery {
    return {
      ...buildFilterQuery(),
      page: page.value,
      pageSize: pageSize.value,
      sortField: sortField.value,
      sortOrder: sortOrder.value,
    }
  }

  /** 加载列表；withStats=true 时同步刷新统计条（翻页/排序不重算统计） */
  async function loadData(withStats = true) {
    const ok = await loadList(buildListQuery())
    if (!ok) return
    if (!withStats) return
    statsLoadingRef.value = true
    try {
      statsRef.value = await loadStats(buildFilterQuery())
    } finally {
      statsLoadingRef.value = false
    }
  }

  function handleSearch() {
    page.value = 1
    loadData(true)
  }

  function handleReset() {
    Object.assign(filters, emptyFilters())
    page.value = 1
    sortField.value = 'openTime'
    sortOrder.value = 'desc'
    loadData(true)
  }

  function handlePageChange(value: number) {
    page.value = value
    loadData(false)
  }

  function handleSizeChange(value: number) {
    pageSize.value = value
    page.value = 1
    loadData(false)
  }

  /** el-table 排序事件 → 后端白名单字段；取消排序回到默认（首腿时间倒序） */
  function handleSortChange(sort: { prop: string; order: string | null }) {
    if (!sort.order) {
      sortField.value = 'openTime'
      sortOrder.value = 'desc'
    } else {
      sortField.value = SORT_FIELD_MAP[sort.prop] ?? 'openTime'
      sortOrder.value = sort.order === 'ascending' ? 'asc' : 'desc'
    }
    page.value = 1
    loadData(false)
  }

  function handleSelectionChange(rows: DoTRecord[]) {
    selectedRows.value = rows
  }

  /** 结束未完成记录（P0 仅 ABANDONED），后端限制 OPEN/PARTIAL */
  async function closeRow(record: DoTRecord) {
    try {
      await ElMessageBox.confirm(
        `确定结束「${record.stockName} ${record.stockCode}」这条做T 记录吗？结束后不可再登记第二腿。`,
        '结束做T',
        { type: 'warning', confirmButtonText: '结束', cancelButtonText: '取消' },
      )
    } catch {
      return
    }
    const detail = await closeRecord(record.id)
    if (!detail) return
    ElMessage.success('已结束该做T 记录')
    await loadData(true)
  }

  /** 首页卡片/「最近交易日」跳转：读 dateFrom/dateTo 作为日期范围*/
  function applyRouteQuery() {
    const dateFrom = typeof route.query.dateFrom === 'string' ? route.query.dateFrom : ''
    const dateTo = typeof route.query.dateTo === 'string' ? route.query.dateTo : ''
    if (dateFrom) filters.dateRange = [dateFrom, dateTo || dateFrom]
  }

  onMounted(() => {
    applyRouteQuery()
    loadData(true)
  })

  return {
    loadingRef,
    recordsRef,
    totalRef,
    statsRef,
    statsLoadingRef,
    filters,
    page,
    pageSize,
    selectedRows,
    PAGE_SIZES,
    handleSearch,
    handleReset,
    handlePageChange,
    handleSizeChange,
    handleSortChange,
    handleSelectionChange,
    closeRow,
    refresh: () => loadData(true),
    clearSelection: () => { selectedRows.value = [] },
  }
}
