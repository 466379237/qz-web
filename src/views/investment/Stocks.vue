<!--
 * 关注股票列表（关注列表 + 非做T监听股票 合并）
 * 关注行：AI 测评加入的关注股，可查看/删除/批量添加自选；
 * 监听行：原「日内做T」页中非做T中的监听股票，可编辑/续期/移除；
 * 两类行都展示与做T页一致的实时行情（现价 + 涨跌趋势）。
-->
<template>
  <ListPage title="关注股票">
    <template #toolbar>
      <span v-if="watchSummaryText" class="watch-summary">{{ watchSummaryText }}</span>
      <el-button type="primary" size="small" @click="openWatchAdd">添加监听</el-button>
      <el-button size="small" @click="goEvaluate">股票测评</el-button>
      <el-button
        type="warning"
        size="small"
        :disabled="!selectedRows.length"
        :loading="addingEm"
        @click="handleAddToEmFavorites"
      >
        添加自选
      </el-button>
    </template>

    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <template #table>
      <StocksTable
        ref="tableRef"
        :data="pagedList"
        :columns="columns"
        :loading="loading"
        :total="filteredList.length"
        :page="page"
        :page-size="pageSize"
        @selection-change="handleSelectionChange"
        @page-change="page = $event"
        @size-change="handleSizeChange"
        @open-detail="(row) => goStockDetail(row.stockCode)"
        @delete-watchlist="handleDeleteWatchlist"
        @edit-watch="openWatchEdit"
        @renew-watch="openWatchRenew"
        @remove-watch="handleRemoveWatch"
      />
    </template>

    <template #dialog>
      <DoTWatchDialog
        v-model="watchDialogVisible"
        :item="watchItem"
        :renew="watchRenew"
        @success="handleWatchSuccess"
      />

      <ConfirmDialog
        v-model="deleteDialogVisible"
        title="确认删除"
        :message="deleteMessage"
        confirm-text="删除"
        @confirm="handleDeleteConfirm"
      />

      <ConfirmDialog
        v-model="removeDialogVisible"
        title="移除监听"
        :message="removeMessage"
        confirm-text="移除"
        @confirm="handleRemoveWatchConfirm"
      />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentStocks' })

import { useRouter } from 'vue-router'
import { ListPage, SearchBar, ConfirmDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import DoTWatchDialog from '@/components/do-t/DoTWatchDialog.vue'
import StocksTable from './components/StocksTable.vue'
import { useInvestmentStocks } from '@/composables/useInvestmentStocks'
import { useGoStockDetail } from '@/utils/stockLink'

const router = useRouter()

/** 跳转股池详情页（点击股票名称 / 「查看」） */
const goStockDetail = useGoStockDetail()

const {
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
} = useInvestmentStocks()

const searchFields: FieldConfig[] = [
  {
    prop: 'rowType',
    label: '类型',
    type: 'select',
    width: '110px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '关注', value: 'WATCHLIST' },
      { label: '监听', value: 'DOT_WATCH' },
    ],
  },
  { prop: 'stockCode', label: '股票代码', type: 'input', width: '150px', placeholder: '股票代码' },
  { prop: 'stockName', label: '股票名称', type: 'input', width: '150px', placeholder: '股票名称' },
  {
    prop: 'status',
    label: '关注状态',
    type: 'select',
    width: '140px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '留意关注', value: 'WATCHING' },
      { label: '持有', value: 'HOLDING' },
      { label: '过去持有', value: 'PAST_HOLDING' },
    ],
  },
  {
    prop: 'watchLevel',
    label: '关注级别',
    type: 'select',
    width: '140px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '积极关注', value: 'ACTIVE' },
      { label: '普通关注', value: 'NORMAL' },
      { label: '谨慎关注', value: 'CAUTION' },
    ],
  },
  {
    prop: 'monitorStatus',
    label: '监听状态',
    type: 'select',
    width: '130px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '监控中', value: 'ACTIVE' },
      { label: '已过期', value: 'EXPIRED' },
    ],
  },
]

/** 进入股票测评页 */
function goEvaluate() {
  router.push({ name: 'InvestmentStockEvaluate' })
}
</script>

<style scoped>
.watch-summary {
  margin-right: 4px;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
