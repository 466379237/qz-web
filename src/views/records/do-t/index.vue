<!--
 * 日内做T 统一列表（做T 记录 + 做T中的监听股票）
 * 监听股票拆分后本页只展示「存在未完成做T记录」的监听行；其余监听统一在「关注股票」页维护。
 * 筛选与列配置在 useDoTEntryFilters，分页/选择在 useDoTEntryList，
 * 弹窗编排/入口门禁/提醒定位在 useDoTEntryPageActions，本页只做接线与模板渲染。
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
          <el-tooltip :disabled="hasRecordSelection" content="请先勾选做T记录（监听股票不支持批量条件单）" placement="top">
            <span>
              <el-button type="primary" :disabled="!hasRecordSelection" @click="openBatchMark">
                批量标记条件单
              </el-button>
            </span>
          </el-tooltip>
          <el-tooltip :disabled="hasSelection" content="请先勾选要删除的行" placement="top">
            <span>
              <el-button type="danger" plain :disabled="!hasSelection" @click="handleBatchDelete">
                批量删除
              </el-button>
            </span>
          </el-tooltip>
        </template>
        <template v-if="hasSelection" #bottom>
          <div class="dot-entry__selection">
            已选 {{ selectedRows.length }} 项（做T记录 {{ selectedRecordCount }} / 监听股票 {{ selectedWatchCount }}；单次最多 100 条）
          </div>
        </template>
      </SearchBar>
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
        @open-detail="openDetail"
        @open-drawer="openDrawer"
        @mark-condition="openSingleMark"
        @close-record="handleCloseRecord"
        @edit-watch="openWatchEdit"
        @renew-watch="openWatchRenew"
        @remove-watch="handleRemoveWatch"
        @batch-mark-group="openGroupMark"
      >
        <template #empty>
          <DoTEmptyState :text="emptyText" />
        </template>
      </DoTEntryTable>
    </template>

    <template #dialog>
      <DoTStockDetailDialog
        v-model="detailVisible"
        :record-id="detailRecordId"
        :quote="detailQuote"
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

import { computed, ref, watch } from 'vue'
import { ListPage, SearchBar } from '@/components/base'
import DoTStockDetailDialog from '@/components/do-t/DoTStockDetailDialog.vue'
import DoTPanelDrawer from '@/components/do-t/DoTPanelDrawer.vue'
import DoTConditionMarkDialog from './components/DoTConditionMarkDialog.vue'
import DoTEntryTable from './components/DoTEntryTable.vue'
import DoTEmptyState from './components/DoTEmptyState.vue'
import DoTWatchDialog from '@/components/do-t/DoTWatchDialog.vue'
import DoTStockPickerDialog from './components/DoTStockPickerDialog.vue'
import { useDoTEntryFilters } from '@/composables/useDoTEntryFilters'
import { useDoTEntryList, ENTRY_PAGE_SIZES } from '@/composables/useDoTEntryList'
import { useDoTEntryPageActions } from '@/composables/useDoTEntryPageActions'
import { useDoTEntryPageBridge } from '@/composables/useDoTEntryPageBridge'

const { filters, searchFields, columns, buildFilterQuery, resetFilters, applyRouteQuery } = useDoTEntryFilters()
const {
  loadingRef,
  entriesRef,
  totalRef,
  page,
  pageSize,
  selectedRows,
  tableRef,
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
} = useDoTEntryList(buildFilterQuery, resetFilters)

/**
 * 批量操作后要清空表格勾选：表格实例挂在 DoTEntryTable 上，
 * 把它的 clearSelection 接回 composable 的 tableRef（否则勾选态不会随数据刷新清空）。
 */
const entryTableRef = ref<InstanceType<typeof DoTEntryTable> | null>(null)
watch(entryTableRef, (instance) => {
  tableRef.value = instance
})

const {
  entryDisabled,
  entryDisabledTip,
  loadHoldingsForEntry,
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
  watchDialogVisible,
  watchItem,
  watchRenew,
  openWatchEdit,
  openWatchRenew,
  handleRemoveWatch,
  handleWatchSuccess,
  applyAlertRouteQuery,
} = useDoTEntryPageActions({
  selectedRows,
  clearSelection,
  closeRow,
  removeRows,
  refresh: () => loadData(),
})

/** 是否可批量删除（两类行都可勾选） */
const hasSelection = computed(() => selectedRows.value.length > 0)
/** 批量条件单只对 RECORD 行生效（同一多选集合，按按钮时按类型二次校验） */
const hasRecordSelection = computed(() => selectedRows.value.some((row) => row.entryType === 'RECORD'))
const selectedRecordCount = computed(() => selectedRows.value.filter((row) => row.entryType === 'RECORD').length)
const selectedWatchCount = computed(() => selectedRows.value.length - selectedRecordCount.value)

/** 空态文案：按当前类型/状态说明「没有做T记录」还是「没有做T中的监听股票」 */
const emptyText = computed(() => {
  if (filters.entryType === 'RECORD') return '没有做T记录'
  if (filters.entryType === 'WATCH') return '当前没有做T中的监听股票'
  if (filters.status === 'MONITORING' || filters.status === 'EXPIRED') return '没有符合条件的监听股票'
  return '还没有做T记录；监听股票请到「关注股票」页添加'
})

/** 自动轮询生命周期、路由筛选监听统一由桥接 composable 处理 */
useDoTEntryPageBridge({
  loadData,
  loadHoldingsForEntry,
  startAutoRefresh,
  stopAutoRefresh,
  setAutoRefreshPaused,
  applyRouteQuery,
  applyAlertRouteQuery,
  dialogs: {
    detailVisible,
    drawerVisible,
    markVisible,
    watchDialogVisible,
    stockPickerVisible,
  },
})

function refresh() {
  return loadData()
}
</script>

<style scoped>
.dot-entry__selection {
  padding-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
