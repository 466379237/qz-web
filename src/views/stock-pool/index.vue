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
        action-width="120"
        :total="store.total"
        :page="store.page"
        :page-size="store.pageSize"
        @page-change="store.page = $event; store.fetchList()"
        @size-change="handleSizeChange"
        @sort-change="store.setSort"
      >
        <!-- 股票评估：用 tag 展示 -->
        <template #col-stockStatus="{ row }">
          <el-tag v-if="row.stockStatus" :type="statusTagType(row.stockStatus)" size="small">
            {{ row.stockStatus }}
          </el-tag>
          <span v-else>持有</span>
        </template>
        <!-- 行业：多值用 tag 展示 -->
        <template #col-industry="{ row }">
          <template v-if="row.industry">
            <el-tag
              v-for="code in industryList(row.industry)"
              :key="code"
              size="small"
              style="margin-right: 4px;"
            >
              {{ industryLabel(code) }}
            </el-tag>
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

  <!-- 新增股池弹窗 -->
  <EditDialog
    v-model="createDialogVisible"
    :title="createDialogTitle"
    width="500px"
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
import { ListPage, SearchBar, BaseTable, ConfirmDialog, EditDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import type { StockPoolItem } from '@/types'
import { formatMoney, formatPercent } from '@/utils/format'
import { useDictOptions, getCachedDictOptions } from '@/composables/useDataDict'
import { useStrategyConfig } from '@/composables/useStrategyConfig'
import { STRATEGY_CONFIG_FIELDS, STRATEGY_CONFIG_DEFAULTS, parsePullbackLinePackage, CHANNEL_CONFIG_FIELDS, CHANNEL_FIELD_PROPS, isChannelStockSource } from '@/constants/strategyConfig'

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

/** 查询栏字段配置（类型由路由锁定，不再提供筛选） */
const searchFields: FieldConfig[] = [
  { prop: 'stockCode', label: '证券代码', type: 'input', width: '150px', placeholder: '证券代码' },
  { prop: 'stockName', label: '证券名称', type: 'input', width: '150px', placeholder: '证券名称' },
  { prop: 'industry', label: '行业', type: 'dictPicker', dictKey: 'industry', multiple: true, width: '220px', placeholder: '选择行业（可多选）' },
  { prop: 'stockSource', label: '股票来源', type: 'select', width: '140px', placeholder: '股票来源', dictKey: 'stock_source' },
]

/** 查询条件 */
const filters = reactive({
  stockCode: '',
  stockName: '',
  industry: [] as string[],
  stockSource: '',
})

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

/** 行业：逗号分隔串拆分为字典值数组（空值返回空数组） */
function industryList(industry: string): string[] {
  return String(industry || '').split(',').map(s => s.trim()).filter(Boolean)
}

/** 行业字典选项（挂载时自动加载，保证标签响应式回显） */
const { options: industryOptions } = useDictOptions('industry')

/** 行业：字典值 → 字典标签（未匹配时显示原值） */
function industryLabel(code: string): string {
  const found = industryOptions.value.find(o => o.value === code)
  return found ? found.label : code
}

/** 表格列配置（展示 stock_pool 主要字段；类型已由菜单锁定故不展示） */
const columns: ColumnConfig[] = [
  // --- 基本信息 ---
  { prop: 'stockCode', label: '证券代码', width: 100, fixed: true, sortable: 'custom' },
  { prop: 'stockName', label: '证券名称', minWidth: 120, fixed: true, sortable: 'custom' },
  { prop: 'version', label: '本轮次数', width: 90, align: 'center',
    formatter: (row) => (row.version ?? 0) + 1 },

  // --- 持仓数据 ---
  { prop: 'quantity', label: '持仓数量', width: 90, align: 'right',
    formatter: (row) => row.quantity ?? '-', sortable: 'custom' },
  { prop: 'costPrice', label: '成本价', width: 100, align: 'right',
    formatter: (row) => formatMoney(row.costPrice), sortable: 'custom' },
  { prop: 'latestPrice', label: '最新价', width: 100, align: 'right',
    formatter: (row) => formatMoney(row.latestPrice), sortable: 'custom' },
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
    formatter: (row) => formatMoney(row.highestPrice), sortable: 'custom' },

  // --- 风控配置 ---
  { prop: 'warningLine', label: '警戒线(%)', width: 100, align: 'right',
    formatter: (row) => row.warningLine ? `${row.warningLine}%` : '-', sortable: 'custom' },
  { prop: 'withdrawalLine', label: '撤离线(%)', width: 100, align: 'right',
    formatter: (row) => row.withdrawalLine ? `${row.withdrawalLine}%` : '-', sortable: 'custom' },

  // --- 风控价格 ---
  { prop: 'warningPrice', label: '警戒价格', width: 110, align: 'right',
    formatter: (row) => row.warningPrice ? formatMoney(row.warningPrice) + '/股' : '-', sortable: 'custom' },
  { prop: 'withdrawalPrice', label: '撤离价格', width: 110, align: 'right',
    formatter: (row) => row.withdrawalPrice ? formatMoney(row.withdrawalPrice) + '/股' : '-', sortable: 'custom' },

  // --- 状态 & 元数据 ---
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
  { prop: 'industry', label: '行业', width: 100, sortable: 'custom' },
  { prop: 'note', label: '备注', minWidth: 150, formatter: (row) => row.remark || row.note || '-' },
  // --- 交易策略 ---
  { prop: 'gridTrading', label: '网格交易', width: 90, dictKey: 'grid_trading' },
  { prop: 'tradingStrategy', label: '交易策略', width: 90, dictKey: 'trading_strategy' },
]

/** 组装列表查询参数（始终带上锁定类型） */
function buildListParams() {
  return {
    stockCode: filters.stockCode || undefined,
    stockName: filters.stockName || undefined,
    industry: filters.industry?.length ? filters.industry.join(',') : undefined,
    stockSource: filters.stockSource || undefined,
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
  industry: [] as string[],
  stockSource: '',
  note: '',
  gridTrading: '',
  tradingStrategy: '',
  stockLock: undefined as number | undefined,
  amountLock: undefined as number | undefined,
  // 渠道商信息（仅股票来源为渠道商时显示）
  channelBuyRange: '',
  channelStopLossRange: '',
  channelPosition: '',
})
const createSaving = ref(false)

/** 策略配置组合式函数（共享策略字段互斥监听） */
const { setupWatchers } = useStrategyConfig()
setupWatchers()

/** 基础字段 + 策略字段 + 渠道商字段合并为新增弹窗字段配置（reactive 包裹使字段 visible 属性可响应） */
const createFields = reactive([
  { prop: 'stockCode', label: '证券代码', type: 'input', placeholder: '证券代码' },
  { prop: 'stockName', label: '证券名称', type: 'input', placeholder: '证券名称' },
  ...STRATEGY_CONFIG_FIELDS,
  ...CHANNEL_CONFIG_FIELDS,
])

const createRules = {
  stockCode: [{ required: true, message: '请输入证券代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入证券名称', trigger: 'blur' }],
}

/* 股票锁定与金额锁定互斥（新增弹窗） */
watch(() => createForm.stockLock, (val) => {
  if (val && val > 0) createForm.amountLock = undefined
})
watch(() => createForm.amountLock, (val) => {
  if (val && val > 0) createForm.stockLock = undefined
})
/* 回跌线套餐联动：选择套餐时自动填充警戒线/撤离线 */
watch(() => createForm.pullbackLinePackage, (val) => {
  const parsed = parsePullbackLinePackage(val)
  if (parsed) {
    createForm.warningLine = parsed.warningLine
    createForm.withdrawalLine = parsed.withdrawalLine
  }
})
/* 渠道商字段显隐联动（新增弹窗）：股票来源为渠道商时显示，非渠道商时隐藏并清空 */
watch(() => createForm.stockSource, (val) => {
  const isChannel = isChannelStockSource(val)
  CHANNEL_FIELD_PROPS.forEach(prop => {
    const field = createFields.find(f => f.prop === prop)
    if (field) field.visible = isChannel
    if (!isChannel) (createForm as any)[prop] = ''
  })
})

function handleAdd() {
  createForm.stockCode = ''
  createForm.stockName = ''
  // industry 为多选数组，需显式创建新数组，避免操作共享的默认数组引用
  Object.assign(createForm, { ...STRATEGY_CONFIG_DEFAULTS, industry: [] })
  createDialogVisible.value = true
}

async function handleCreateConfirm() {
  // 渠道商来源时，调入区间/止损区间/仓位必填（与个人复盘保存校验口径一致）
  if (isChannelStockSource(createForm.stockSource)) {
    if (!createForm.channelBuyRange?.trim() || !createForm.channelStopLossRange?.trim() || !createForm.channelPosition?.trim()) {
      ElMessage.error('请填写渠道商调入区间、止损区间、仓位')
      return
    }
  }
  createSaving.value = true
  try {
    await store.createItem({
      stockCode: createForm.stockCode,
      stockName: createForm.stockName,
      securityType: lockedSecurityType.value,
      warningLine: createForm.warningLine,
      withdrawalLine: createForm.withdrawalLine,
      stockStatus: createForm.stockStatus,
      industry: createForm.industry?.length ? createForm.industry.join(',') : undefined,
      stockSource: createForm.stockSource || undefined,
      // 渠道商信息（调入区间/止损区间/仓位）
      channelBuyRange: createForm.channelBuyRange || undefined,
      channelStopLossRange: createForm.channelStopLossRange || undefined,
      channelPosition: createForm.channelPosition || undefined,
      note: createForm.note || undefined,
      gridTrading: createForm.gridTrading || undefined,
      tradingStrategy: createForm.tradingStrategy || undefined,
      stockLock: createForm.stockLock,
      amountLock: createForm.amountLock,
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

/** 切换证券类型子菜单时重新加载列表 */
watch(lockedSecurityType, () => {
  filters.stockCode = ''
  filters.stockName = ''
  filters.industry = []
  filters.stockSource = ''
  store.page = 1
  store.fetchList(buildListParams())
})

onMounted(() => {
  store.fetchList(buildListParams())
})
</script>
