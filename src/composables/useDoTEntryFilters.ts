import { computed, reactive, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { FieldConfig } from '@/components/base'
import { DOT_CONDITION_META } from '@/constants/doT'
import {
  DOT_ENTRY_COLUMNS,
  DOT_ENTRY_TYPE_META,
  entryStatusOptions,
} from '@/constants/doTEntry'
import type {
  DoTConditionOrderStatus,
  DoTEntryQuery,
  DoTEntryStatus,
  DoTEntryTypeFilter,
} from '@/types/doT'

/**
 * 统一列表的筛选条件与列配置（index.vue 只做接线）
 *
 * 为什么抽出来：页面同时要维护「类型 → 状态联动、日期范围、代码/关键词、条件单」，
 * 还要把筛选条件同时喂给列表与统计条；放页面里会超过 300 行。
 */

export interface DoTEntryFilters {
  entryType: DoTEntryTypeFilter
  status: DoTEntryStatus | ''
  dateRange: [string, string] | null
  stockCode: string
  keyword: string
  conditionOrderStatus: DoTConditionOrderStatus | ''
}

function emptyFilters(): DoTEntryFilters {
  return {
    entryType: 'ALL',
    status: '',
    dateRange: null,
    stockCode: '',
    keyword: '',
    conditionOrderStatus: '',
  }
}

const TYPE_OPTIONS = [
  { label: '全部类型', value: 'ALL' },
  { label: DOT_ENTRY_TYPE_META.RECORD.label, value: 'RECORD' },
  { label: DOT_ENTRY_TYPE_META.WATCH.label, value: 'WATCH' },
]

const CONDITION_OPTIONS = (Object.keys(DOT_CONDITION_META) as DoTConditionOrderStatus[]).map((value) => ({
  value,
  label: DOT_CONDITION_META[value].label,
}))

export function useDoTEntryFilters() {
  const route = useRoute()
  const filters = reactive<DoTEntryFilters>(emptyFilters())

  /** 类型 → 状态选项联动（RECORD 不含监控中，WATCH 不含记录状态） */
  const statusOptions = computed(() => entryStatusOptions(filters.entryType))

  /** 切换类型时，若当前状态不属于新类型则清空，避免发出非法组合（后端也会 1001） */
  watch(() => filters.entryType, (type) => {
    const allowed = entryStatusOptions(type).map((opt) => opt.value)
    if (filters.status && !allowed.includes(filters.status)) filters.status = ''
    // 条件单是记录独有项：切到「监听股票」时清空，否则会把监听行全部过滤掉
    if (type === 'WATCH') filters.conditionOrderStatus = ''
  })

  /** 筛选栏字段：条件单是记录独有项，选「监听股票」时隐藏该字段 */
  const searchFields = computed<FieldConfig[]>(() => {
    const fields: FieldConfig[] = [
      { prop: 'entryType', label: '类型', type: 'select', width: '120px', options: TYPE_OPTIONS },
      { prop: 'status', label: '状态', type: 'select', width: '120px', options: statusOptions.value },
      { prop: 'dateRange', label: '日期', type: 'dateRange', width: '240px' },
      { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '如 600000', width: '120px' },
      { prop: 'keyword', label: '关键词', type: 'input', placeholder: '名称或代码', width: '130px' },
    ]
    if (filters.entryType !== 'WATCH') {
      fields.push({ prop: 'conditionOrderStatus', label: '条件单', type: 'select', width: '120px', options: CONDITION_OPTIONS })
    }
    return fields
  })

  /** 仅筛选项（列表与统计共用；统计条会忽略 entryType/status，由列表侧剥离） */
  function buildFilterQuery(): DoTEntryQuery {
    const query: DoTEntryQuery = {}
    if (filters.entryType !== 'ALL') query.entryType = filters.entryType
    if (filters.status) query.status = filters.status
    if (filters.stockCode.trim()) query.stockCode = filters.stockCode.trim()
    if (filters.keyword.trim()) query.keyword = filters.keyword.trim()
    if (filters.conditionOrderStatus) query.conditionOrderStatus = filters.conditionOrderStatus
    if (filters.dateRange?.[0]) query.dateFrom = filters.dateRange[0]
    if (filters.dateRange?.[1]) query.dateTo = filters.dateRange[1]
    return query
  }

  /** 重置筛选（保留路由带入的日期也不保留，回到全量） */
  function resetFilters(): void {
    Object.assign(filters, emptyFilters())
  }

  /**
   * 路由带入的初始筛选：
   *   - 首页卡片/「最近交易日」传 dateFrom/dateTo；
   *   - 全局提醒「前往处理」到监听股票时传 entryType=WATCH + stockCode（定位到该股票）；
   *     记录类提醒只传 recordId（由页面直接开抽屉），不做列表筛选以免藏起其他记录。
   */
  function applyRouteQuery(): void {
    const dateFrom = typeof route.query.dateFrom === 'string' ? route.query.dateFrom : ''
    const dateTo = typeof route.query.dateTo === 'string' ? route.query.dateTo : ''
    const isWatchAlert = route.query.entryType === 'WATCH'
    // 外部跳转未带筛选时不改动当前筛选（保留用户在页内的筛选习惯）
    if (!dateFrom && !isWatchAlert) return
    // 带筛选跳转时先重置，避免 keep-alive 页面沿用旧日期/关键词把目标行藏起来
    Object.assign(filters, emptyFilters())
    if (dateFrom) filters.dateRange = [dateFrom, dateTo || dateFrom]
    if (isWatchAlert) {
      filters.entryType = 'WATCH'
      const stockCode = typeof route.query.stockCode === 'string' ? route.query.stockCode.trim() : ''
      if (stockCode) filters.stockCode = stockCode
    }
  }

  return {
    filters,
    statusOptions,
    searchFields,
    columns: DOT_ENTRY_COLUMNS,
    buildFilterQuery,
    resetFilters,
    applyRouteQuery,
  }
}
