<!--
 * 统一列表表格（做T 记录 + 监听股票）
 * 两种行共用一张表：类型/状态列区分，价格、监听、条件单按类型取用；
 * RECORD 行可勾选（批量条件单），WATCH 行复选框禁用；行操作按类型分流。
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
    stripe
    show-selection
    show-actions
    :selectable="selectable"
    :action-width="230"
    @selection-change="(rows) => emit('selection-change', rows)"
    @page-change="(p) => emit('page-change', p)"
    @size-change="(s) => emit('size-change', s)"
    @sort-change="(sort) => emit('sort-change', sort)"
  >
    <template #col-entryType="{ row }">
      <el-tag size="small" :type="typeMeta(row.entryType).tagType">
        {{ typeMeta(row.entryType).label }}
      </el-tag>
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
    </template>

    <template #col-direction="{ row }">
      <span v-if="row.entryType === 'RECORD'" class="dot-entry__direction">
        {{ directionShortLabel(row.direction) }}
      </span>
      <span v-else class="dot-entry__duration">{{ durationLabel(row.monitorDuration) }}</span>
    </template>

    <template #col-price="{ row }">
      <template v-if="row.entryType === 'RECORD'">
        <span class="num">{{ formatPrice(row.breakevenClosePrice, row.stockCode) }}</span>
        <div class="dot-entry__sub num">目标 {{ formatPrice(row.targetClosePrice, row.stockCode) }}</div>
      </template>
      <span v-else class="num">{{ row.targetPrice == null ? '-' : formatPrice(row.targetPrice, row.stockCode) }}</span>
    </template>

    <template #col-realtime="{ row }">
      <template v-if="row.currentPrice != null">
        <div class="dot-entry__quote">
          <span class="num">{{ formatPrice(row.currentPrice, row.stockCode) }}</span>
          <span :class="['num', priceDirectionClass(row.priceDirection)]">
            {{ formatChangePct(row.changePct) }}
          </span>
        </div>
        <div class="dot-entry__quote-meta">
          <span
            v-if="row.entryType === 'RECORD' && row.floatProfit != null"
            :class="['num', profitClass(row.floatProfit)]"
          >
            浮盈 {{ formatMoney(row.floatProfit) }}
          </span>
          <span v-if="row.fetchIntervalSec != null">{{ row.fetchIntervalSec }}s/次</span>
          <el-tag v-if="row.divergence" size="small" :type="row.divergence === 'top' ? 'warning' : 'info'">
            {{ row.divergence === 'top' ? '顶背离' : '底背离' }}
          </el-tag>
          <span v-if="row.quoteTime" class="dot-entry__sub">{{ row.quoteTime.slice(11, 16) }} 更新</span>
        </div>
      </template>
      <!-- 行情缺失/过期时显示「-」，title 说明原因（stale / 非交易时段 / 取数失败） -->
      <span v-else class="num" :title="quoteReasonText(row)">-</span>
    </template>

    <template #col-monitor="{ row }">
      <template v-if="row.entryType === 'WATCH'">
        <span :class="['dot-entry__remaining', remainingClass(row)]">{{ row.remainingText }}</span>
        <div class="dot-entry__sub">{{ row.monitorEndAt?.slice(0, 16) || '-' }} 到期</div>
      </template>
      <span v-else class="dot-entry__sub">-</span>
    </template>

    <template #col-conditionOrder="{ row }">
      <el-tag v-if="row.entryType === 'RECORD' && row.conditionOrderStatus" size="small" :type="conditionTagType(row.conditionOrderStatus)">
        {{ conditionLabel(row.conditionOrderStatus) }}
      </el-tag>
      <span v-else>-</span>
    </template>

    <template #col-note="{ row }">{{ row.note || '-' }}</template>

    <template #col-updatedAt="{ row }">{{ row.updatedAt || '-' }}</template>

    <template #action="{ row }">
      <template v-if="row.entryType === 'RECORD'">
        <el-button size="small" type="primary" link @click="emit('open-detail', row)">详情</el-button>
        <el-button v-if="isPending(row.status)" size="small" type="primary" link @click="emit('open-drawer', row)">
          {{ closeSideLabel(row.direction) }}
        </el-button>
        <el-button size="small" link @click="emit('mark-condition', row)">条件单</el-button>
        <el-button v-if="isPending(row.status)" size="small" type="warning" link @click="emit('close-record', row)">
          结束
        </el-button>
      </template>
      <template v-else>
        <el-button size="small" type="primary" link @click="emit('edit-watch', row)">编辑</el-button>
        <el-button size="small" type="warning" link @click="emit('renew-watch', row)">续期</el-button>
        <el-button size="small" type="danger" link @click="emit('remove-watch', row)">移除</el-button>
      </template>
    </template>

    <template #footer-left>
      <span class="dot-entry__hint">可勾选两类行批量删除；批量条件单仅对做T记录生效</span>
    </template>
  </BaseTable>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTEntryTable' })

import { ref } from 'vue'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import {
  DOT_DIRECTION_META,
  DOT_QUOTE_REASON_TEXT,
  dotConditionLabel,
  dotConditionTagType,
} from '@/constants/doT'
import {
  DOT_ENTRY_TYPE_META,
  entryStatusLabel,
  entryStatusTagType,
} from '@/constants/doTEntry'
import { formatMoney, formatPrice } from '@/utils/format'
import { profitClass } from '@/utils/doT'
import { monitorDurationLabel, remainingHours } from '@/utils/doTWatchWindow'
import type { DoTConditionOrderStatus, DoTDirection, DoTEntry, DoTEntryStatus, DoTEntryType } from '@/types/doT'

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
  'sort-change': [sort: { prop: string; order: string | null }]
  'open-detail': [row: DoTEntry]
  'open-drawer': [row: DoTEntry]
  'mark-condition': [row: DoTEntry]
  'close-record': [row: DoTEntry]
  'edit-watch': [row: DoTEntry]
  'renew-watch': [row: DoTEntry]
  'remove-watch': [row: DoTEntry]
}>()

const tableRef = ref<InstanceType<typeof BaseTable> | null>(null)

/** 两类行都可勾选（批量删除）；批量「条件单」由页面按类型二次校验（仅 RECORD 生效） */
function selectable(row: DoTEntry): boolean {
  return Boolean(row.id)
}

/** 点股票名：记录开详情弹窗，监听开编辑弹窗 */
function handleNameClick(row: DoTEntry): void {
  if (row.entryType === 'RECORD') emit('open-detail', row)
  else emit('edit-watch', row)
}

/** 类型元数据（模板里 row 是 any，索引需收敛到已知类型） */
function typeMeta(type: DoTEntryType): (typeof DOT_ENTRY_TYPE_META)[DoTEntryType] {
  return DOT_ENTRY_TYPE_META[type] ?? DOT_ENTRY_TYPE_META.RECORD
}

function isPending(status: DoTEntryStatus): boolean {
  return status === 'PENDING_BUY' || status === 'PENDING_SELL'
}

function directionShortLabel(direction: DoTDirection | null): string {
  return direction ? DOT_DIRECTION_META[direction].shortLabel : '-'
}

function closeSideLabel(direction: DoTDirection | null): string {
  return direction ? DOT_DIRECTION_META[direction].closeSideLabel : '登记第二腿'
}

function durationLabel(duration: DoTEntry['monitorDuration']): string {
  return duration ? monitorDurationLabel(duration) : '-'
}

/** 涨红跌绿；平盘沿用默认文本色 */
function priceDirectionClass(direction: DoTEntry['priceDirection']): string {
  if (direction === 'up') return 'dot-entry__quote--up'
  if (direction === 'down') return 'dot-entry__quote--down'
  return ''
}

function formatChangePct(changePct: number | null): string {
  if (changePct == null) return '-'
  return `${changePct > 0 ? '+' : ''}${changePct.toFixed(2)}%`
}

/** 行情缺失时的悬浮说明：明确区分 stale / 非交易时段 / 取数失败 */
function quoteReasonText(row: DoTEntry): string {
  const reason = row.quoteReason ?? 'not_applicable'
  if (reason === 'ok') return ''
  return DOT_QUOTE_REASON_TEXT[reason] || DOT_QUOTE_REASON_TEXT.failed
}

/** 剩余 ≤24h 标 warning、≤1h 标 danger（过期行由状态 tag 表达，不再单独变色） */
function remainingClass(row: DoTEntry): string {
  if (row.status === 'EXPIRED' || !row.monitorEndAt) return ''
  const hours = remainingHours(row.monitorEndAt)
  if (hours <= 1) return 'dot-entry__remaining--danger'
  if (hours <= 24) return 'dot-entry__remaining--warning'
  return ''
}

function conditionLabel(status: DoTConditionOrderStatus): string {
  return dotConditionLabel(status)
}

function conditionTagType(status: DoTConditionOrderStatus): 'info' | 'warning' | 'success' | 'danger' | '' {
  return dotConditionTagType(status)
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

.dot-entry__quote {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dot-entry__quote-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 20px;
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-entry__quote--up { color: var(--rise); }
.dot-entry__quote--down { color: var(--fall); }

.dot-entry__remaining { font-size: 12px; }

.dot-entry__remaining--warning {
  color: var(--el-color-warning);
  font-weight: 600;
}

.dot-entry__remaining--danger {
  color: var(--el-color-danger);
  font-weight: 600;
}

.dot-entry__hint {
  font-size: 11px;
  color: var(--text-tertiary);
}
</style>
