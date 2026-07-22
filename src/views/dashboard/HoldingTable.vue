<!--
 * HoldingTable 持仓明细表格组件
 * 展示当前持仓列表，支持前端分页、上传快照、查看详情
-->
<template>
  <div>
    <!-- 第一行：搜索/筛选 -->
    <div style="padding: 12px 0 8px; display: flex; gap: 8px;">
      <el-input
        v-model="searchKeyword"
        placeholder="搜索股票代码或名称"
        clearable
        style="width: 240px;"
        @keyup.enter="handleSearch"
      />
      <el-select
        v-model="assessmentFilter"
        placeholder="股票评估"
        clearable
        style="width: 130px;"
        @change="handleSearch"
      >
        <el-option label="全部" value="" />
        <el-option
          v-for="opt in holdingStatusOptions"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>
      <el-select
        v-model="stockSourceFilter"
        placeholder="股票来源"
        clearable
        style="width: 130px;"
        @change="handleSearch"
      >
        <el-option label="全部" value="" />
        <el-option
          v-for="opt in stockSourceOptions"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>
      <el-button type="primary" @click="handleSearch">查询</el-button>
    </div>

    <!-- 第二行：总盈亏汇总 + 上传按钮 -->
    <div style="padding: 0 0 12px; display: flex; justify-content: space-between; align-items: center;">
      <div style="display: flex; align-items: center; gap: 16px;">
        <span style="font-size: 14px; color: var(--text-secondary);">总盈亏</span>
        <span :class="totalPnl >= 0 ? 'up' : 'down'" style="font-size: 18px; font-weight: 600;">
          {{ totalPnl >= 0 ? '+' : '' }}{{ formatMoney(totalPnl) }}
        </span>
        <span :class="totalPnl >= 0 ? 'up' : 'down'" style="font-size: 13px;">
          ({{ formatPercent(totalPnlRatio) }})
        </span>
      </div>
      <div style="display: flex; gap: 8px;">
        <el-button type="primary" :loading="uploading" @click="showUploadDialog">
          <el-icon><Upload /></el-icon>
          上传持有股票
        </el-button>
        <el-button type="success" :loading="aiUploading" @click="showAiDialog">
          <el-icon><Document /></el-icon>
          上传AI建议
        </el-button>
        <el-button type="primary" :loading="refreshing" @click="handleRefresh">
          <el-icon><Refresh /></el-icon>
          刷新数据
        </el-button>
      </div>
    </div>

    <!-- 持仓列表：使用 BaseTable 基础列表组件 -->
    <BaseTable
      show-index
      :columns="visibleColumnConfig"
      :data="currentPageData"
      :loading="loading"
      stripe
      show-actions
      :action-width="100"
      show-selection="false"
      :total="total"
      :page="page"
      :page-size="pageSize"
      :row-class-name="rowClassName"
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
    >
      <!-- 名称列：加粗显示 -->
      <template #col-stockName="{ row }">
        <strong>{{ row.stockName }}</strong>
      </template>
      <!-- 盈亏列：金额 + 百分比，涨跌样式 -->
      <template #col-unrealizedPnl="{ row }">
        <span :class="row.unrealizedPnl >= 0 ? 'up' : 'down'">
          {{ formatMoney(row.unrealizedPnl) }}
          <br />
          <span style="font-size: 11px;">({{ formatPercent(row.pnlRatio) }})</span>
        </span>
      </template>
      <!-- 股票评估列：使用 el-tag -->
      <template #col-holdingStatus="{ row }">
        <el-tag :type="statusTagType(row.holdingStatus)" size="small">
          {{ row.holdingStatus || '持有' }}
        </el-tag>
      </template>
      <!-- 危险状态列 -->
      <template #col-dangerLevel="{ row }">
        <el-tag v-if="row.dangerLevel === 'warning'" type="warning" size="small">注意</el-tag>
        <el-tag v-else-if="row.dangerLevel === 'danger'" type="danger" size="small">危险</el-tag>
        <span v-else>---</span>
      </template>
      <!-- 警戒线列 -->
      <template #col-warningLine="{ row }">
        {{ row.warningLine != null ? row.warningLine + '%' : '---' }}
      </template>
      <!-- 撤离线列 -->
      <template #col-withdrawalLine="{ row }">
        {{ row.withdrawalLine != null ? row.withdrawalLine + '%' : '---' }}
      </template>
      <!-- 回跌率列：始终以负数显示（回跌即亏损） -->
      <template #col-currentDrawdown="{ row }">
        <span :class="(row.currentDrawdown || 0) !== 0 ? 'down' : ''">
          {{ row.currentDrawdown != null ? -Math.abs(row.currentDrawdown) + '%' : '---' }}
        </span>
      </template>
      <!-- 股票来源列：双击编辑 -->
      <template #col-stockSource="{ row }">
        <span
          style="cursor: pointer; border-bottom: 1px dashed var(--text-secondary);"
          @dblclick="handleEditStockSource(row)"
        >
          {{ stockSourceOptions.find(o => o.value === row.stockSource)?.label || row.stockSource || '---' }}
        </span>
      </template>
      <!-- 操作列：详情按钮 -->
      <template #action="{ row }">
        <el-button size="small" type="primary" link @click="emit('detail', row.stockCode)">
          详情
        </el-button>
      </template>
      <!-- 底部左侧：列设置按钮（支持拖拽排序） -->
      <template #footer-prepend>
        <el-popover trigger="click" placement="top" :width="200" @show="initSortable" @hide="destroySortable">
          <template #reference>
            <el-button size="small">
              <el-icon><Setting /></el-icon>
              列设置
            </el-button>
          </template>
          <!-- 拖拽排序容器 -->
          <div ref="columnListRef" style="display: flex; flex-direction: column; gap: 2px;">
            <div
              v-for="col in allColumnOptions"
              :key="col.prop"
              :data-prop="col.prop"
              style="display: flex; align-items: center; gap: 4px; padding: 3px 0;"
            >
              <el-icon class="column-drag-handle"><Rank /></el-icon>
              <el-checkbox
                v-model="col.checked"
                :disabled="visibleCount === 1 && col.checked"
                @change="handleColumnChange"
              >
                {{ col.label }}
              </el-checkbox>
            </div>
            <el-divider style="margin: 4px 0;" />
            <el-button size="small" type="danger" link @click="handleResetColumns">
              重置为默认
            </el-button>
          </div>
        </el-popover>
      </template>
    </BaseTable>

    <!-- 编辑股票来源弹窗 -->
    <EditStockSourceDialog
      v-model="stockSourceDialogVisible"
      :row="editingStockRow"
      @confirm="handleStockSourceConfirm"
    />

    <!-- 上传快照弹窗 -->
    <el-dialog v-model="uploadDialogVisible" title="上传快照" width="600px" :close-on-click-modal="false" draggable resizable>
      <el-alert type="info" title="请将 data.md 的持仓数据粘贴到下方文本域中，点击提交即可上传" :closable="false" style="margin-bottom: 12px;" />
      <div style="margin-bottom: 12px;">
        <span style="display: inline-block; width: 80px; font-size: 14px;">快照日期：</span>
        <el-date-picker
          v-model="snapshotDate"
          type="date"
          placeholder="选择日期"
          value-format="YYYY-MM-DD"
          style="width: 200px;"
        />
      </div>
      <div style="margin-bottom: 12px;">
        <span style="display: inline-block; width: 80px; font-size: 14px;">标题：</span>
        <el-input
          v-model="uploadTitle"
          placeholder="可选，输入批次标题"
          style="width: 400px;"
        />
      </div>
      <el-input
        v-model="uploadContent"
        type="textarea"
        :rows="12"
        placeholder="证券代码 | 证券名称 | 持仓数量 | 最新价格（元） | 成本价（元）&#10;000333   | 美的集团 | 300      | 77.010         | 76.456"
        style="font-family: monospace;"
      />
      <template #footer>
        <el-button @click="uploadDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="uploading" @click="handleUpload">提交</el-button>
      </template>
    </el-dialog>

    <!-- 上传AI建议弹窗 -->
    <el-dialog v-model="aiDialogVisible" title="上传AI建议" width="600px" :close-on-click-modal="false" draggable resizable>
      <el-alert type="info" title="格式：证券代码 | 证券名称 | 建议 | 理由 | 评分，每行一条" :closable="false" style="margin-bottom: 12px;" />
      <div style="margin-bottom: 12px;">
        <span style="display: inline-block; width: 80px; font-size: 14px;">评估日期：</span>
        <el-date-picker
          v-model="aiDate"
          type="date"
          placeholder="选择日期"
          value-format="YYYY-MM-DD"
          style="width: 200px;"
        />
      </div>
      <el-input
        v-model="aiContent"
        type="textarea"
        :rows="12"
        placeholder="000333 | 美的集团 | 持有 | 业绩稳健 | 7&#10;002460 | 赣锋锂业 | 减仓 | 锂价下跌 | 4"
        style="font-family: monospace;"
      />
      <template #footer>
        <el-button @click="aiDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="aiUploading" @click="handleAiUpload">提交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Upload, Document, Setting, Refresh, Rank } from '@element-plus/icons-vue'
import Sortable from 'sortablejs'
import dayjs from 'dayjs'
import type { HoldingItem } from '@/types'
import type { ColumnConfig } from '@/components/base'
import { BaseTable } from '@/components/base'
import { formatMoney, formatPercent } from '@/utils/format'
import { uploadSnapshot, batchAiAssessment, updateStockSource, syncStockPrices } from '@/api/holding'
import { getDataDicts } from '@/api/dataDict'
import EditStockSourceDialog from './EditStockSourceDialog.vue'

const props = defineProps<{
  holdings: HoldingItem[]
  loading?: boolean
}>()

const emit = defineEmits<{
  refresh: []
  detail: [stockCode: string]
}>()

/** 拖拽排序实例和容器引用 */
const columnListRef = ref<HTMLElement | null>(null)
let sortableInstance: Sortable | null = null

const uploading = ref(false)
const uploadDialogVisible = ref(false)
const uploadTitle = ref('')
const uploadContent = ref('')
const snapshotDate = ref(dayjs().format('YYYY-MM-DD'))

const aiUploading = ref(false)
const aiDialogVisible = ref(false)
const aiContent = ref('')
const aiDate = ref(dayjs().format('YYYY-MM-DD'))

/** 刷新数据：先同步股价，再通知父组件重新拉取 */
const refreshing = ref(false)
async function handleRefresh() {
  refreshing.value = true
  try {
    await syncStockPrices()
    emit('refresh')
  } catch {
    // 同步失败不影响展示
  } finally {
    refreshing.value = false
  }
}

/** 搜索关键词 */
const searchKeyword = ref('')

/** 执行搜索（重置到第一页） */
function handleSearch() {
  page.value = 1
}

/** 股票评估筛选项（从数据字典加载） */
const assessmentFilter = ref('')

interface DictOption { label: string; value: string }
const holdingStatusOptions = ref<DictOption[]>([])

/** 股票来源筛选项 */
const stockSourceFilter = ref('')
const stockSourceOptions = ref<DictOption[]>([])

/** 从持仓数据汇总总盈亏 */
const totalPnl = computed(() => {
  return props.holdings.reduce((sum, h) => sum + (h.unrealizedPnl || 0), 0)
})

/** 总盈亏率 */
const totalPnlRatio = computed(() => {
  const totalCost = props.holdings.reduce((sum, h) => sum + (h.totalCost || 0), 0)
  if (totalCost <= 0) return 0
  return (totalPnl.value / totalCost) * 100
})

/* ────────── 自定义显示字段（支持拖拽排序）────────── */
/** localStorage key */
const STORAGE_KEY = 'holding-table-columns-visibility'

/** 所有可选列（prop + label + checked，按当前显示顺序排列） */
const allColumnOptions = ref<{ prop: string; label: string; checked: boolean }[]>([])

/** 可见列数量 */
const visibleCount = computed(() => allColumnOptions.value.filter(c => c.checked).length)

/**
 * 可见列配置（传给 BaseTable）
 * 按 allColumnOptions 的顺序取可见列，确保拖拽排序后表格实时更新
 */
const visibleColumnConfig = computed(() => {
  return allColumnOptions.value
    .filter(c => c.checked)
    .map(c => columns.find(col => col.prop === c.prop))
    .filter(Boolean) as ColumnConfig[]
})

/** 保存列配置（顺序 + 可见性）到 localStorage */
function saveColumnConfig() {
  const config = allColumnOptions.value.map(c => ({
    prop: c.prop,
    checked: c.checked,
  }))
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
}

/**
 * 初始化列选项
 * - 从 localStorage 恢复顺序和可见性
 * - 兼容旧格式（纯字符串数组）
 * - 新增列自动追加到末尾，默认可见
 */
function initColumnOptions() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')

  if (saved && Array.isArray(saved)) {
    // 兼容旧格式：纯字符串数组 → 升级为新格式
    if (saved.length > 0 && typeof saved[0] === 'string') {
      allColumnOptions.value = columns.map(col => ({
        prop: col.prop,
        label: col.label,
        checked: saved.includes(col.prop),
      }))
      saveColumnConfig()
      return
    }
    // 新格式：合并保存的顺序，新增列追加到末尾
    const savedProps = saved.map((s: { prop: string }) => s.prop)
    const newProps = columns
      .filter(c => !savedProps.includes(c.prop))
      .map(c => c.prop)
    const mergedProps = [...savedProps, ...newProps]
    allColumnOptions.value = mergedProps
      .map((prop: string) => {
        const savedItem = saved.find((s: { prop: string }) => s.prop === prop)
        const colDef = columns.find(c => c.prop === prop)
        return {
          prop,
          label: colDef?.label || prop,
          checked: savedItem ? savedItem.checked : true,
        }
      })
      .filter(Boolean)
  } else {
    // 无保存记录，按 columns 默认顺序全选
    allColumnOptions.value = columns.map(col => ({
      prop: col.prop,
      label: col.label,
      checked: true,
    }))
  }
}

/** 列选择变更：保存到 localStorage */
function handleColumnChange() {
  saveColumnConfig()
}

/** 重置列显示为默认（全部可见，恢复默认顺序） */
function handleResetColumns() {
  localStorage.removeItem(STORAGE_KEY)
  allColumnOptions.value = columns.map(col => ({
    prop: col.prop,
    label: col.label,
    checked: true,
  }))
}

/** 初始化 Sortable 拖拽排序实例（popover 弹出时调用） */
function initSortable() {
  if (!columnListRef.value || sortableInstance) return
  sortableInstance = Sortable.create(columnListRef.value, {
    animation: 200,
    handle: '.column-drag-handle',
    ghostClass: 'sortable-ghost',
    onEnd: () => {
      // 拖拽完成后，按 DOM 新顺序重排 allColumnOptions 数据源
      const items = columnListRef.value!.querySelectorAll('[data-prop]')
      const newOrder = Array.from(items).map(el => el.getAttribute('data-prop'))
      allColumnOptions.value = newOrder
        .map(prop => allColumnOptions.value.find(c => c.prop === prop))
        .filter(Boolean) as { prop: string; label: string; checked: boolean }[]
      saveColumnConfig()
    },
  })
}

/** 销毁 Sortable 实例（popover 关闭时调用） */
function destroySortable() {
  if (sortableInstance) {
    sortableInstance.destroy()
    sortableInstance = null
  }
}

// 组件卸载时清理拖拽实例
onUnmounted(() => {
  destroySortable()
})

/* ========== 编辑股票来源 ========== */

const stockSourceDialogVisible = ref(false)
const editingStockRow = ref<HoldingItem | null>(null)
function handleEditStockSource(row: HoldingItem) {
  editingStockRow.value = row
  stockSourceDialogVisible.value = true
}

async function handleStockSourceConfirm(stockCode: string, stockSource: string) {
  try {
    await updateStockSource(stockCode, stockSource)
    ElMessage.success('股票来源更新成功')
    stockSourceDialogVisible.value = false
    emit('refresh')
  } catch {
    ElMessage.error('更新失败')
  }
}

/** 加载数据字典选项 */
/** 初始化列选项（在 onMounted 中执行，因 columns 定义在下方） */
let columnsInitialized = false

// 加载持股状态数据字典 & 股票来源数据字典
onMounted(async () => {
  // 初始化列选项（确保 columns 已定义）
  if (!columnsInitialized) {
    initColumnOptions()
    columnsInitialized = true
  }
  try {
    const res = await getDataDicts('holding_status')
    holdingStatusOptions.value = (res.data || [])
      .filter((item: any) => item.dictLabel)
      .sort((a: any, b: any) => (a.sort || 0) - (b.sort || 0))
      .map((item: any) => ({ label: item.dictLabel, value: item.dictValue }))
  } catch {
    holdingStatusOptions.value = [
      { label: '持有', value: '持有' },
      { label: '试探', value: '试探' },
      { label: '稳定', value: '稳定' },
      { label: '紧急', value: '紧急' },
      { label: '撤离', value: '撤离' },
    ]
  }
  try {
    const res = await getDataDicts('stock_source')
    stockSourceOptions.value = (res.data || [])
      .filter((item: any) => item.dictLabel)
      .sort((a: any, b: any) => (a.sort || 0) - (b.sort || 0))
      .map((item: any) => ({ label: item.dictLabel, value: item.dictValue }))
  } catch {
    stockSourceOptions.value = []
  }
})

/** 根据搜索关键词、评估筛选过滤持仓数据，并按股票评估优先级排序 */
const filteredHoldings = computed(() => {
  let result = props.holdings
  const keyword = searchKeyword.value.trim().toLowerCase()
  if (keyword) {
    result = result.filter(h =>
      h.stockCode.toLowerCase().includes(keyword) ||
      h.stockName.toLowerCase().includes(keyword)
    )
  }
  if (assessmentFilter.value) {
    result = result.filter(h => h.holdingStatus === assessmentFilter.value)
  }
  if (stockSourceFilter.value) {
    result = result.filter(h => h.stockSource === stockSourceFilter.value)
  }
  // 按股票评估优先级排序：撤离(最高) > 紧急 > 稳定 > 试探 > 持有
  const statusPriority = { '撤离': 0, '紧急': 1, '稳定': 2, '试探': 3, '持有': 4 }
  return [...result].sort((a, b) => {
    const pa = statusPriority[a.holdingStatus] ?? 99
    const pb = statusPriority[b.holdingStatus] ?? 99
    return pa - pb
  })
})

/* 上传快照弹窗 */
function showUploadDialog() {
  uploadContent.value = ''
  uploadTitle.value = ''
  snapshotDate.value = dayjs().format('YYYY-MM-DD')
  uploadDialogVisible.value = true
}

async function handleUpload() {
  if (!uploadContent.value.trim()) {
    ElMessage.warning('请输入快照内容')
    return
  }
  uploading.value = true
  try {
    const res = await uploadSnapshot(uploadContent.value, snapshotDate.value, uploadTitle.value || undefined)
    ElMessage.success(res.data.message)
    uploadDialogVisible.value = false
    emit('refresh')
  } catch {
    ElMessage.error('上传快照失败，请检查格式')
  } finally {
    uploading.value = false
  }
}

/* 上传AI建议弹窗 */
function showAiDialog() {
  aiContent.value = ''
  aiDate.value = dayjs().format('YYYY-MM-DD')
  aiDialogVisible.value = true
}

async function handleAiUpload() {
  if (!aiContent.value.trim()) {
    ElMessage.warning('请输入AI建议内容')
    return
  }
  aiUploading.value = true
  try {
    const res = await batchAiAssessment(aiContent.value, aiDate.value)
    ElMessage.success(`成功导入 ${res.data.count} 条AI评估`)
    aiDialogVisible.value = false
    emit('refresh')
  } catch {
    ElMessage.error('上传AI建议失败，请检查格式')
  } finally {
    aiUploading.value = false
  }
}

/** 持股状态对应的 el-tag 类型 */
function statusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | '' {
  switch (status) {
    case '稳定': return 'success'
    case '紧急': return 'warning'
    case '撤离': return 'danger'
    case '试探': return 'info'
    default: return '' // 持有 = 蓝色
  }
}

/** 根据股票评估状态设置行背景色 */
function rowClassName({ row }: { row: HoldingItem }) {
  switch (row.holdingStatus) {
    case '稳定': return 'row-stable'
    case '注意': return 'row-urgent'
    case '紧急': return 'row-urgent'
    case '撤离': return 'row-exit'
    case '试探': return 'row-probe'
    default: return ''
  }
}

/** 前端分页状态 */
const page = ref(1)
const pageSize = ref(10)

/** 过滤后的总数 */
const total = computed(() => filteredHoldings.value.length)

/** 当外部 holdings 变化时重置分页并更新总数 */
watch(() => props.holdings.length, () => {
  page.value = 1
}, { immediate: true })

/** 当前页数据（前端分页） */
const currentPageData = computed(() => {
  const start = (page.value - 1) * pageSize.value
  const end = start + pageSize.value
  return filteredHoldings.value.slice(start, end)
})

/** 分页切换 */
function handlePageChange(p: number) {
  page.value = p
}

/** 每页条数变化：重置第一页 */
function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

/* 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'stockCode', label: '证券代码', width: 90 },
  { prop: 'stockName', label: '证券名称', width: 100 },
  { prop: 'holdingQuantity', label: '数量', width: 70, align: 'right' },
  { prop: 'avgCostPrice', label: '成本价', width: 90, align: 'right', formatter: (row) => formatMoney(row.avgCostPrice) },
  { prop: 'latestPrice', label: '现价', width: 90, align: 'right', formatter: (row) => formatMoney(row.latestPrice) },
  { prop: 'marketValue', label: '市值', width: 110, align: 'right', formatter: (row) => formatMoney(row.marketValue) },
  { prop: 'unrealizedPnl', label: '盈亏', width: 120, align: 'right' },
  { prop: 'holdingStatus', label: '股票评估', width: 85 },
  { prop: 'stockSource', label: '股票来源', width: 90 },
  { prop: 'warningLine', label: '警戒线', width: 80, align: 'right' },
  { prop: 'withdrawalLine', label: '撤离线', width: 80, align: 'right' },
  { prop: 'currentDrawdown', label: '回跌率', width: 100, align: 'right' },
  { prop: 'dangerLevel', label: '危险', width: 70 },
]
</script>

<style scoped>
.up { color: var(--danger); }
.down { color: var(--success); }

.el-table {
  padding: 8px 10px;
}

/* 拖拽手柄样式 */
.column-drag-handle {
  cursor: grab;
  color: var(--text-secondary);
  font-size: 14px;
  user-select: none;
  flex-shrink: 0;
}
.column-drag-handle:active {
  cursor: grabbing;
}
</style>

<style>
/* 股票评估行背景色 */
.el-table .row-stable {
  --el-table-tr-bg-color: var(--success-light);
}

/* 列设置拖拽幽灵占位样式 */
.sortable-ghost {
  opacity: 0.4;
  background: var(--el-color-primary-light-9);
  border-radius: 4px;
}
.el-table .row-urgent {
  --el-table-tr-bg-color: var(--warning-light);
}
.el-table .row-exit {
  --el-table-tr-bg-color: var(--danger-light);
}
.el-table .row-probe {
  --el-table-tr-bg-color: var(--info-light);
}
</style>
