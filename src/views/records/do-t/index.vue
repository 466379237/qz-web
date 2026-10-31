<!--
 * 日内做T 记录列表（P0）
 * 服务端分页 + 白名单排序；筛选条件与顶部统计条同口径；
 * 明细弹窗与抽屉为第三批共用组件，本页不新增第二套弹窗。
-->
<template>
  <ListPage title="日内做T 记录">
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset">
        <template #extra>
          <el-button @click="openWatchAdd">添加监听</el-button>
          <el-button type="primary" :disabled="!hasSelection" @click="openBatchMark">
            批量标记条件单
          </el-button>
        </template>
        <template v-if="hasSelection" #bottom>
          <div class="dot-record__selection">
            已选 {{ selectedRows.length }} 项（单次最多 100 条）
          </div>
        </template>
      </SearchBar>
    </template>

    <template #extra>
      <DoTStatsBar :stats="statsRef" :loading="statsLoadingRef" />
      <!-- 监听名单：维护「准备做T」但当日还没有做T 记录的股票（P0 只落名单，行情待 P1） -->
      <DoTWatchList ref="watchRef" @changed="refresh" />
    </template>

    <template #table>
      <BaseTable
        ref="tableRef"
        :columns="columns"
        :data="recordsRef"
        :loading="loadingRef"
        :total="totalRef"
        :page="page"
        :page-size="pageSize"
        :page-sizes="PAGE_SIZES"
        stripe
        show-selection
        show-actions
        :action-width="220"
        @selection-change="handleSelectionChange"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
        @sort-change="handleSortChange"
      >
        <template #col-stockName="{ row }">
          <span class="dot-record__stock">
            <el-button link type="primary" class="dot-record__name" @click="openDetail(row)">
              {{ row.stockName }}
            </el-button>
            <span class="dot-record__code">{{ row.stockCode }}</span>
          </span>
        </template>

        <template #col-direction="{ row }">
          <el-tag size="small" :type="directionMeta(row.direction).tagType">
            {{ directionMeta(row.direction).shortLabel }}
          </el-tag>
        </template>

        <template #col-openPrice="{ row }">
          <span class="num">{{ formatPrice(row.openPrice, row.stockCode) }}</span>
          <div class="dot-record__sub">× {{ row.openQty }} 股</div>
        </template>

        <template #col-breakevenClosePrice="{ row }">
          <span class="num">{{ formatPrice(row.breakevenClosePrice, row.stockCode) }}</span>
          <div class="dot-record__sub num">{{ formatPrice(row.targetClosePrice, row.stockCode) }}</div>
        </template>

        <template #col-closeQty="{ row }">{{ row.closeQty }} / {{ row.openQty }}</template>

        <template #col-status="{ row }">
          <el-tag size="small" :type="dotStatusTagType(row.status)">
            {{ dotStatusLabel(row.status, row.direction) }}
          </el-tag>
          <div class="dot-record__sub">{{ dotConditionLabel(row.conditionOrderStatus) }}</div>
        </template>

        <template #col-realizedProfit="{ row }">
          <span :class="profitClass(row.realizedProfit)">
            {{ row.realizedProfit == null ? '-' : formatMoney(row.realizedProfit) }}
          </span>
          <div class="dot-record__sub num">{{ formatProfitRate(row.realizedProfitRate) }}</div>
        </template>

        <template #col-quote>
          <span class="dot-record__pending" title="待接入行情（P0 不展示实时价格）">-</span>
        </template>

        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="openDetail(row)">详情</el-button>
          <el-button
            v-if="isActiveStatus(row.status)"
            size="small"
            type="primary"
            link
            @click="openDrawer(row)"
          >
            {{ directionMeta(row.direction).closeSideLabel }}
          </el-button>
          <el-button size="small" link @click="openSingleMark(row)">条件单</el-button>
          <el-button
            v-if="isActiveStatus(row.status)"
            size="small"
            type="warning"
            link
            @click="closeRow(row)"
          >
            结束
          </el-button>
        </template>
      </BaseTable>
    </template>

    <template #dialog>
      <DoTStockDetailDialog
        v-model="detailVisible"
        :record-id="detailRecordId"
        @fill="openDrawer"
        @close="closeRow"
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
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'RecordDoT' })

import { computed, reactive, ref } from 'vue'
import { ListPage, SearchBar, BaseTable } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import DoTStockDetailDialog from '@/components/do-t/DoTStockDetailDialog.vue'
import DoTPanelDrawer from '@/components/do-t/DoTPanelDrawer.vue'
import DoTConditionMarkDialog from './components/DoTConditionMarkDialog.vue'
import DoTStatsBar from './components/DoTStatsBar.vue'
import DoTWatchList from './components/DoTWatchList.vue'
import { useDoTListPage } from '@/composables/useDoTListPage'
import {
  DOT_CONDITION_META,
  DOT_DIRECTION_META,
  DOT_STATUS_META,
  dotConditionLabel,
  dotStatusLabel,
  dotStatusTagType,
  isActiveStatus,
} from '@/constants/doT'
import { formatMoney, formatPrice } from '@/utils/format'
import { formatProfitRate, profitClass } from '@/utils/doT'
import type { DoTConditionOrderStatus, DoTDirection, DoTRecord, DoTStatus } from '@/types/doT'

const {
  loadingRef,
  recordsRef,
  totalRef,
  statsRef,
  statsLoadingRef,
  filters,
  page,
  pageSize,
  selectedRows,
  PAGE_SIZES,
  handleSearch,
  handleReset,
  handlePageChange,
  handleSizeChange,
  handleSortChange,
  handleSelectionChange,
  closeRow,
  refresh,
} = useDoTListPage()

/** 是否有勾选（批量标记按钮与选中提示共用） */
const hasSelection = computed(() => selectedRows.value.length > 0)

/* ---------- 筛选字段（方向/状态/日期/条件单/股票代码） ---------- */
const STATUS_FILTER_OPTIONS = (Object.keys(DOT_STATUS_META) as DoTStatus[]).map((value) => ({
  value,
  label: DOT_STATUS_META[value].label,
}))
const CONDITION_FILTER_OPTIONS = (Object.keys(DOT_CONDITION_META) as DoTConditionOrderStatus[]).map((value) => ({
  value,
  label: DOT_CONDITION_META[value].label,
}))

const searchFields: FieldConfig[] = [
  {
    prop: 'direction',
    label: '方向',
    type: 'select',
    width: '120px',
    options: [
      { label: '反T', value: 'SELL_FIRST' },
      { label: '正T', value: 'BUY_FIRST' },
    ],
  },
  { prop: 'status', label: '状态', type: 'select', width: '120px', options: STATUS_FILTER_OPTIONS },
  { prop: 'dateRange', label: '交易日', type: 'dateRange', width: '240px' },
  { prop: 'conditionOrderStatus', label: '条件单', type: 'select', width: '120px', options: CONDITION_FILTER_OPTIONS },
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '如 600000', width: '120px' },
]

/* ---------- 表格列 ---------- */
const columns: ColumnConfig[] = [
  { prop: 'tradeDate', label: '交易日', width: 110, sortable: 'custom' },
  { prop: 'stockName', label: '股票', minWidth: 120 },
  { prop: 'direction', label: '方向', width: 80 },
  { prop: 'openPrice', label: '首腿', minWidth: 110, sortable: 'custom' },
  { prop: 'breakevenClosePrice', label: '不亏 / 目标', minWidth: 120 },
  { prop: 'closeQty', label: '已回补', width: 90 },
  { prop: 'status', label: '状态', width: 110 },
  { prop: 'realizedProfit', label: '净收益', width: 100, align: 'right', sortable: 'custom' },
  { prop: 'quote', label: '现价', width: 60 },
]

/** 方向元数据（模板内避免写复杂表达式） */
function directionMeta(direction: DoTDirection) {
  return DOT_DIRECTION_META[direction] ?? DOT_DIRECTION_META.SELL_FIRST
}

/* ---------- 明细 / 抽屉 / 条件单弹窗 ---------- */
const detailVisible = ref(false)
const detailRecordId = ref<number | null>(null)

const drawerVisible = ref(false)
const drawerStock = reactive({ code: '', name: '' })
const drawerDirection = ref<DoTDirection>('SELL_FIRST')
const drawerRecordId = ref<number | null>(null)

const markVisible = ref(false)
const markIds = ref<number[]>([])
const markNames = ref('')

const tableRef = ref<InstanceType<typeof BaseTable> | null>(null)

function openDetail(row: DoTRecord) {
  detailRecordId.value = row.id
  detailVisible.value = true
}

/** 行内/明细弹窗的「登记第二腿」：聚焦到该记录并进入回补表单 */
function openDrawer(row: DoTRecord) {
  drawerStock.code = row.stockCode
  drawerStock.name = row.stockName
  drawerDirection.value = row.direction
  drawerRecordId.value = row.id
  drawerVisible.value = true
}

function openSingleMark(row: DoTRecord) {
  markIds.value = [row.id]
  markNames.value = ''
  markVisible.value = true
}

function openBatchMark() {
  const rows = selectedRows.value.slice(0, 100)
  markIds.value = rows.map((row) => row.id)
  markNames.value = rows.slice(0, 5).map((row) => row.stockName).join('、')
  if (rows.length > 5) markNames.value += ' 等'
  markVisible.value = true
}

/** 批量成功：清空勾选（BaseTable 内部选择态）并刷新列表与统计 */
function handleMarkSuccess() {
  tableRef.value?.clearSelection()
  refresh()
}

/* ---------- 监听名单（区块内部自带添加/编辑弹窗与移除确认） ---------- */
const watchRef = ref<InstanceType<typeof DoTWatchList> | null>(null)

function openWatchAdd() {
  watchRef.value?.openAdd()
}
</script>

<style scoped>
.dot-record__selection {
  padding-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-record__stock {
  display: flex;
  flex-direction: column;
  line-height: 1.4;
}

.dot-record__name {
  padding: 0;
  font-size: 13px;
  font-weight: 600;
}

.dot-record__code,
.dot-record__sub {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-record__pending {
  color: var(--text-tertiary);
}
</style>
