<!--
 * 做T持股列表（持仓详情页做T专属模块）
 * 口径：仅展示未完成（OPEN/PARTIAL）且未转基数的做T记录；
 * 转换规则：正T剩余增加基数、反T待回买减少基数，转换后由父级刷新列表。
-->
<template>
  <div class="dot-holdings">
    <div class="dot-holdings__toolbar">
      <span class="dot-holdings__hint">
        做T数为临时持股，可转为基数（正T增加基数、反T减少基数）
      </span>
      <el-button
        type="primary"
        size="small"
        :disabled="!selectedIds.length || converting"
        :loading="converting"
        @click="handleConvert(selectedRows)"
      >
        {{ SHARE_QUANTITY_LABEL.convertBatch }}{{ selectedIds.length ? `（${selectedIds.length}）` : '' }}
      </el-button>
    </div>

    <BaseTable
      :columns="columns"
      :data="items"
      :loading="loading"
      stripe
      show-selection
      row-key="id"
      show-actions
      :action-width="140"
      :show-pagination="false"
      @selection-change="handleSelectionChange"
    >
      <template #col-direction="{ row }">
        <el-tag size="small" :type="row.direction === 'BUY_FIRST' ? 'danger' : 'success'">
          {{ DOT_DIRECTION_META[row.direction as DoTDirection]?.shortLabel || row.direction }}
        </el-tag>
      </template>
      <template #col-openPrice="{ row }">
        ¥{{ formatPrice(row.openPrice, stockCode) }}
      </template>
      <template #col-remainingQty="{ row }">
        <span :class="row.direction === 'BUY_FIRST' ? 'up' : 'down'">
          {{ row.direction === 'BUY_FIRST' ? '+' : '-' }}{{ row.remainingQty }}
        </span>
      </template>
      <template #col-status="{ row }">
        <el-tag size="small" :type="dotStatusTagType(row.status as DoTStatus)">
          {{ DOT_STATUS_META[row.status as DoTStatus]?.label || row.status }}
        </el-tag>
      </template>
      <template #action="{ row }">
        <el-button size="small" type="primary" link :disabled="converting" @click="handleConvert([row])">
          {{ SHARE_QUANTITY_LABEL.convert }}
        </el-button>
        <el-button size="small" link @click="emit('view', row.id)">
          明细
        </el-button>
      </template>
    </BaseTable>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTHoldingsPanel' })

import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import { formatPrice } from '@/utils/format'
import { DOT_DIRECTION_META, DOT_STATUS_META, dotStatusTagType } from '@/constants/doT'
import { SHARE_QUANTITY_LABEL } from '@/constants/buyPlan'
import type { DoTHoldingItem } from '@/types'
import type { DoTDirection, DoTStatus } from '@/types/doT'

const props = defineProps<{
  items: DoTHoldingItem[]
  loading?: boolean
  converting?: boolean
  stockCode: string
  /** 当前基数；null 表示尚未建立基数 */
  baseQty: number | null
}>()

const emit = defineEmits<{
  convert: [recordIds: number[]]
  view: [recordId: number]
}>()

const selectedRows = ref<DoTHoldingItem[]>([])
const selectedIds = computed(() => selectedRows.value.map((row) => row.id))

/** 选中条目的正T/反T分项与净变动（与后端 delta 同口径） */
const selectedDelta = computed(() => selectedRows.value.reduce(
  (sum, row) => sum + (row.direction === 'BUY_FIRST' ? row.remainingQty : -row.remainingQty),
  0,
))
const selectedBuyQty = computed(() => selectedRows.value
  .filter((row) => row.direction === 'BUY_FIRST')
  .reduce((sum, row) => sum + row.remainingQty, 0))
const selectedSellQty = computed(() => selectedRows.value
  .filter((row) => row.direction === 'SELL_FIRST')
  .reduce((sum, row) => sum + row.remainingQty, 0))

function handleSelectionChange(rows: DoTHoldingItem[]) {
  selectedRows.value = rows
}

// 列表变更（转换/抽屉刷新）后清空本地选中，避免批量按钮仍按已移除条目计数
watch(() => props.items, () => { selectedRows.value = [] })

/** 单条/批量转换：先做本地口径校验与二次确认，再交给父级调接口 */
async function handleConvert(rows: DoTHoldingItem[]) {
  if (!rows.length || props.converting) return
  if (props.baseQty == null) {
    ElMessage.warning('该股票尚未建立基数，请先在个人复盘页设为基数')
    return
  }
  const delta = rows.reduce(
    (sum, row) => sum + (row.direction === 'BUY_FIRST' ? row.remainingQty : -row.remainingQty),
    0,
  )
  const nextBaseQty = props.baseQty + delta
  if (nextBaseQty <= 0) {
    ElMessage.warning('转换后基数需大于 0，请检查反T待回买数量')
    return
  }
  const buyQty = rows
    .filter((row) => row.direction === 'BUY_FIRST')
    .reduce((sum, row) => sum + row.remainingQty, 0)
  const sellQty = rows
    .filter((row) => row.direction === 'SELL_FIRST')
    .reduce((sum, row) => sum + row.remainingQty, 0)
  const sign = delta >= 0 ? '+' : ''
  try {
    await ElMessageBox.confirm(
      `正T +${buyQty} 股 / 反T -${sellQty} 股，本次净变动 ${sign}${delta} 股；`
      + `基数：${props.baseQty} → ${nextBaseQty} 股。转换后对应做T记录将从做T列表移除。`,
      '做T数转基数',
      { type: 'warning', confirmButtonText: '确认转换', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  emit('convert', rows.map((row) => row.id))
}

/** 表格列（数量/价格/状态走具名插槽渲染） */
const columns: ColumnConfig[] = [
  { prop: 'direction', label: '方向', width: 90 },
  { prop: 'tradeDate', label: '成交日', width: 110 },
  { prop: 'openPrice', label: '首腿价', width: 100, align: 'right' },
  { prop: 'openQty', label: '首腿数量', width: 95, align: 'right' },
  { prop: 'closeQty', label: '已回补', width: 90, align: 'right' },
  { prop: 'remainingQty', label: '剩余做T数', width: 105, align: 'right' },
  { prop: 'status', label: '状态', width: 90 },
  { prop: 'note', label: '备注', minWidth: 120 },
]
</script>

<style scoped>
.dot-holdings__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.dot-holdings__hint {
  font-size: 12px;
  color: var(--text-secondary);
}

.up { color: var(--rise); font-weight: 600; }
.down { color: var(--fall); font-weight: 600; }
</style>
