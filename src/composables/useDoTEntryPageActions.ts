import { computed, reactive, ref, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { deleteDoTWatch } from '@/api/doT'
import { getHoldings } from '@/api/holding'
import { detailQuoteOf } from '@/utils/doTEntryDisplay'
import { doTErrorMessage } from '@/utils/doT'
import type { DoTDetailQuote, DoTDirection, DoTEntry, DoTWatchItem } from '@/types/doT'

/**
 * 做T 统一列表的「弹窗编排 + 做T入口门禁 + 提醒路由定位」
 *
 * 为什么抽出来：index.vue 同时承载筛选、分页、五类弹窗与路由定位，386 行超出单组件 300 行规范；
 * 这里只搬移与渲染无关的状态机与事件处理，模板与交互保持不变。
 */
export interface DoTEntryPageActionsOptions {
  selectedRows: Ref<DoTEntry[]>
  clearSelection: () => void
  closeRow: (row: { id: number; stockCode: string; stockName: string }) => Promise<void>
  removeRows: (rows: DoTEntry[]) => Promise<boolean>
  refresh: () => Promise<unknown>
}

export function useDoTEntryPageActions(options: DoTEntryPageActionsOptions) {
  const route = useRoute()
  const router = useRouter()

  /* ---------- 「做T」入口：持仓三态（加载中 / 确认为空 / 失败可重试） ---------- */
  const holdingLoadedRef = ref(false)
  const holdingLoadErrorRef = ref(false)
  const holdingCountRef = ref(0)

  /** 入口按钮是否置灰：加载中、或加载成功但确认为 0；加载失败时放行（弹窗内可重试） */
  const entryDisabled = computed(() => {
    if (!holdingLoadedRef.value) return true
    return !holdingLoadErrorRef.value && holdingCountRef.value === 0
  })
  /** 置灰原因文案（为空时不展示 tooltip，按钮可用） */
  const entryDisabledTip = computed(() => {
    if (!holdingLoadedRef.value) return '持仓加载中…'
    if (!holdingLoadErrorRef.value && holdingCountRef.value === 0) return '当前无持仓，请先上传持仓快照'
    return ''
  })

  /** 仅用于入口置灰判断；选股弹窗每次打开会自行拉取最新持仓 */
  async function loadHoldingsForEntry(): Promise<void> {
    holdingLoadedRef.value = false
    holdingLoadErrorRef.value = false
    try {
      const res = await getHoldings()
      if (res.code === 0) {
        holdingCountRef.value = (res.data ?? []).length
      } else {
        holdingLoadErrorRef.value = true
      }
    } catch {
      holdingLoadErrorRef.value = true
    } finally {
      holdingLoadedRef.value = true
    }
  }

  /* ---------- 记录行：详情 / 第二腿 / 条件单 / 结束 ---------- */
  const detailVisible = ref(false)
  const detailRecordId = ref<number | null>(null)
  /** 详情弹窗的行情快照：由列表行带入（详情接口不取价），父行含浮盈合计 */
  const detailQuote = ref<DoTDetailQuote | null>(null)
  const drawerVisible = ref(false)
  const drawerStock = reactive({ code: '', name: '' })
  const drawerDirection = ref<DoTDirection>('SELL_FIRST')
  const drawerRecordId = ref<number | null>(null)
  const markVisible = ref(false)
  const markIds = ref<number[]>([])
  const markNames = ref('')

  function openDetail(row: DoTEntry): void {
    detailRecordId.value = row.id
    detailQuote.value = detailQuoteOf(row)
    detailVisible.value = true
  }

  /** 打开抽屉（列表行与详情弹窗的「登记第二腿」共用） */
  function openDrawer(row: {
    id: number
    stockCode: string
    stockName: string
    direction: DoTDirection | null
  }): void {
    drawerStock.code = row.stockCode
    drawerStock.name = row.stockName
    drawerDirection.value = row.direction ?? 'SELL_FIRST'
    drawerRecordId.value = row.id
    drawerVisible.value = true
  }

  /* ---------- 工具栏「做T」：持仓选股 → 抽屉新建首腿 ---------- */
  const stockPickerVisible = ref(false)

  function openStockPicker(): void {
    stockPickerVisible.value = true
  }

  /** 选定持仓股后以新建首腿模式打开抽屉（focusRecordId 必须置空，避免聚焦到上一条记录） */
  function openCreateDoT(stock: { stockCode: string; stockName: string }): void {
    drawerStock.code = stock.stockCode
    drawerStock.name = stock.stockName
    drawerDirection.value = 'SELL_FIRST'
    drawerRecordId.value = null
    drawerVisible.value = true
  }

  function openSingleMark(row: DoTEntry): void {
    markIds.value = [row.id]
    markNames.value = ''
    markVisible.value = true
  }

  function openBatchMark(): void {
    const rows = options.selectedRows.value.filter((row) => row.entryType === 'RECORD').slice(0, 100)
    markIds.value = rows.map((row) => row.id)
    markNames.value = rows.slice(0, 5).map((row) => row.stockName).join('、')
    if (rows.length > 5) markNames.value += ' 等'
    markVisible.value = true
  }

  /** 父行「批量条件单」：作用于该股全部子行（与勾选父行后再批量条件单等价） */
  function openGroupMark(row: DoTEntry): void {
    const children = (row.children ?? []).slice(0, 100)
    if (!children.length) return
    markIds.value = children.map((child) => child.id)
    markNames.value = `${row.stockName}（${children.length} 笔）`
    markVisible.value = true
  }

  function handleMarkSuccess(): void {
    options.clearSelection()
    void options.refresh()
  }

  function handleBatchDelete(): void {
    void options.removeRows(options.selectedRows.value)
  }

  function handleCloseRecord(row: { id: number; stockCode: string; stockName: string }): void {
    void options.closeRow(row)
  }

  /* ---------- 监听行：新增 / 编辑 / 续期 / 移除 ---------- */
  const watchDialogVisible = ref(false)
  const watchItem = ref<DoTWatchItem | null>(null)
  const watchRenew = ref(false)

  /** 统一行 → 监听弹窗所需的 DoTWatchItem（状态映射 MONITORING→ACTIVE） */
  function toWatchItem(row: DoTEntry): DoTWatchItem {
    return {
      id: row.id,
      stockCode: row.stockCode,
      stockName: row.stockName,
      note: row.note,
      targetPrice: row.targetPrice,
      monitorDuration: row.monitorDuration ?? 'DAY',
      monitorStartAt: row.monitorStartAt ?? '',
      monitorEndAt: row.monitorEndAt ?? '',
      remainingText: row.remainingText ?? '',
      status: row.status === 'EXPIRED' ? 'EXPIRED' : 'ACTIVE',
      hasTodayRecord: row.hasTodayRecord,
      inHolding: row.inHolding,
      hasActiveRecord: true,
      currentPrice: row.currentPrice ?? null,
      priceDirection: row.priceDirection ?? null,
      changePct: row.changePct ?? null,
      fetchIntervalSec: row.fetchIntervalSec ?? null,
      divergence: row.divergence ?? null,
      quoteReason: row.quoteReason ?? 'not_applicable',
      quoteTime: row.quoteTime ?? null,
      createdAt: null,
      updatedAt: row.updatedAt,
    }
  }

  function openWatchEdit(row: DoTEntry): void {
    watchItem.value = toWatchItem(row)
    watchRenew.value = false
    watchDialogVisible.value = true
  }

  function openWatchRenew(row: DoTEntry): void {
    watchItem.value = toWatchItem(row)
    watchRenew.value = true
    watchDialogVisible.value = true
  }

  async function handleRemoveWatch(row: DoTEntry): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `确定从监听名单中移除「${row.stockName || row.stockCode}」吗？`,
        '移除监听',
        { type: 'warning', confirmButtonText: '移除', cancelButtonText: '取消' },
      )
    } catch {
      return
    }
    const res = await deleteDoTWatch(row.id)
    if (res.code !== 0) {
      ElMessage.error(doTErrorMessage(res.code, res.message))
      return
    }
    ElMessage.success('已移除监听股票')
    await options.refresh()
  }

  function handleWatchSuccess(): void {
    void options.refresh()
  }

  /**
   * 全局提醒「前往处理」：带 recordId 时直接打开第二腿抽屉并聚焦该记录；
   * 监听类不带 recordId，只靠 entryType=WATCH + stockCode 在筛选栏定位（见 useDoTEntryFilters）。
   * 打开后清空提醒标识 query，避免刷新/前进后退时重复弹抽屉。
   */
  function applyAlertRouteQuery(): void {
    const recordId = Number(route.query.recordId)
    const stockCode = typeof route.query.stockCode === 'string' ? route.query.stockCode : ''
    if (Number.isFinite(recordId) && recordId > 0 && stockCode) {
      const stockName = typeof route.query.stockName === 'string' ? route.query.stockName : stockCode
      const direction = route.query.direction === 'BUY_FIRST' ? 'BUY_FIRST' : 'SELL_FIRST'
      openDrawer({ id: recordId, stockCode, stockName, direction })
    }
    const alertKeys = ['recordId', 'stockName', 'direction', 'entryType']
    if (!alertKeys.some((key) => key in route.query)) return
    const query: Record<string, string | null | (string | null)[]> = { ...route.query }
    alertKeys.forEach((key) => { delete query[key] })
    void router.replace({ path: route.path, query })
  }

  return {
    // 持仓入口
    entryDisabled,
    entryDisabledTip,
    loadHoldingsForEntry,
    // 记录弹窗
    detailVisible,
    detailRecordId,
    detailQuote,
    drawerVisible,
    drawerStock,
    drawerDirection,
    drawerRecordId,
    markVisible,
    markIds,
    markNames,
    stockPickerVisible,
    openDetail,
    openDrawer,
    openStockPicker,
    openCreateDoT,
    openSingleMark,
    openBatchMark,
    openGroupMark,
    handleMarkSuccess,
    handleBatchDelete,
    handleCloseRecord,
    // 监听弹窗
    watchDialogVisible,
    watchItem,
    watchRenew,
    openWatchEdit,
    openWatchRenew,
    handleRemoveWatch,
    handleWatchSuccess,
    // 路由定位
    applyAlertRouteQuery,
  }
}
