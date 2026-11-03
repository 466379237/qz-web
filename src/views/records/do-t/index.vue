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
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'RecordDoT' })

import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ListPage, SearchBar } from '@/components/base'
import { deleteDoTWatch } from '@/api/doT'
import DoTStockDetailDialog from '@/components/do-t/DoTStockDetailDialog.vue'
import DoTPanelDrawer from '@/components/do-t/DoTPanelDrawer.vue'
import DoTConditionMarkDialog from './components/DoTConditionMarkDialog.vue'
import DoTEntryTable from './components/DoTEntryTable.vue'
import DoTStatsBar from './components/DoTStatsBar.vue'
import DoTWatchDialog from './components/DoTWatchDialog.vue'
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

onMounted(() => {
  applyRouteQuery()
  void loadData(true)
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
