<!--
 * 日内做T 统一列表（做T 记录 + 监听股票）
 * 一张表用「类型 / 状态」区分两类行，服务端分页与排序；筛选与列配置在 useDoTEntryFilters，
 * 分页/统计/选择在 useDoTEntryList，本页只做接线与弹窗编排。
-->
<template>
  <ListPage title="日内做T 记录">
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset">
        <template #extra>
          <!-- tooltip 需包一层 span：disabled 按钮不响应鼠标事件 -->
          <el-tooltip :disabled="!entryDisabledTip" :content="entryDisabledTip" placement="top">
            <span>
              <el-button type="primary" :disabled="entryDisabled" @click="openStockPicker">做T</el-button>
            </span>
          </el-tooltip>
          <el-button @click="openWatchAdd">添加监听</el-button>
          <el-button type="primary" :disabled="!hasRecordSelection" @click="openBatchMark">
            批量标记条件单
          </el-button>
          <el-button type="danger" plain :disabled="!hasSelection" @click="handleBatchDelete">
            批量删除
          </el-button>
        </template>
        <template v-if="hasSelection" #bottom>
          <div class="dot-entry__selection">
            已选 {{ selectedRows.length }} 项（做T记录 {{ selectedRecordCount }} / 监听股票 {{ selectedWatchCount }}；单次最多 100 条）
          </div>
        </template>
      </SearchBar>
    </template>

    <template #extra>
      <DoTStatsBar :stats="statsRef" :loading="statsLoadingRef" />
    </template>

    <template #table>
      <DoTEntryTable
        ref="entryTableRef"
        :data="entriesRef"
        :columns="columns"
        :loading="loadingRef"
        :total="totalRef"
        :page="page"
        :page-size="pageSize"
        :page-sizes="ENTRY_PAGE_SIZES"
        :empty-text="emptyText"
        @selection-change="handleSelectionChange"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
        @sort-change="handleSortChange"
        @open-detail="openDetail"
        @open-drawer="openDrawer"
        @mark-condition="openSingleMark"
        @close-record="handleCloseRecord"
        @edit-watch="openWatchEdit"
        @renew-watch="openWatchRenew"
        @remove-watch="handleRemoveWatch"
        @batch-mark-group="openGroupMark"
      />
    </template>

    <template #dialog>
      <DoTStockDetailDialog
        v-model="detailVisible"
        :record-id="detailRecordId"
        @fill="openDrawer"
        @close="handleCloseRecord"
      />

      <DoTConditionMarkDialog
        v-model="markVisible"
        :ids="markIds"
        :stock-names="markNames"
        @success="handleMarkSuccess"
      />

      <DoTPanelDrawer
        v-model="drawerVisible"
        :stock-code="drawerStock.code"
        :stock-name="drawerStock.name"
        :default-direction="drawerDirection"
        :focus-record-id="drawerRecordId"
        @changed="refresh"
      />

      <DoTWatchDialog
        v-model="watchDialogVisible"
        :item="watchItem"
        :renew="watchRenew"
        @success="handleWatchSuccess"
      />

      <DoTStockPickerDialog v-model="stockPickerVisible" @confirm="openCreateDoT" />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'RecordDoT' })

import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ListPage, SearchBar } from '@/components/base'
import { deleteDoTWatch } from '@/api/doT'
import { getHoldings } from '@/api/holding'
import DoTStockDetailDialog from '@/components/do-t/DoTStockDetailDialog.vue'
import DoTPanelDrawer from '@/components/do-t/DoTPanelDrawer.vue'
import DoTConditionMarkDialog from './components/DoTConditionMarkDialog.vue'
import DoTEntryTable from './components/DoTEntryTable.vue'
import DoTStatsBar from './components/DoTStatsBar.vue'
import DoTWatchDialog from './components/DoTWatchDialog.vue'
import DoTStockPickerDialog from './components/DoTStockPickerDialog.vue'
import { useDoTEntryFilters } from '@/composables/useDoTEntryFilters'
import { useDoTEntryList, ENTRY_PAGE_SIZES } from '@/composables/useDoTEntryList'
import { doTErrorMessage } from '@/utils/doT'
import type { DoTDirection, DoTEntry, DoTWatchItem } from '@/types/doT'

const { filters, searchFields, columns, buildFilterQuery, resetFilters, applyRouteQuery } = useDoTEntryFilters()
const {
  loadingRef,
  entriesRef,
  totalRef,
  statsRef,
  statsLoadingRef,
  page,
  pageSize,
  selectedRows,
  tableRef,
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
} = useDoTEntryList(buildFilterQuery, resetFilters)

/**
 * 批量操作后要清空表格勾选：表格实例挂在 DoTEntryTable 上，
 * 把它的 clearSelection 接回 composable 的 tableRef（否则勾选态不会随数据刷新清空）。
 */
const entryTableRef = ref<InstanceType<typeof DoTEntryTable> | null>(null)
watch(entryTableRef, (instance) => {
  tableRef.value = instance
})

/** 是否可批量删除（两类行都可勾选） */
const hasSelection = computed(() => selectedRows.value.length > 0)
/** 批量条件单只对 RECORD 行生效（同一多选集合，按按钮时按类型二次校验） */
const hasRecordSelection = computed(() => selectedRows.value.some((row) => row.entryType === 'RECORD'))
const selectedRecordCount = computed(() => selectedRows.value.filter((row) => row.entryType === 'RECORD').length)
const selectedWatchCount = computed(() => selectedRows.value.length - selectedRecordCount.value)

/** 空态文案：按当前类型/状态说明「没有做T记录」还是「没有监听股票」 */
const emptyText = computed(() => {
  if (filters.entryType === 'RECORD') return '没有做T记录'
  if (filters.entryType === 'WATCH') return '没有监听股票'
  if (filters.status === 'MONITORING' || filters.status === 'EXPIRED') return '没有符合条件的监听股票'
  return '还没有做T记录或监听股票，可从「添加监听」开始'
})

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
async function loadHoldingsForEntry() {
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

const route = useRoute()
const router = useRouter()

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

onMounted(() => {
  applyRouteQuery()
  applyAlertRouteQuery()
  void loadData(true)
  void loadHoldingsForEntry()
})

/* ---------- 记录行：详情 / 第二腿 / 条件单 / 结束 ---------- */
const detailVisible = ref(false)
const detailRecordId = ref<number | null>(null)
const drawerVisible = ref(false)
const drawerStock = reactive({ code: '', name: '' })
const drawerDirection = ref<DoTDirection>('SELL_FIRST')
const drawerRecordId = ref<number | null>(null)
const markVisible = ref(false)
const markIds = ref<number[]>([])
const markNames = ref('')

function openDetail(row: DoTEntry) {
  detailRecordId.value = row.id
  detailVisible.value = true
}

/** 打开抽屉（列表行与详情弹窗的「登记第二腿」共用） */
function openDrawer(row: { id: number; stockCode: string; stockName: string; direction: DoTDirection | null }) {
  drawerStock.code = row.stockCode
  drawerStock.name = row.stockName
  drawerDirection.value = row.direction ?? 'SELL_FIRST'
  drawerRecordId.value = row.id
  drawerVisible.value = true
}

/* ---------- 工具栏「做T」：持仓选股 → 抽屉新建首腿 ---------- */
const stockPickerVisible = ref(false)

function openStockPicker() {
  stockPickerVisible.value = true
}

/** 选定持仓股后以新建首腿模式打开抽屉（focusRecordId 必须置空，避免聚焦到上一条记录） */
function openCreateDoT(stock: { stockCode: string; stockName: string }) {
  drawerStock.code = stock.stockCode
  drawerStock.name = stock.stockName
  drawerDirection.value = 'SELL_FIRST'
  drawerRecordId.value = null
  drawerVisible.value = true
}

function openSingleMark(row: DoTEntry) {
  markIds.value = [row.id]
  markNames.value = ''
  markVisible.value = true
}

function openBatchMark() {
  const rows = selectedRows.value.filter((row) => row.entryType === 'RECORD').slice(0, 100)
  markIds.value = rows.map((row) => row.id)
  markNames.value = rows.slice(0, 5).map((row) => row.stockName).join('、')
  if (rows.length > 5) markNames.value += ' 等'
  markVisible.value = true
}

/** 父行「批量条件单」：作用于该股全部子行（与勾选父行后再批量条件单等价） */
function openGroupMark(row: DoTEntry) {
  const children = (row.children ?? []).slice(0, 100)
  if (!children.length) return
  markIds.value = children.map((child) => child.id)
  markNames.value = `${row.stockName}（${children.length} 笔）`
  markVisible.value = true
}

function handleMarkSuccess() {
  clearSelection()
  void refresh()
}

function handleBatchDelete() {
  void removeRows(selectedRows.value)
}

function handleCloseRecord(row: { id: number; stockCode: string; stockName: string }) {
  void closeRow(row)
}

function refresh() {
  return loadData(true)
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
    createdAt: null,
    updatedAt: row.updatedAt,
  }
}

function openWatchAdd() {
  watchItem.value = null
  watchRenew.value = false
  watchDialogVisible.value = true
}

function openWatchEdit(row: DoTEntry) {
  watchItem.value = toWatchItem(row)
  watchRenew.value = false
  watchDialogVisible.value = true
}

function openWatchRenew(row: DoTEntry) {
  watchItem.value = toWatchItem(row)
  watchRenew.value = true
  watchDialogVisible.value = true
}

async function handleRemoveWatch(row: DoTEntry) {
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
  await refresh()
}

function handleWatchSuccess() {
  void refresh()
}
</script>

<style scoped>
.dot-entry__selection {
  padding-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
