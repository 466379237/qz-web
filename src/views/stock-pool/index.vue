<!--
 * 股池管理模块（按路由 meta.securityType 锁定股票/转债/ETF）
 * 展示对应类型标的，支持搜索、新增、删除、跳转详情
-->
<template>
  <ListPage>
    <!-- 顶部操作栏 -->
    <template #toolbar>
      <el-button type="primary" size="small" @click="handleAdd">+ {{ addButtonLabel }}</el-button>
    </template>

    <!-- 查询栏 -->
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <!-- 表格 -->
    <template #table>
      <BaseTable
        :columns="columns"
        :data="store.list"
        :loading="store.loading"
        stripe
        show-actions
        :action-width="120"
        :total="store.total"
        :page="store.page"
        :page-size="store.pageSize"
        @page-change="store.page = $event; store.fetchList()"
        @size-change="handleSizeChange"
        @sort-change="store.setSort"
      >
        <!-- 股票名称：可点击直达股池详情；代码以小字并排展示 -->
        <template #col-stockName="{ row }">
          <span class="stock-cell">
            <el-link type="primary" :underline="false" @click="handleDetail(row)">{{ row.stockName }}</el-link>
            <span class="stock-code">{{ row.stockCode }}</span>
          </span>
        </template>
        <!-- 股票评估：用 tag 展示 -->
        <template #col-stockStatus="{ row }">
          <el-tag v-if="row.stockStatus" :type="statusTagType(row.stockStatus)" size="small">
            {{ row.stockStatus }}
          </el-tag>
          <span v-else>持有</span>
        </template>
        <!-- 板块：多值用 tag 展示，默认收起（仅展示前几条），多余项可展开/收起 -->
        <template #col-industry="{ row }">
          <template v-if="sectorList(row.industry).length">
            <template v-for="name in displaySectors(row)" :key="name">
              <el-tag size="small" style="margin-right: 4px;">{{ name }}</el-tag>
            </template>
            <el-button
              v-if="sectorList(row.industry).length > SECTOR_PREVIEW"
              size="small"
              link
              type="primary"
              @click.stop="toggleSectors(row.stockCode)">{{ isExpanded(row.stockCode) ? '收起' : '展开' }}</el-button>
          </template>
          <span v-else>-</span>
        </template>
        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleDetail(row)">详情</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>
  </ListPage>

  <!-- 删除股池确认弹窗 -->
  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteConfirm"
  />

  <!-- 新增股池弹窗：一行一列展示，避免多列布局在窄弹窗中变形 -->
  <EditDialog
    v-model="createDialogVisible"
    :title="createDialogTitle"
    width="500px"
    :columns="1"
    submit-text="确定"
    :submitting="createSaving"
    :fields="createFields"
    :model="createForm"
    :rules="createRules"
    @confirm="handleCreateConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'StockPool' })

import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useStockPoolStore } from '@/stores/stockPool'
import { backfillSectors, getEtfTypes } from '@/api/stockPool'
import { ListPage, SearchBar, BaseTable, ConfirmDialog, EditDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import type { StockPoolItem } from '@/types'
import { formatMoney, formatPercent, formatPrice } from '@/utils/format'
import { getCachedDictOptions } from '@/composables/useDataDict'
import { STRATEGY_CONFIG_DEFAULTS, parsePullbackLinePackage } from '@/constants/strategyConfig'
import { getGridTradingDictKey } from '@/utils/gridTradingDict'

const route = useRoute()
const router = useRouter()

const store = useStockPoolStore()

/** 路由锁定的证券类型（STOCK / ETF / CB） */
const lockedSecurityType = computed(() => {
  const type = String(route.meta.securityType || 'STOCK').toUpperCase()
  return type === 'ETF' || type === 'CB' ? type : 'STOCK'
})

/** 类型中文名（用于按钮/弹窗文案） */
const securityTypeLabel = computed(() => {
  if (lockedSecurityType.value === 'ETF') return 'ETF'
  if (lockedSecurityType.value === 'CB') return '转债'
  return '股票'
})

const addButtonLabel = computed(() => `新增${securityTypeLabel.value}`)
const createDialogTitle = computed(() => `新增${securityTypeLabel.value}`)

/** 板块候选项：当前页列表已有板块去重合集（供筛选/新增下拉快速选择，仍可自由输入） */
const sectorOptions = computed(() => {
  const set = new Set<string>()
  for (const row of store.list) {
    for (const name of sectorList(row.industry)) set.add(name)
  }
  return Array.from(set).map(name => ({ label: name, value: name }))
})

/** 查询栏字段配置（证券类型由路由锁定；此处提供股票类型 / ETF 主动被动等筛选） */
const searchFields = computed<FieldConfig[]>(() => [
  { prop: 'stockCode', label: '股票代码', type: 'input', width: '150px', placeholder: '股票代码' },
  { prop: 'stockName', label: '股票名称', type: 'input', width: '150px', placeholder: '股票名称' },
  { prop: 'industry', label: '板块', type: 'tagsSelect', options: sectorOptions.value, width: '220px', placeholder: '选择/输入板块（可多选）' },
  { prop: 'stockSource', label: '股票来源', type: 'select', width: '140px', placeholder: '股票来源', dictKey: 'stock_source' },
  { prop: 'stockType', label: '类型', type: 'select', width: '140px', placeholder: '类型', dictKey: 'stock_type' },
  // ETF 主动/被动分类仅 ETF 页展示，且不落库（后端实时分类）
  ...(lockedSecurityType.value === 'ETF'
    ? [{
        prop: 'etfType',
        label: 'ETF类型',
        type: 'select',
        width: '120px',
        placeholder: '主动/被动',
        options: [
          { label: '主动', value: 'ACTIVE' },
          { label: '被动', value: 'PASSIVE' },
        ],
      } as FieldConfig]
    : []),
])

/** 查询条件 */
const filters = reactive({
  stockCode: '',
  stockName: '',
  industry: [] as string[],
  stockSource: '',
  stockType: '',
  etfType: '',
})

/** ETF 主动/被动分类映射（仅 ETF 页使用；key=代码） */
const etfTypeMap = ref<Record<string, string>>({})

/** 加载 ETF 分类：只读接口，失败静默（不影响列表主流程） */
async function loadEtfTypes() {
  if (lockedSecurityType.value !== 'ETF') {
    etfTypeMap.value = {}
    return
  }
  try {
    const res = await getEtfTypes()
    if (res.code === 0 && Array.isArray(res.data)) {
      const map: Record<string, string> = {}
      for (const item of res.data) map[item.stockCode] = item.etfType
      etfTypeMap.value = map
    }
  } catch (err) {
    console.error('加载 ETF 类型失败:', err)
  }
}

/** 持股状态 tag 类型映射 */
function statusTagType(status: string): 'success' | 'warning' | 'danger' | 'info' | '' {
  switch (status) {
    case '稳定': return 'success'
    case '紧急': return 'warning'
    case '撤离': return 'danger'
    case '欠缺': return 'danger'
    case '试探': return 'info'
    default: return ''
  }
}

/** 板块：逗号分隔串拆分为板块名数组（空值返回空数组） */
function sectorList(industry: string | undefined | null): string[] {
  return String(industry || '').split(',').map(s => s.trim()).filter(Boolean)
}

/** 板块收起时默认展示的条数 */
const SECTOR_PREVIEW = 3
/** 已展开板块的股票代码集合（默认收起，点击「展开」后加入） */
const expandedSectors = reactive(new Set<string>())

/** 是否已展开板块（无该记录时视为收起） */
function isExpanded(stockCode: string): boolean {
  return expandedSectors.has(stockCode)
}

/** 切换展开/收起状态 */
function toggleSectors(stockCode: string): void {
  expandedSectors.has(stockCode) ? expandedSectors.delete(stockCode) : expandedSectors.add(stockCode)
}

/** 当前展示的板块：收起时仅前 SECTOR_PREVIEW 条，展开时全部 */
function displaySectors(row: StockPoolItem): string[] {
  const all = sectorList(row.industry)
  return isExpanded(row.stockCode) ? all : all.slice(0, SECTOR_PREVIEW)
}

/** 表格列配置（展示 stock_pool 主要字段；类型已由菜单锁定故不展示） */
const columns = computed<ColumnConfig[]>(() => [
  // --- 基本信息 ---
  { prop: 'stockName', label: '股票名称', minWidth: 140, fixed: true, sortable: 'custom' },
  { prop: 'version', label: '本轮次数', width: 90, align: 'center',
    formatter: (row) => (row.version ?? 0) + 1 },
  { prop: 'stockType', label: '类型', width: 90, dictKey: 'stock_type' },

  // --- 持仓数据 ---
  { prop: 'quantity', label: '持仓数量', width: 90, align: 'right',
    formatter: (row) => row.quantity ?? '-', sortable: 'custom' },
  { prop: 'costPrice', label: '成本价', width: 100, align: 'right',
    formatter: (row) => (row.costPrice != null ? `¥${formatPrice(row.costPrice, row.stockCode)}` : '-'), sortable: 'custom' },
  { prop: 'latestPrice', label: '最新价', width: 100, align: 'right',
    formatter: (row) => (row.latestPrice != null ? `¥${formatPrice(row.latestPrice, row.stockCode)}` : '-'), sortable: 'custom' },
  { prop: 'marketValue', label: '市值', width: 120, align: 'right',
    formatter: (row) => formatMoney(row.marketValue), sortable: 'custom' },

  // --- 盈亏指标 ---
  {
    prop: 'unrealizedPnl', label: '盈亏', width: 130, align: 'right', sortable: 'custom',
    formatter: (row) => {
      if (row.unrealizedPnl == null) return '-'
      const pnlStr = formatMoney(row.unrealizedPnl)
      const ratioStr = row.pnlRatio != null ? `(${formatPercent(row.pnlRatio)})` : ''
      return `${pnlStr} ${ratioStr}`
    }
  },
  { prop: 'highestProfit', label: '最高盈利', width: 110, align: 'right',
    formatter: (row) => row.highestProfit != null ? formatMoney(row.highestProfit) : '-', sortable: 'custom' },
  { prop: 'currentDrawdown', label: '当前跌落', width: 100, align: 'right',
    formatter: (row) => row.currentDrawdown != null ? `${row.currentDrawdown}%` : '-', sortable: 'custom' },
  { prop: 'highestPrice', label: '最高价', width: 100, align: 'right',
    formatter: (row) => (row.highestPrice != null ? `¥${formatPrice(row.highestPrice, row.stockCode)}` : '-'), sortable: 'custom' },

  // --- 风控配置 ---
  { prop: 'warningLine', label: '警戒线(%)', width: 100, align: 'right',
    formatter: (row) => row.warningLine ? `${row.warningLine}%` : '-', sortable: 'custom' },
  { prop: 'withdrawalLine', label: '撤离线(%)', width: 100, align: 'right',
    formatter: (row) => row.withdrawalLine ? `${row.withdrawalLine}%` : '-', sortable: 'custom' },

  // --- 风控价格 ---
  { prop: 'warningPrice', label: '警戒价格', width: 110, align: 'right',
    formatter: (row) => (row.warningPrice ? `¥${formatPrice(row.warningPrice, row.stockCode)}/股` : '-'), sortable: 'custom' },
  { prop: 'withdrawalPrice', label: '撤离价格', width: 110, align: 'right',
    formatter: (row) => (row.withdrawalPrice ? `¥${formatPrice(row.withdrawalPrice, row.stockCode)}/股` : '-'), sortable: 'custom' },

  // --- 状态 & 元数据 ---
  // ETF 页额外展示主动/被动分类（后端东财基金类型识别，只读；10 分钟缓存）
  ...(lockedSecurityType.value === 'ETF'
    ? [{
        prop: 'etfType',
        label: 'ETF类型',
        width: 90,
        formatter: (row: any) => {
          const type = etfTypeMap.value[row.stockCode]
          if (type === 'ACTIVE') return '主动'
          if (type === 'PASSIVE') return '被动'
          return '-'
        },
      }]
    : []),
  { prop: 'stockSource', label: '股票来源', width: 100,
    formatter: (row) => {
      if (!row.stockSource) return '-'
      const opts = getCachedDictOptions('stock_source')
      const found = opts.find(o => o.value === row.stockSource)
      return found ? found.label : row.stockSource
    }
  },
  // 股价趋势：连涨/连跌/横盘 第N天
  {
    prop: 'trendType', label: '股价趋势', width: 120, align: 'center', sortable: 'custom',
    formatter: (row) => {
      if (!row.trendType || row.trendType === '无') return '-'
      return `${row.trendType} 第${row.trendDays}天`
    }
  },
  { prop: 'stockStatus', label: '股票评估', width: 90, sortable: 'custom' },
  {
    prop: 'dangerLevel', label: '危险等级', width: 90, sortable: 'custom',
    formatter: (row) => {
      if (row.dangerLevel === 'danger') return '危险⚠'
      if (row.dangerLevel === 'warning') return '注意'
      return '安全'
    }
  },
  { prop: 'industry', label: '板块', width: 140, sortable: 'custom' },
  { prop: 'note', label: '备注', minWidth: 150, formatter: (row) => row.remark || row.note || '-' },
  // --- 交易策略 ---
  // 网格交易字典键根据证券类型动态计算
  { prop: 'gridTrading', label: '网格交易', width: 90, dictKey: getGridTradingDictKey(lockedSecurityType.value) },
  { prop: 'tradingStrategy', label: '交易策略', width: 90, dictKey: 'trading_strategy' },
])

/** 组装列表查询参数（始终带上锁定类型） */
function buildListParams() {
  return {
    stockCode: filters.stockCode || undefined,
    stockName: filters.stockName || undefined,
    industry: filters.industry?.length ? filters.industry.join(',') : undefined,
    stockSource: filters.stockSource || undefined,
    stockType: filters.stockType || undefined,
    // ETF类型仅在 ETF 页传参，避免影响股票/转债查询
    etfType: lockedSecurityType.value === 'ETF' ? (filters.etfType || undefined) : undefined,
    securityType: lockedSecurityType.value,
  }
}

/** 查询 */
function handleSearch() {
  store.page = 1
  store.fetchList(buildListParams())
}

/** 重置 */
function handleReset() {
  filters.stockCode = ''
  filters.stockName = ''
  filters.industry = []
  filters.stockSource = ''
  filters.stockType = ''
  filters.etfType = ''
  store.page = 1
  store.fetchList(buildListParams())
}

/** 每页条数变化 */
function handleSizeChange(size: number) {
  store.pageSize = size
  store.page = 1
  store.fetchList()
}

/** 新增 */
const createDialogVisible = ref(false)
const createForm = reactive({
  stockCode: '',
  stockName: '',
  pullbackLinePackage: '40_70',
  warningLine: 40,
  withdrawalLine: 70,
  stockStatus: '持有',
  stockType: 'NORMAL',
  industry: [] as string[],
  stockSource: '',
  note: '',
  tradingStrategy: '',
})
const createSaving = ref(false)

/** 新增弹窗字段配置：一行一列展示；只保留基础字段 + 策略字段（到备注为止），备注之后的条件交易/渠道商字段已移除 */
const createFields = computed<FieldConfig[]>(() => [
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '股票代码' },
  { prop: 'stockName', label: '股票名称', type: 'input', placeholder: '股票名称' },
  { prop: 'pullbackLinePackage', label: '回跌线套餐', type: 'select', dictKey: 'pullback_line', placeholder: '选择套餐', clearable: false },
  { prop: 'warningLine', label: '警戒线(%)', type: 'display' },
  { prop: 'withdrawalLine', label: '撤离线(%)', type: 'display' },
  { prop: 'stockStatus', label: '持股状态', type: 'select', dictKey: 'holding_status', placeholder: '选择持股状态' },
  { prop: 'stockType', label: '类型', type: 'select', dictKey: 'stock_type', placeholder: '选择股票类型' },
  { prop: 'industry', label: '板块', type: 'tagsSelect', options: sectorOptions.value, placeholder: '选择/输入板块（可多选，留空自动获取）' },
  { prop: 'stockSource', label: '股票来源', type: 'select', dictKey: 'stock_source', placeholder: '选择股票来源' },
  { prop: 'tradingStrategy', label: '交易策略', type: 'select', dictKey: 'trading_strategy', placeholder: '选择交易策略' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '备注信息' },
])

const createRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
}

/* 回跌线套餐联动：选择套餐时自动填充警戒线/撤离线 */
watch(() => createForm.pullbackLinePackage, (val) => {
  const parsed = parsePullbackLinePackage(val)
  if (parsed) {
    createForm.warningLine = parsed.warningLine
    createForm.withdrawalLine = parsed.withdrawalLine
  }
})

function handleAdd() {
  createForm.stockCode = ''
  createForm.stockName = ''
  // industry 为多选数组，需显式创建新数组，避免操作共享的默认数组引用
  Object.assign(createForm, { ...STRATEGY_CONFIG_DEFAULTS, industry: [] })
  createDialogVisible.value = true
}

async function handleCreateConfirm() {
  createSaving.value = true
  try {
    await store.createItem({
      stockCode: createForm.stockCode,
      stockName: createForm.stockName,
      securityType: lockedSecurityType.value,
      warningLine: createForm.warningLine,
      withdrawalLine: createForm.withdrawalLine,
      stockStatus: createForm.stockStatus,
      stockType: createForm.stockType || 'NORMAL',
      industry: createForm.industry?.length ? createForm.industry.join(',') : undefined,
      stockSource: createForm.stockSource || undefined,
      note: createForm.note || undefined,
      tradingStrategy: createForm.tradingStrategy || undefined,
    })
    ElMessage.success('创建成功')
    createDialogVisible.value = false
  } catch {
    ElMessage.error('创建失败')
  } finally {
    createSaving.value = false
  }
}

/** 详情跳转（带上类型便于侧边栏高亮） */
function handleDetail(row: StockPoolItem) {
  router.push({
    name: 'StockPoolDetail',
    query: {
      stockCode: row.stockCode,
      securityType: row.securityType || lockedSecurityType.value,
    },
  })
}

/** 删除 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<StockPoolItem | null>(null)
const deleteMessage = ref('')

function handleDelete(row: StockPoolItem) {
  deleteTarget.value = row
  deleteMessage.value = `确定从股池中删除「${row.stockName}」吗？`
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  if (!deleteTarget.value) return
  try {
    await store.deleteItem(deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/** 补齐板块：对板块为空的股票批量从东财拉取（耗时较长，loading 防重复提交） */
const backfillingRef = ref(false)
async function handleBackfillSectors() {
  backfillingRef.value = true
  try {
    const res = await backfillSectors()
    ElMessage.success(`检查 ${res.data.checked} 只，已补齐 ${res.data.filled} 只股票板块`)
    store.fetchList(buildListParams())
  } catch (err: any) {
    ElMessage.error(err?.message || '补齐板块失败')
  } finally {
    backfillingRef.value = false
  }
}

/** 切换证券类型子菜单时重新加载列表 */
watch(lockedSecurityType, () => {
  filters.stockCode = ''
  filters.stockName = ''
  filters.industry = []
  filters.stockSource = ''
  filters.stockType = ''
  filters.etfType = ''
  store.page = 1
  store.fetchList(buildListParams())
  loadEtfTypes()
})

onMounted(() => {
  store.fetchList(buildListParams())
  loadEtfTypes()
})
</script>
