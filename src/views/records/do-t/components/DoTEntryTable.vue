<!--
 * 统一列表表格（做T 记录按股票聚合后的父/子行 + 监听股票）
 * 父行承载聚合信息（笔数/合计数量/聚合状态/条件单聚合），子行保留各自明细；
 * 展开状态由 useDoTEntryGrouping 记忆，勾选父行 = 勾选其下全部子行（el-table 树形联动）。
-->
<template>
  <BaseTable
    ref="tableRef"
    :columns="columns"
    :data="data"
    :loading="loading"
    :total="total"
    :page="page"
    :page-size="pageSize"
    :page-sizes="pageSizes"
    :empty-text="emptyText"
    :row-key="doTEntryRowKey"
    :tree-props="{ children: 'children' }"
    :expand-row-keys="expandedKeysRef"
    :row-class-name="rowClassName"
    stripe
    show-selection
    show-actions
    :selectable="selectable"
    :action-width="230"
    @selection-change="(rows) => emit('selection-change', rows)"
    @page-change="(p) => emit('page-change', p)"
    @size-change="(s) => emit('size-change', s)"
    @expand-change="handleExpandChange"
  >
    <template #col-entryType="{ row }">
      <el-tag size="small" :type="typeMetaOf(row.entryType).tagType">{{ typeLabelOf(row) }}</el-tag>
    </template>

    <template #col-stockName="{ row }">
      <span class="dot-entry__stock">
        <el-button link type="primary" class="dot-entry__name" @click="handleNameClick(row)">
          {{ row.stockName }}
        </el-button>
        <span class="dot-entry__code">
          {{ row.stockCode }}
          <el-tag v-if="row.entryType === 'WATCH' && !row.inHolding" size="small" type="info">非持仓</el-tag>
          <el-tag v-if="row.hasTodayRecord" size="small" type="success">今日已做T</el-tag>
        </span>
      </span>
    </template>

    <template #col-status="{ row }">
      <el-tag size="small" :type="entryStatusTagType(row.status)">{{ entryStatusLabel(row.status) }}</el-tag>
      <div v-if="row.isGroup && row.statusSummary" class="dot-entry__sub">{{ row.statusSummary }}</div>
    </template>

    <template #col-price="{ row }">
      <DoTEntryPriceCell :row="row" />
    </template>

    <template #col-realtime="{ row }">
      <DoTEntryQuoteCell :row="row" />
    </template>

    <template #col-monitor="{ row }">
      <template v-if="row.entryType === 'WATCH'">
        <span :class="['dot-entry__remaining', remainingClass(row)]">{{ row.remainingText }}</span>
        <div class="dot-entry__sub">{{ row.monitorEndAt?.slice(0, 16) || '-' }} 到期</div>
      </template>
      <span v-else class="dot-entry__sub">-</span>
    </template>

    <template #col-conditionOrder="{ row }">
      <el-tag v-if="row.isGroup" size="small" :type="conditionSummaryTagType(row)">
        {{ row.conditionOrderSummary }}
      </el-tag>
      <el-tag
        v-else-if="row.entryType === 'RECORD' && row.conditionOrderStatus"
        size="small"
        :type="conditionTagType(row.conditionOrderStatus)"
      >
        {{ conditionLabel(row.conditionOrderStatus) }}
      </el-tag>
      <span v-else>-</span>
    </template>

    <template #col-note="{ row }">{{ row.note || '-' }}</template>

    <template #empty>
      <slot name="empty">{{ emptyText }}</slot>
    </template>

    <template #action="{ row }">
      <DoTEntryActionCell
        :row="row"
        @open-detail="(item) => emit('open-detail', item)"
        @open-drawer="(item) => emit('open-drawer', item)"
        @mark-condition="(item) => emit('mark-condition', item)"
        @close-record="(item) => emit('close-record', item)"
        @edit-watch="(item) => emit('edit-watch', item)"
        @renew-watch="(item) => emit('renew-watch', item)"
        @remove-watch="(item) => emit('remove-watch', item)"
        @batch-mark-group="(item) => emit('batch-mark-group', item)"
      />
    </template>

    <template #footer-left>
      <div class="dot-entry__footer">
        <el-button v-if="canExpandAll(data)" size="small" link type="primary" @click="expandAll(data)">展开全部</el-button>
        <el-button v-if="expandedKeysRef.length" size="small" link @click="collapseAll">收起全部</el-button>
        <span class="dot-entry__hint">每一行就是一条记录；勾选后可批量删除或批量标记条件单（单次最多 100 条）</span>
      </div>
    </template>
  </BaseTable>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTEntryTable' })

import { ref } from 'vue'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import {
  conditionLabel,
  conditionSummaryTagType,
  conditionTagType,
  remainingClass,
  typeLabelOf,
  typeMetaOf,
} from '@/utils/doTEntryDisplay'
import { doTEntryRowKey, useDoTEntryGrouping } from '@/composables/useDoTEntryGrouping'
import { entryStatusLabel, entryStatusTagType } from '@/constants/doTEntry'
import DoTEntryPriceCell from './DoTEntryPriceCell.vue'
import DoTEntryQuoteCell from './DoTEntryQuoteCell.vue'
import DoTEntryActionCell from './DoTEntryActionCell.vue'
import type { DoTEntry } from '@/types/doT'

withDefaults(defineProps<{
  data: DoTEntry[]
  columns: ColumnConfig[]
  loading?: boolean
  total?: number
  page?: number
  pageSize?: number
  pageSizes?: number[]
  emptyText?: string
}>(), {
  loading: false,
  total: 0,
  page: 1,
  pageSize: 20,
  pageSizes: () => [20, 50, 100],
  emptyText: '暂无数据',
})

const emit = defineEmits<{
  'selection-change': [rows: DoTEntry[]]
  'page-change': [page: number]
  'size-change': [size: number]
  'open-detail': [row: DoTEntry]
  'open-drawer': [row: DoTEntry]
  'mark-condition': [row: DoTEntry]
  'close-record': [row: DoTEntry]
  'edit-watch': [row: DoTEntry]
  'renew-watch': [row: DoTEntry]
  'remove-watch': [row: DoTEntry]
  'batch-mark-group': [row: DoTEntry]
}>()

const tableRef = ref<InstanceType<typeof BaseTable> | null>(null)
const { expandedKeysRef, handleExpandChange, canExpandAll, expandAll, collapseAll } = useDoTEntryGrouping()

/** 父行与子行均可勾选：父行选中会级联选中全部子行，半选态交给 el-table */
function selectable(row: DoTEntry): boolean {
  return Boolean(row.id)
}

/** 行级视觉区分：未完成做T（需盯盘）与做T中的监听行加左侧色条 */
function rowClassName(row: DoTEntry): string {
  if (row.entryType === 'WATCH') return row.status === 'MONITORING' ? 'dot-entry-row--watch' : ''
  if (row.status === 'PENDING_BUY' || row.status === 'PENDING_SELL') return 'dot-entry-row--pending'
  return ''
}

/** 点股票名：做T 打开详情，监听打开编辑；父行点名称等同于「打开该股」 */
function handleNameClick(row: DoTEntry): void {
  if (row.entryType === 'RECORD') emit('open-detail', row)
  else emit('edit-watch', row)
}

defineExpose({
  clearSelection: () => tableRef.value?.clearSelection(),
})
</script>

<style scoped>
.dot-entry__stock {
  display: flex;
  flex-direction: column;
  line-height: 1.5;
}

.dot-entry__name {
  padding: 0;
  font-size: 13px;
  font-weight: 600;
  justify-content: flex-start;
}

.dot-entry__code,
.dot-entry__sub {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-entry__remaining { font-size: 12px; }

.dot-entry__remaining--warning {
  color: var(--el-color-warning);
  font-weight: 600;
}

.dot-entry__remaining--danger {
  color: var(--el-color-danger);
  font-weight: 600;
}

.dot-entry__footer {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dot-entry__hint {
  font-size: 11px;
  color: var(--text-tertiary);
}

/*
 * 行级色条：BaseTable 渲染的 tr 不在本组件模板内，必须用 :deep 才能命中；
 * 只加左侧 inset 阴影，不覆盖斑马纹背景，避免使用 !important。
 */
:deep(.el-table__body tr.dot-entry-row--pending > td:first-child) {
  box-shadow: inset 3px 0 0 var(--el-color-warning);
}

:deep(.el-table__body tr.dot-entry-row--watch > td:first-child) {
  box-shadow: inset 3px 0 0 var(--el-color-primary);
}
</style>
