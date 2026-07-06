<!--
 * 短信记录模块
 * 支持筛选、分页、查看详情
 * 重构：改用基础组件 ListPage + SearchBar + BaseTable
-->
<template>
  <ListPage
    :total="total"
    :page="page"
    :page-size="pageSize"
    :show-export="true"
    export-text="导出 CSV"
    @export="handleExportCsv"
    @page-change="handlePageChange"
  >
    <!-- 查询栏：配置化筛选字段 -->
    <template #search>
      <SearchBar
        :fields="searchFields"
        :model="filters"
        :show-reset="false"
        @search="handleSearch"
      />
    </template>

    <!-- 表格：配置化列定义，行点击查看详情 -->
    <template #table>
      <BaseTable
        :columns="columns"
        :data="smsList"
        :loading="loading"
        :row-click="showDetail"
      >
        <!-- 内容预览列：保留原有省略号与次级文本样式 -->
        <template #col-body="{ row }">
          <span style="color: var(--text-secondary); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; max-width: 300px;">
            {{ row.body }}
          </span>
        </template>
      </BaseTable>
    </template>

    <!-- 详情弹窗 -->
    <template #dialog>
      <SmsDetailDialog v-model="detailVisible" :sms-id="selectedSmsId" />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { getSmsList } from '@/api/sms'
import { formatDateTime } from '@/utils/format'
import { BaseTable, SearchBar, ListPage } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import type { SmsRecord } from '@/types'
import SmsDetailDialog from './SmsDetailDialog.vue'

/** 解析状态文案映射 */
const parseStatusMap: Record<string, string> = { PARSED: '成功', PENDING: '待解析', FAILED: '失败' }

const smsList = ref<SmsRecord[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const loading = ref(false)
const detailVisible = ref(false)
const selectedSmsId = ref<number | null>(null)

/** 筛选条件 */
const filters = reactive({
  smsType: '',
  parseStatus: '',
  dateRange: null as [string, string] | null,
})

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  {
    prop: 'smsType',
    label: '类型',
    type: 'select',
    width: '120px',
    placeholder: '全部',
    options: [
      { label: '交易确认', value: 'TRADE_CONFIRM' },
      { label: '会员信号', value: 'MEMBER_SIGNAL' },
      { label: '未知', value: 'UNKNOWN' },
    ],
  },
  {
    prop: 'parseStatus',
    label: '解析状态',
    type: 'select',
    width: '120px',
    placeholder: '全部',
    options: [
      { label: '待解析', value: 'PENDING' },
      { label: '解析成功', value: 'PARSED' },
      { label: '解析失败', value: 'FAILED' },
    ],
  },
  {
    prop: 'dateRange',
    label: '时间范围',
    type: 'dateRange',
    width: '220px',
  },
]

/** 表格列配置 */
const columns: ColumnConfig[] = [
  {
    prop: 'smsDate',
    label: '时间',
    width: 140,
    formatter: (row: SmsRecord) => formatDateTime(row.smsDate),
  },
  {
    prop: 'address',
    label: '发送号码',
    width: 120,
  },
  {
    prop: 'stockCode',
    label: '类型',
    width: 90,
    badge: (row: SmsRecord) => ({
      text: row.stockCode ? '交易确认' : '信号/其他',
      class: row.stockCode ? 'badge-buy' : 'badge-wait',
    }),
  },
  {
    prop: 'body',
    label: '内容预览',
    minWidth: 240,
    ellipsis: true,
  },
  {
    prop: 'parseStatus',
    label: '解析状态',
    width: 90,
    badge: (row: SmsRecord) => ({
      text: parseStatusMap[row.parseStatus] || row.parseStatus,
      class: row.parseStatus === 'PARSED' ? 'badge-done' : row.parseStatus === 'PENDING' ? 'badge-wait' : 'badge-cancel',
    }),
  },
]

onMounted(() => fetchData())

/** 拉取短信列表数据 */
async function fetchData() {
  loading.value = true
  try {
    const params: Record<string, any> = { page: page.value, pageSize: pageSize.value }
    if (filters.smsType) params.smsType = filters.smsType
    if (filters.parseStatus) params.parseStatus = filters.parseStatus
    if (filters.dateRange) {
      params.startDate = filters.dateRange[0]
      params.endDate = filters.dateRange[1]
    }
    const res = await getSmsList(params)
    smsList.value = res.data.list
    total.value = res.data.total
  } finally {
    loading.value = false
  }
}

/** 查询：重置到第一页后拉取 */
function handleSearch() {
  page.value = 1
  fetchData()
}

/** 分页变化：更新页码后拉取 */
function handlePageChange(p: number) {
  page.value = p
  fetchData()
}

/** 点击行查看详情 */
function showDetail(row: SmsRecord) {
  selectedSmsId.value = row.id
  detailVisible.value = true
}

/* 导出 CSV */
function handleExportCsv() {
  const exportColumns = [
    { key: 'smsDate', label: '时间' },
    { key: 'address', label: '发送号码' },
    { key: 'type', label: '类型' },
    { key: 'body', label: '内容预览' },
    { key: 'parseStatus', label: '解析状态' },
  ]
  const data = smsList.value.map(s => ({
    ...s,
    smsDate: new Date(s.smsDate).toLocaleString('zh-CN'),
    type: s.stockCode ? '交易确认' : '信号/其他',
    parseStatus: parseStatusMap[s.parseStatus] || s.parseStatus,
    body: s.body.length > 50 ? s.body.slice(0, 50) + '...' : s.body,
  }))
  const header = exportColumns.map(c => c.label).join(',')
  const rows = data.map(row => exportColumns.map(c => String(row[c.key as keyof typeof row] ?? '')).join(','))
  const bom = '\uFEFF'
  const blob = new Blob([bom + header + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `短信记录_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
/* 表格行可点击：保留原 cursor:pointer 视觉效果（穿透到 BaseTable 内部） */
:deep(.el-table) {
  cursor: pointer;
}
</style>
