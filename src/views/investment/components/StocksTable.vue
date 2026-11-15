<!--
 * 关注股票合并表：关注列表 + 非做T监听股票
 * 两类行共用一张表，用「类型」标签区分；实时行情列与日内做T页展示口径一致。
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
    show-actions
    show-selection
    :action-width="180"
    :selectable="selectable"
    stripe
    empty-text="暂无关注或监听股票"
    @selection-change="(rows) => emit('selection-change', rows)"
    @page-change="(p) => emit('page-change', p)"
    @size-change="(s) => emit('size-change', s)"
  >
    <template #col-stockName="{ row }">
      <span class="stock-cell">
        <el-link type="primary" :underline="false" @click="emit('open-detail', row)">{{ row.stockName }}</el-link>
        <span class="stock-code">{{ row.stockCode }}</span>
      </span>
    </template>

    <template #col-rowType="{ row }">
      <el-tag size="small" :type="row.rowType === 'WATCHLIST' ? 'success' : 'warning'">
        {{ row.rowType === 'WATCHLIST' ? '关注' : '监听' }}
      </el-tag>
    </template>

    <template #col-status="{ row }">
      <el-tag
        v-if="row.rowType === 'WATCHLIST' && row.watchStatus"
        size="small"
        :type="watchStatusTagType(row.watchStatus)"
      >{{ watchStatusLabel(row.watchStatus) }}</el-tag>
      <el-tag
        v-else-if="row.rowType === 'DOT_WATCH'"
        size="small"
        :type="row.monitorStatus === 'EXPIRED' ? 'info' : 'primary'"
      >{{ row.monitorStatus === 'EXPIRED' ? '已过期' : '监控中' }}</el-tag>
      <span v-else>-</span>
    </template>

    <template #col-watchTag="{ row }">
      <el-tag
        v-if="row.rowType === 'WATCHLIST' && row.watchTag"
        size="small"
        :type="watchTagType(row.watchTag)"
      >{{ watchTagLabel(row.watchTag) }}</el-tag>
      <span v-else>-</span>
    </template>

    <!-- 实时行情：两类行都展示，与做T页「实时行情」列同源 -->
    <template #col-quote="{ row }">
      <StockQuoteCell :stock-code="row.stockCode" :quote="row.quote" />
    </template>

    <template #col-watchLevel="{ row }">
      <el-tag v-if="row.rowType === 'WATCHLIST' && row.watchLevel" size="small" :type="watchLevelTagType(row.watchLevel)">
        {{ watchLevelLabel(row.watchLevel) }}
      </el-tag>
      <span v-else>-</span>
    </template>

    <template #col-watchScore="{ row }">
      <span
        v-if="row.rowType === 'WATCHLIST'"
        :class="['score-cell', scoreClass(Number(row.watchScore))]"
      >{{ row.watchScore != null ? Number(row.watchScore) : '-' }}</span>
      <span v-else>-</span>
    </template>

    <template #col-aiSummary="{ row }">
      <el-tooltip v-if="row.rowType === 'WATCHLIST' && row.aiSummary" :content="row.aiSummary" placement="top" :show-after="400">
        <span class="ai-summary-cell">{{ row.aiSummary }}</span>
      </el-tooltip>
      <span v-else>-</span>
    </template>

    <!-- 关注/持有原因：展示该股「符合」的评估条件，过多默认收起可展开 -->
    <template #col-assessmentMet="{ row }">
      <template v-if="row.rowType === 'WATCHLIST' && reasonList(row).length">
        <el-tag v-for="reason in displayReasons(row)" :key="reason" size="small" style="margin-right: 4px; margin-bottom: 2px;">
          {{ reason }}
        </el-tag>
        <el-button
          v-if="reasonList(row).length > REASON_PREVIEW"
          size="small"
          link
          type="primary"
          @click.stop="toggleReasons(row.stockCode)"
        >{{ isReasonExpanded(row.stockCode) ? '收起' : '展开' }}</el-button>
      </template>
      <span v-else>-</span>
    </template>

    <template #col-monitor="{ row }">
      <template v-if="row.rowType === 'DOT_WATCH'">
        <span :class="['monitor-remaining', remainingClass(row)]">{{ row.remainingText }}</span>
        <div class="sub-text">{{ row.monitorEndAt?.slice(0, 16) || '-' }} 到期</div>
      </template>
      <span v-else>-</span>
    </template>

    <template #col-targetPrice="{ row }">
      <span v-if="row.rowType === 'DOT_WATCH'">
        {{ row.targetPrice != null ? formatPrice(row.targetPrice, row.stockCode) : '-' }}
      </span>
      <span v-else>-</span>
    </template>

    <template #col-note="{ row }">
      {{ row.rowType === 'DOT_WATCH' ? (row.note || '-') : '-' }}
    </template>

    <template #col-createdAt="{ row }">
      {{ row.createdAt ? formatDateTime(row.createdAt) : '-' }}
    </template>

    <template #action="{ row }">
      <template v-if="row.rowType === 'WATCHLIST'">
        <el-button size="small" type="primary" link @click="emit('open-detail', row)">查看</el-button>
        <el-button size="small" type="danger" link @click="emit('delete-watchlist', row)">删除</el-button>
      </template>
      <template v-else>
        <el-button size="small" type="primary" link @click="emit('edit-watch', row)">编辑</el-button>
        <el-button size="small" type="warning" link @click="emit('renew-watch', row)">续期</el-button>
        <el-button size="small" type="danger" link @click="emit('remove-watch', row)">移除</el-button>
      </template>
    </template>
  </BaseTable>
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentStocksTable' })

import { reactive, ref } from 'vue'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import { StockQuoteCell } from '@/components/stock'
import { formatDateTime, formatPrice } from '@/utils/format'
import { watchTagLabel, watchTagType } from '@/constants/watchlistTag'
import { remainingHours } from '@/utils/doTWatchWindow'
import type { InvestmentStockRow } from '@/composables/useInvestmentStocks'

withDefaults(defineProps<{
  data: InvestmentStockRow[]
  columns: ColumnConfig[]
  loading?: boolean
  total?: number
  page?: number
  pageSize?: number
}>(), {
  loading: false,
  total: 0,
  page: 1,
  pageSize: 10,
})

const emit = defineEmits<{
  'selection-change': [rows: InvestmentStockRow[]]
  'page-change': [page: number]
  'size-change': [size: number]
  'open-detail': [row: InvestmentStockRow]
  'delete-watchlist': [row: InvestmentStockRow]
  'edit-watch': [row: InvestmentStockRow]
  'renew-watch': [row: InvestmentStockRow]
  'remove-watch': [row: InvestmentStockRow]
}>()

const tableRef = ref<InstanceType<typeof BaseTable> | null>(null)

defineExpose({ clearSelection: () => tableRef.value?.clearSelection() })

/** 仅关注行可勾选（批量添加自选只作用于关注） */
function selectable(row: InvestmentStockRow): boolean {
  return row.rowType === 'WATCHLIST'
}

/* ---------- 关注级别 / 关注状态 ---------- */
function watchLevelLabel(level?: string | null): string {
  if (level === 'ACTIVE') return '积极关注'
  if (level === 'CAUTION') return '谨慎关注'
  return '普通关注'
}

function watchLevelTagType(level?: string | null): 'success' | 'warning' | 'info' {
  if (level === 'ACTIVE') return 'success'
  if (level === 'CAUTION') return 'warning'
  return 'info'
}

function watchStatusLabel(status?: string | null): string {
  if (status === 'HOLDING') return '持有'
  if (status === 'PAST_HOLDING') return '过去持有'
  return '留意关注'
}

function watchStatusTagType(status?: string | null): 'success' | 'warning' | 'info' {
  if (status === 'HOLDING') return 'success'
  if (status === 'PAST_HOLDING') return 'info'
  return 'warning'
}

/** 积分颜色：正数红（看多偏好）、负数绿（走弱）、零中性 */
function scoreClass(score: number): string {
  if (score > 0) return 'score-cell--pos'
  if (score < 0) return 'score-cell--neg'
  return ''
}

/* ---------- 关注/持有原因展示与收起 ---------- */
const REASON_PREVIEW = 3
const expandedReasons = reactive(new Set<string>())

function reasonList(row: InvestmentStockRow): string[] {
  return (row.assessmentMet || []).map((m) => m.label)
}

function isReasonExpanded(stockCode: string): boolean {
  return expandedReasons.has(stockCode)
}

function toggleReasons(stockCode: string): void {
  expandedReasons.has(stockCode) ? expandedReasons.delete(stockCode) : expandedReasons.add(stockCode)
}

function displayReasons(row: InvestmentStockRow): string[] {
  const all = reasonList(row)
  return isReasonExpanded(row.stockCode) ? all : all.slice(0, REASON_PREVIEW)
}

/* ---------- 监听剩余时间着色 ---------- */
function remainingClass(row: InvestmentStockRow): string {
  if (row.monitorStatus === 'EXPIRED' || !row.monitorEndAt) return ''
  const hours = remainingHours(row.monitorEndAt)
  if (hours <= 1) return 'monitor-remaining--danger'
  if (hours <= 24) return 'monitor-remaining--warning'
  return ''
}
</script>

<style scoped>
.stock-cell {
  display: flex;
  flex-direction: column;
  line-height: 1.5;
}

.stock-code {
  font-size: 11px;
  color: var(--text-tertiary);
}

.ai-summary-cell {
  display: inline-block;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

/* 关注积分：正数红 / 负数绿 / 零中性（沿用 A 股红上绿下直觉） */
.score-cell--pos {
  color: var(--rise, #f56c6c);
  font-weight: 600;
}

.score-cell--neg {
  color: var(--fall, #67c23a);
}

.sub-text {
  font-size: 11px;
  color: var(--text-tertiary);
}

.monitor-remaining {
  font-size: 12px;
}

.monitor-remaining--warning {
  color: var(--el-color-warning);
  font-weight: 600;
}

.monitor-remaining--danger {
  color: var(--el-color-danger);
  font-weight: 600;
}
</style>
