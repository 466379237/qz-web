import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { batchDeleteDoTEntries, getDoTEntries } from '@/api/doT'
import { useDoTRecords } from '@/composables/useDoTRecords'
import { doTErrorMessage, isTradingSession } from '@/utils/doT'
import type { DoTBatchDeleteItem, DoTEntry, DoTEntryQuery } from '@/types/doT'

/**
 * 统一列表的分页/统计/选择逻辑（index.vue 只接线）
 *
 * 关键口径：
 *   - 列表走 /do-t/entries（服务端分页，两类归并后再分页）；
 *   - 统计汇总条已下线，本页不再请求 /do-t/stats；
 *   - 批量条件单只允许勾选 RECORD 行（WATCH 行由表格 selectable 禁用）。
 */

export const ENTRY_PAGE_SIZES = [20, 50, 100]
const DEFAULT_PAGE_SIZE = 20
/** 自动静默刷新间隔（仅交易时段生效） */
const AUTO_REFRESH_MS = 30_000

export function useDoTEntryList(
  buildFilterQuery: () => DoTEntryQuery,
  resetFilters: () => void,
) {
  const { closeRecord } = useDoTRecords()

  const loadingRef = ref(false)
  const entriesRef = ref<DoTEntry[]>([])
  const totalRef = ref(0)
  const page = ref(1)
  const pageSize = ref(DEFAULT_PAGE_SIZE)
  const selectedRows = ref<DoTEntry[]>([])
  const tableRef = ref<{ clearSelection: () => void } | null>(null)

  /** 列表查询 = 筛选 + 分页 + 排序（无列排序，固定最近活动倒序，与后端默认一致） */
  function buildListQuery(): DoTEntryQuery {
    return {
      ...buildFilterQuery(),
      page: page.value,
      pageSize: pageSize.value,
      sortField: 'updatedAt',
      sortOrder: 'desc',
    }
  }

  /** 请求序号：只接受最后一次请求的响应，避免静默刷新覆盖用户刚触发的新筛选结果 */
  let entriesSeq = 0

  async function loadEntries(silent = false): Promise<boolean> {
    const seq = ++entriesSeq
    if (!silent) loadingRef.value = true
    try {
      const res = await getDoTEntries(buildListQuery())
      if (seq !== entriesSeq) return false
      if (res.code !== 0) {
        // 静默刷新失败保留上一帧数据，避免交易时段网络抖动导致列表被清空
        if (!silent) {
          entriesRef.value = []
          ElMessage.error(doTErrorMessage(res.code, res.message))
        }
        return false
      }
      entriesRef.value = res.data?.list ?? []
      totalRef.value = res.data?.total ?? 0
      return true
    } catch {
      if (seq === entriesSeq && !silent) {
        entriesRef.value = []
        ElMessage.error('网络异常，列表加载失败')
      }
      return false
    } finally {
      if (!silent && seq === entriesSeq) loadingRef.value = false
    }
  }

  /** 加载数据：silent=true 用于自动轮询，不显示 loading、失败不清空数据 */
  function loadData(silent = false): Promise<boolean> {
    return loadEntries(silent)
  }

  function clearSelection(): void {
    selectedRows.value = []
    tableRef.value?.clearSelection()
  }

  function handleSearch(): void {
    page.value = 1
    clearSelection()
    void loadData()
  }

  function handleReset(): void {
    resetFilters()
    page.value = 1
    clearSelection()
    void loadData()
  }

  function handlePageChange(value: number): void {
    page.value = value
    clearSelection()
    void loadData()
  }

  function handleSizeChange(value: number): void {
    pageSize.value = value
    page.value = 1
    clearSelection()
    void loadData()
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
      await loadData()
      return true
    } catch {
      ElMessage.error('网络异常，批量删除失败')
      return false
    }
  }

  /* ---------- 自动静默轮询（交易时段 + 页面可见 + 无勾选 + 无弹窗） ---------- */
  let autoTimer: ReturnType<typeof setInterval> | null = null
  let silentRunning = false
  const autoPausedRef = ref(false)

  /** 页面在弹窗/抽屉打开时调用，暂停自动轮询，避免表格在遮罩下重渲染 */
  function setAutoRefreshPaused(paused: boolean): void {
    autoPausedRef.value = paused
  }

  /** 静默刷新一轮：不显示 loading，失败保留旧数据 */
  async function refreshSilently(): Promise<void> {
    if (silentRunning || loadingRef.value) return
    silentRunning = true
    try {
      await loadData(true)
    } finally {
      silentRunning = false
    }
  }

  function startAutoRefresh(): void {
    if (autoTimer) return
    autoTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      if (autoPausedRef.value || selectedRows.value.length > 0) return
      if (!isTradingSession()) return
      void refreshSilently()
    }, AUTO_REFRESH_MS)
  }

  function stopAutoRefresh(): void {
    if (!autoTimer) return
    clearInterval(autoTimer)
    autoTimer = null
  }

  return {
    loadingRef,
    entriesRef,
    totalRef,
    page,
    pageSize,
    selectedRows,
    tableRef,
    ENTRY_PAGE_SIZES,
    loadData,
    startAutoRefresh,
    stopAutoRefresh,
    setAutoRefreshPaused,
    clearSelection,
    handleSearch,
    handleReset,
    handlePageChange,
    handleSizeChange,
    handleSelectionChange,
    closeRow,
    removeRows,
  }
}
