<!--
 * 短信记录模块
 * 支持筛选、分页、查看详情
-->
<template>
  <div>
    <el-card shadow="never" style="margin-bottom: 16px;">
      <el-form :model="filters" inline size="small">
        <el-form-item label="类型">
          <el-select v-model="filters.smsType" placeholder="全部" clearable style="width: 120px;">
            <el-option label="交易确认" value="TRADE_CONFIRM" />
            <el-option label="会员信号" value="MEMBER_SIGNAL" />
            <el-option label="未知" value="UNKNOWN" />
          </el-select>
        </el-form-item>
        <el-form-item label="解析状态">
          <el-select v-model="filters.parseStatus" placeholder="全部" clearable style="width: 120px;">
            <el-option label="待解析" value="PENDING" />
            <el-option label="解析成功" value="PARSED" />
            <el-option label="解析失败" value="FAILED" />
          </el-select>
        </el-form-item>
        <el-form-item label="时间范围">
          <el-date-picker v-model="filters.dateRange" type="daterange" range-separator="至" value-format="YYYY-MM-DD" style="width: 220px;" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <el-table :data="smsList" v-loading="loading" stripe style="width: 100%; font-size: 13px; cursor: pointer;" @row-click="showDetail">
        <el-table-column label="时间" width="140">
          <template #default="{ row }">{{ formatDateTime(row.smsDate) }}</template>
        </el-table-column>
        <el-table-column prop="address" label="发送号码" width="120" />
        <el-table-column label="类型" width="90">
          <template #default="{ row }">
            <span class="badge" :class="row.stockCode ? 'badge-buy' : 'badge-wait'">
              {{ row.stockCode ? '交易确认' : '信号/其他' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="内容预览" min-width="240">
          <template #default="{ row }">
            <span style="color: var(--text-secondary); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; max-width: 300px;">
              {{ row.body }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="解析状态" width="90">
          <template #default="{ row }">
            <span class="badge" :class="{
              'badge-done': row.parseStatus === 'PARSED',
              'badge-wait': row.parseStatus === 'PENDING',
              'badge-cancel': row.parseStatus === 'FAILED',
            }">
              {{ parseStatusMap[row.parseStatus as keyof typeof parseStatusMap] || row.parseStatus }}
            </span>
          </template>
        </el-table-column>
      </el-table>
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 0;">
        <span style="font-size: 12px; color: var(--text-secondary);">共 {{ total }} 条</span>
        <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total" layout="prev, pager, next" small @current-change="fetchData" />
      </div>
    </el-card>

    <SmsDetailDialog v-model="detailVisible" :sms-id="selectedSmsId" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { getSmsList } from '@/api/sms'
import { formatDateTime } from '@/utils/format'
import type { SmsRecord, PaginatedData } from '@/types'
import SmsDetailDialog from './SmsDetailDialog.vue'

const parseStatusMap: Record<string, string> = { PARSED: '成功', PENDING: '待解析', FAILED: '失败' }

const smsList = ref<SmsRecord[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const loading = ref(false)
const detailVisible = ref(false)
const selectedSmsId = ref<number | null>(null)

const filters = reactive({
  smsType: '', parseStatus: '', dateRange: null as [string, string] | null,
})

onMounted(() => fetchData())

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

function handleSearch() { page.value = 1; fetchData() }

function showDetail(row: SmsRecord) {
  selectedSmsId.value = row.id
  detailVisible.value = true
}
</script>
