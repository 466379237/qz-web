import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { batchDeleteDoTEntries, getDoTEntries, getDoTStats } from '@/api/doT'
import { useDoTRecords } from '@/composables/useDoTRecords'
import { doTErrorMessage } from '@/utils/doT'
import type { DoTBatchDeleteItem, DoTEntry, DoTEntryQuery, DoTStats } from '@/types/doT'

/**
 * 统一列表的分页/排序/统计/选择逻辑（index.vue 只接线）
 *
 * 关键口径：
 *   - 列表走 /do-t/entries（服务端分页，两类归并后再分页）；
 *   - 统计走 /do-t/stats，且**剔除 entryType/status**（统计条始终展示两类合计），
 *     其余筛选（日期/代码/关键词/条件单）与列表共用，保证口径一致；
 *   - 批量条件单只允许勾选 RECORD 行（WATCH 行由表格 selectable 禁用）。
 */

export const ENTRY_PAGE_SIZES = [20, 50, 100]
const DEFAULT_PAGE_SIZE = 20

const SORT_FIELDS: NonNullable<DoTEntryQuery['sortField']>[] = ['updatedAt', 'stockCode', 'status', 'openPrice']

export function useDoTEntryList(
  buildFilterQuery: () => DoTEntryQuery,
  resetFilters: () => void,
) {
  const { closeRecord } = useDoTRecords()

  const loadingRef = ref(false)
  const entriesRef = ref<DoTEntry[]>([])
  const totalRef = ref(0)
  const statsRef = ref<DoTStats | null>(null)
  const statsLoadingRef = ref(false)
  const page = ref(1)
  const pageSize = ref(DEFAULT_PAGE_SIZE)
  const sortField = ref<NonNullable<DoTEntryQuery['sortField']>>('updatedAt')
  const sortOrder = ref<'asc' | 'desc'>('desc')
  const selectedRows = ref<DoTEntry[]>([])
  const tableRef = ref<{ clearSelection: () => void } | null>(null)

  /** 列表查询 = 筛选 + 分页 + 排序 */
  function buildListQuery(): DoTEntryQuery {
    return {
      ...buildFilterQuery(),
      page: page.value,
      pageSize: pageSize.value,
      sortField: sortField.value,
      sortOrder: sortOrder.value,
    }
  }

  /** 统计查询：去掉类型/状态/分页/排序（统计条始终两类合计） */
  function buildStatsQuery(): DoTEntryQuery {
    const query = { ...buildFilterQuery() }
    delete query.entryType
    delete query.status
    delete query.sortField
    delete query.sortOrder
    delete query.page
    delete query.pageSize
    return query
  }

  async function loadEntries(): Promise<boolean> {
    loadingRef.value = true
    try {
      const res = await getDoTEntries(buildListQuery())
      if (res.code !== 0) {
        entriesRef.value = []
        ElMessage.error(doTErrorMessage(res.code, res.message))
        return false
      }
      entriesRef.value = res.data?.list ?? []
      totalRef.value = res.data?.total ?? 0
      return true
    } catch {
      entriesRef.value = []
      ElMessage.error('网络异常，列表加载失败')
      return false
    } finally {
      loadingRef.value = false
    }
  }

  async function loadStats(): Promise<void> {
    statsLoadingRef.value = true
    try {
      const res = await getDoTStats(buildStatsQuery())
      statsRef.value = res.code === 0 ? (res.data ?? null) : null
    } catch {
      statsRef.value = null
    } finally {
      statsLoadingRef.value = false
    }
  }

  /** 加载列表；withStats=true 时同步刷新统计（翻页/排序不重算统计） */
  async function loadData(withStats = true): Promise<void> {
    const ok = await loadEntries()
    if (!ok || !withStats) return
    await loadStats()
  }

  function clearSelection(): void {
    selectedRows.value = []
    tableRef.value?.clearSelection()
  }

  function handleSearch(): void {
    page.value = 1
    clearSelection()
    void loadData(true)
  }

  function handleReset(): void {
    resetFilters()
    page.value = 1
    sortField.value = 'updatedAt'
    sortOrder.value = 'desc'
    clearSelection()
    void loadData(true)
  }

  function handlePageChange(value: number): void {
    page.value = value
    clearSelection()
    void loadData(false)
  }

  function handleSizeChange(value: number): void {
    pageSize.value = value
    page.value = 1
    clearSelection()
    void loadData(false)
  }

  /** el-table 排序事件 → 后端白名单字段；取消排序回到「最近活动倒序」 */
  function handleSortChange(sort: { prop: string; order: string | null }): void {
    if (!sort.order) {
      sortField.value = 'updatedAt'
      sortOrder.value = 'desc'
    } else {
      sortField.value = SORT_FIELDS.includes(sort.prop as any) ? (sort.prop as any) : 'updatedAt'
      sortOrder.value = sort.order === 'ascending' ? 'asc' : 'desc'
    }
    page.value = 1
    clearSelection()
    void loadData(false)
  }

  /**
   * 树形勾选联动：父行勾选 = 其下全部子行。
   * 批量删除/条件单只认真实子行 id（父行 id 只是代表笔，直接用会与子行重复计数）。
   */
  function handleSelectionChange(rows: DoTEntry[]): void {
    const flat: DoTEntry[] = []
    const seen = new Set<string>()
    for (const row of rows) {
      const targets = row.isGroup ? (row.children ?? []) : [row]
      for (const item of targets) {
        const key = `${item.entryType}:${item.id}`
        if (seen.has(key)) continue
        seen.add(key)
        flat.push(item)
      }
    }
    selectedRows.value = flat
  }

  /** 结束未平仓记录（后端仅允许 OPEN/PARTIAL）；入参只需 id/名称/代码（详情弹窗也可复用） */
  async function closeRow(row: { id: number; stockCode: string; stockName: string }): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `确定结束「${row.stockName} ${row.stockCode}」这条做T 记录吗？结束后不可再登记第二腿。`,
        '结束做T',
        { type: 'warning', confirmButtonText: '结束', cancelButtonText: '取消' },
      )
    } catch {
      return
    }
    const detail = await closeRecord(row.id)
    if (!detail) return
    ElMessage.success('已结束该做T 记录')
    await loadData(true)
  }

  /**
   * 批量删除（两类混合）
   * 状态规则：允许删除 OPEN/PARTIAL 记录，但确认框额外提示「删除后不再出现在待办」；
   * 监听（含过期）直接可删。整批事务：任一缺失则整批回滚，前端展示 missingIds。
   */
  async function removeRows(rows: DoTEntry[]): Promise<boolean> {
    if (rows.length === 0) {
      ElMessage.warning('请先勾选要删除的行')
      return false
    }
    if (rows.length > 100) {
      ElMessage.warning('单次最多删除 100 条')
      return false
    }
    const recordCount = rows.filter((row) => row.entryType === 'RECORD').length
    const watchCount = rows.length - recordCount
    const pendingCount = rows.filter((row) => row.entryType === 'RECORD'
      && (row.status === 'PENDING_BUY' || row.status === 'PENDING_SELL')).length
    const lines = [
      `确定删除选中的 ${rows.length} 条吗？`,
      `其中：做T记录 ${recordCount} 条 / 监听股票 ${watchCount} 条。`,
      '删除后不可在列表查看，历史数据保留软删标记（成交明细与条件单流水保留）。',
    ]
    if (pendingCount > 0) {
      lines.push(`注意：其中 ${pendingCount} 条待回买/待回卖的记录删除后将不再出现在待办。`)
    }
    try {
      await ElMessageBox.confirm(lines.join('<br/>'), '批量删除', {
        type: 'warning',
        dangerouslyUseHTMLString: true,
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
      })
    } catch {
      return false
    }

    const items: DoTBatchDeleteItem[] = rows.map((row) => ({ entryType: row.entryType, id: row.id }))
    try {
      const res = await batchDeleteDoTEntries(items)
      if (res.code !== 0) {
        // 整批回滚：details.missingIds 与条件单批量标记同风格（[{entryType,id}]）
        const rawMissing = (res as any)?.data?.missingIds
        const missing = Array.isArray(rawMissing) ? rawMissing as DoTBatchDeleteItem[] : []
        const detail = missing.length > 0
          ? `（缺失/无权限：${missing.map((item) => `${item.entryType}:${item.id}`).join('、')}）`
          : ''
        ElMessage.error(`${doTErrorMessage(res.code, res.message)}${detail}整批未删除`)
        return false
      }
      const deleted = res.data
      ElMessage.success(
        `已删除 ${deleted?.total ?? rows.length} 条（做T记录 ${deleted?.deleted.records ?? 0} / 监听股票 ${deleted?.deleted.watches ?? 0}）`,
      )
      clearSelection()
      await loadData(true)
      return true
    } catch {
      ElMessage.error('网络异常，批量删除失败')
      return false
    }
  }

  return {
    loadingRef,
    entriesRef,
    totalRef,
    statsRef,
    statsLoadingRef,
    page,
    pageSize,
    selectedRows,
    tableRef,
    ENTRY_PAGE_SIZES,
    loadData,
    clearSelection,
    handleSearch,
    handleReset,
    handlePageChange,
    handleSizeChange,
    handleSortChange,
    handleSelectionChange,
    closeRow,
    removeRows,
  }
}
