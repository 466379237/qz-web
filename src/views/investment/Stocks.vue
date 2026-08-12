<!--
 * 关注股票列表
 * 展示测评后加入的关注股；支持查看详情、删除；右上角进入股票测评
-->
<template>
  <ListPage title="关注股票">
    <template #toolbar>
      <el-button type="primary" size="small" @click="goEvaluate">股票测评</el-button>
    </template>

    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <template #table>
      <BaseTable
        :columns="columns"
        :data="pagedList"
        :loading="loading"
        stripe
        show-actions
        action-width="140"
        :total="filteredList.length"
        :page="page"
        :page-size="pageSize"
        @page-change="page = $event"
        @size-change="handleSizeChange"
      >
        <template #col-dkStatus="{ row }">
          <el-tag v-if="row.dkStatus" size="small" :type="row.dkStatus === 'K' ? 'success' : 'info'">
            {{ row.dkStatus }}
          </el-tag>
          <span v-else>-</span>
        </template>
        <template #col-bollStatus="{ row }">
          <el-tag v-if="row.bollStatus" size="small">{{ row.bollStatus }}</el-tag>
          <span v-else>-</span>
        </template>
        <template #col-status="{ row }">
          {{ statusLabel(row.status) }}
        </template>
        <template #col-aiSummary="{ row }">
          <el-tooltip v-if="row.aiSummary" :content="row.aiSummary" placement="top" :show-after="400">
            <span class="ai-summary-cell">{{ row.aiSummary }}</span>
          </el-tooltip>
          <span v-else>-</span>
        </template>
        <template #col-evaluatedAt="{ row }">
          {{ row.evaluatedAt ? formatDateTime(row.evaluatedAt) : '-' }}
        </template>
        <template #col-createdAt="{ row }">
          {{ formatDateTime(row.createdAt) }}
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleView(row)">查看</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>
  </ListPage>

  <!-- 关注详情抽屉 -->
  <el-drawer
    v-model="viewDrawerVisible"
    :title="viewTitle"
    size="520px"
    destroy-on-close
  >
    <template v-if="viewTarget">
      <el-descriptions :column="1" border size="small" class="view-meta">
        <el-descriptions-item label="证券代码">{{ viewTarget.stockCode }}</el-descriptions-item>
        <el-descriptions-item label="证券名称">{{ viewTarget.stockName }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ statusLabel(viewTarget.status) }}</el-descriptions-item>
        <el-descriptions-item label="DK状态">
          <el-tag v-if="viewTarget.dkStatus" size="small" :type="viewTarget.dkStatus === 'K' ? 'success' : 'info'">
            {{ viewTarget.dkStatus }}
          </el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="BOLL">
          <el-tag v-if="viewTarget.bollStatus" size="small">{{ viewTarget.bollStatus }}</el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="测评时间">
          {{ viewTarget.evaluatedAt ? formatDateTime(viewTarget.evaluatedAt) : '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="加入时间">
          {{ formatDateTime(viewTarget.createdAt) }}
        </el-descriptions-item>
        <el-descriptions-item v-if="viewTarget.note" label="备注">
          {{ viewTarget.note }}
        </el-descriptions-item>
        <el-descriptions-item v-if="viewTarget.aiSummary && !viewAssessment" label="AI摘要">
          {{ viewTarget.aiSummary }}
        </el-descriptions-item>
      </el-descriptions>

      <AiStockAssessmentPanel
        v-if="viewAssessment"
        title="AI 评估"
        :stock="viewAssessment"
        :raw-json="viewRawJson"
      />
      <el-collapse v-else-if="viewTarget.aiRaw" class="view-raw">
        <el-collapse-item title="查看 AI 原始回复" name="raw">
          <pre class="view-raw__pre">{{ viewTarget.aiRaw }}</pre>
        </el-collapse-item>
      </el-collapse>
      <el-empty v-else description="暂无 AI 测评详情" :image-size="80" />
    </template>
  </el-drawer>

  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentStocks' })

import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ListPage, SearchBar, BaseTable, ConfirmDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import { getWatchlist, deleteWatchlist } from '@/api/watchlist'
import type { WatchlistItem } from '@/types'
import { mapToStockAiAssessment, type StockAiAssessmentStock } from '@/types/stockAi'
import { formatDateTime } from '@/utils/format'

const router = useRouter()

const loading = ref(false)
const list = ref<WatchlistItem[]>([])
const page = ref(1)
const pageSize = ref(20)

const filters = reactive({
  stockCode: '',
  stockName: '',
  status: '',
})

const searchFields: FieldConfig[] = [
  { prop: 'stockCode', label: '证券代码', type: 'input', width: '150px', placeholder: '股票代码' },
  { prop: 'stockName', label: '证券名称', type: 'input', width: '150px', placeholder: '股票名称' },
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    width: '140px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '留意关注', value: 'WATCHING' },
      { label: '持有', value: 'HOLDING' },
      { label: '过去持有', value: 'PAST_HOLDING' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'stockCode', label: '证券代码', width: 110 },
  { prop: 'stockName', label: '证券名称', minWidth: 120 },
  { prop: 'dkStatus', label: 'DK', width: 80 },
  { prop: 'bollStatus', label: 'BOLL', width: 110 },
  { prop: 'aiSummary', label: 'AI摘要', minWidth: 200 },
  { prop: 'status', label: '状态', width: 100 },
  { prop: 'evaluatedAt', label: '测评时间', width: 170 },
  { prop: 'createdAt', label: '加入时间', width: 170 },
]

const filteredList = computed(() => {
  const code = filters.stockCode.trim().toLowerCase()
  const name = filters.stockName.trim().toLowerCase()
  const status = filters.status
  return list.value.filter((item) => {
    if (code && !String(item.stockCode || '').toLowerCase().includes(code)) return false
    if (name && !String(item.stockName || '').toLowerCase().includes(name)) return false
    if (status && item.status !== status) return false
    return true
  })
})

const pagedList = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

function statusLabel(status?: string) {
  if (status === 'HOLDING') return '持有'
  if (status === 'PAST_HOLDING') return '过去持有'
  return '留意关注'
}

async function fetchList() {
  loading.value = true
  try {
    const res = await getWatchlist()
    list.value = Array.isArray(res.data) ? res.data : []
  } catch {
    list.value = []
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
}

function handleReset() {
  filters.stockCode = ''
  filters.stockName = ''
  filters.status = ''
  page.value = 1
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

function goEvaluate() {
  router.push({ name: 'InvestmentStockEvaluate' })
}

/** 从 aiRaw 文本中提取 JSON 对象 */
function extractJsonObject(text: string): Record<string, any> | null {
  const t = String(text || '').trim()
  if (!t) return null
  try {
    const direct = JSON.parse(t)
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) return direct
  } catch { /* continue */ }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence?.[1]) {
    try {
      const block = JSON.parse(fence[1].trim())
      if (block && typeof block === 'object' && !Array.isArray(block)) return block
    } catch { /* continue */ }
  }
  const first = t.indexOf('{')
  const last = t.lastIndexOf('}')
  if (first !== -1 && last > first) {
    try {
      const sliced = JSON.parse(t.slice(first, last + 1))
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) return sliced
    } catch { /* continue */ }
  }
  return null
}

const viewDrawerVisible = ref(false)
const viewTarget = ref<WatchlistItem | null>(null)
const viewAssessment = ref<StockAiAssessmentStock | null>(null)
const viewRawJson = ref('')

const viewTitle = computed(() => {
  const row = viewTarget.value
  if (!row) return '关注详情'
  return `${row.stockName}（${row.stockCode}）`
})

function handleView(row: WatchlistItem) {
  viewTarget.value = row
  viewRawJson.value = row.aiRaw || ''
  const root = extractJsonObject(row.aiRaw || '')
  let stockRaw: Record<string, any> | null = null
  if (root) {
    if (Array.isArray(root.stocks) && root.stocks.length) {
      stockRaw = root.stocks.find((s: any) => String(s.code) === String(row.stockCode)) || root.stocks[0]
    } else if (root.code || root.name || root.suggest || root.assessment) {
      stockRaw = root
    }
  }
  const mapped = mapToStockAiAssessment(stockRaw, {
    stockCode: row.stockCode,
    stockName: row.stockName,
    aiAnalysis: row.aiSummary,
    aiSuggestion: row.note,
  })
  // 无结构化字段时不强制展示空面板
  const hasBody = !!(
    mapped
    && (mapped.suggest || mapped.assessment || mapped.advice || mapped.roleViews
      || mapped.sectorAnalysis || mapped.trendAnalysis || mapped.mainForceAnalysis
      || mapped.volumeChange || mapped.priceStabilized)
  )
  viewAssessment.value = hasBody ? mapped : null
  viewDrawerVisible.value = true
}

const deleteDialogVisible = ref(false)
const deleteTarget = ref<WatchlistItem | null>(null)
const deleteMessage = computed(() => {
  const row = deleteTarget.value
  if (!row) return '确认删除该关注股票？'
  return `确认删除关注「${row.stockName}（${row.stockCode}）」？`
})

function handleDelete(row: WatchlistItem) {
  deleteTarget.value = row
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  const row = deleteTarget.value
  if (!row) return
  try {
    await deleteWatchlist(row.id)
    ElMessage.success('已删除')
    await fetchList()
  } catch {
    /* 拦截器已提示 */
  } finally {
    deleteDialogVisible.value = false
    deleteTarget.value = null
  }
}

onMounted(() => {
  fetchList()
})
</script>

<style scoped>
.ai-summary-cell {
  display: inline-block;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

.view-meta {
  margin-bottom: 16px;
}

.view-raw {
  margin-top: 12px;
  border: none;
}

.view-raw__pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 320px;
  overflow: auto;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.5;
}
</style>
