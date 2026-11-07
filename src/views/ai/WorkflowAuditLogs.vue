<!--
 * AI 工作流审计查询（只读）
 * 灰度期可观测入口：核对「这次跑的是哪一版、谁改的」，不用再去查库
 * 数据源：GET /ai-workflows/audit-logs（backend 按 created_at, id 倒序 + 服务端分页）
 * 支持 /ai/workflows/audit-logs?workflowKey=xxx 预筛选（从工作流列表/结构弹窗跳入）
 * 注意：后端只存元数据，页面不展示工作流定义正文与提示词正文
-->
<template>
  <div class="audit-logs">
    <BaseCard>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />

      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        show-actions
        :action-width="90"
        :total="total"
        :page="page"
        :page-size="pageSize"
        :empty-text="loadError ? '加载失败，请稍后重试' : '暂无审计记录'"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-createdAt="{ row }">
          {{ formatDateTime(row.createdAt) }}
        </template>

        <template #col-action="{ row }">
          <el-tag size="small" :type="actionTagType(row.action)">{{ actionLabel(row.action) }}</el-tag>
        </template>

        <template #col-targetType="{ row }">
          {{ targetTypeLabel(row.targetType) }}
        </template>

        <template #col-targetKey="{ row }">
          <span class="audit-logs__key">{{ row.targetKey || '—' }}</span>
        </template>

        <template #col-versionNo="{ row }">
          <span v-if="row.versionNo != null">v{{ row.versionNo }}</span>
          <span v-else>—</span>
          <span v-if="row.fromVersionNo != null" class="audit-logs__from">← v{{ row.fromVersionNo }}</span>
        </template>

        <template #col-operatorName="{ row }">
          {{ row.operatorName || `ID ${row.operatorId}` }}
        </template>

        <template #col-definitionHash="{ row }">
          <span class="audit-logs__hash">{{ shortHash(row.definitionHash) }}</span>
        </template>

        <template #action="{ row }">
          <el-button size="small" type="primary" text @click="openDetail(row)">详情</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <AuditLogDetailDrawer v-model="detailVisible" :log-id="activeLogId" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiWorkflowAuditLogs' })

import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { BaseCard, BaseTable, SearchBar } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import { getAiWorkflowAuditLogs } from '@/api/aiWorkflowRegistry'
import type { AiWorkflowAuditLogItem } from '@/types'
import { AUDIT_ACTION_LABELS, actionLabel, actionTagType, targetTypeLabel } from '@/constants/aiWorkflowAudit'
import { formatDateTime } from '@/utils/format'
import AuditLogDetailDrawer from './components/AuditLogDetailDrawer.vue'

const route = useRoute()

/** 从列表/结构弹窗跳入时带 workflowKey，直接作为预筛选条件 */
const initialWorkflowKey = typeof route.query.workflowKey === 'string' ? route.query.workflowKey : ''

const filters = ref({
  workflowKey: initialWorkflowKey,
  action: '',
  operatorId: undefined as number | undefined,
  dateRange: null as string[] | null,
})

const list = ref<AiWorkflowAuditLogItem[]>([])
const loading = ref(false)
/** 请求失败标记：空态文案要区分「真的没有数据」和「加载失败」，避免误导 */
const loadError = ref(false)
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)

const detailVisible = ref(false)
const activeLogId = ref<number | null>(null)

const searchFields: FieldConfig[] = [
  { prop: 'workflowKey', label: '工作流', type: 'input', placeholder: 'workflowKey', width: '200px' },
  {
    prop: 'action',
    label: '动作',
    type: 'select',
    placeholder: '全部',
    width: '150px',
    clearable: true,
    options: Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => ({ label, value })),
  },
  { prop: 'operatorId', label: '操作人 ID', type: 'number', width: '130px' },
  { prop: 'dateRange', label: '时间范围', type: 'dateRange', width: '240px' },
]

const columns: ColumnConfig[] = [
  { prop: 'createdAt', label: '时间', width: 155 },
  { prop: 'action', label: '动作', width: 130 },
  { prop: 'targetType', label: '对象', width: 100 },
  { prop: 'targetKey', label: '工作流 / 资产', minWidth: 160, ellipsis: true },
  { prop: 'versionNo', label: '版本', width: 120 },
  { prop: 'operatorName', label: '操作人', width: 110 },
  { prop: 'definitionHash', label: '定义哈希', width: 110 },
  { prop: 'summary', label: '摘要', minWidth: 200, ellipsis: true },
]

/** 哈希只作版本指纹对比用，列表里截短，完整值看详情 */
function shortHash(hash: string | null): string {
  if (!hash) return '—'
  return hash.length > 12 ? `${hash.slice(0, 12)}…` : hash
}

function handleSearch() {
  page.value = 1
  loadLogs()
}

function handleReset() {
  filters.value = { workflowKey: '', action: '', operatorId: undefined, dateRange: null }
  page.value = 1
  loadLogs()
}

function handlePageChange(p: number) {
  page.value = p
  loadLogs()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadLogs()
}

function openDetail(row: AiWorkflowAuditLogItem) {
  activeLogId.value = row.id
  detailVisible.value = true
}

async function loadLogs() {
  loading.value = true
  try {
    const res = await getAiWorkflowAuditLogs({
      page: page.value,
      pageSize: pageSize.value,
      workflowKey: filters.value.workflowKey.trim() || undefined,
      action: filters.value.action || undefined,
      operatorId: filters.value.operatorId ?? undefined,
      startTime: filters.value.dateRange?.[0] || undefined,
      endTime: filters.value.dateRange?.[1] || undefined,
    })
    // 业务错误（如 5000）走 HTTP 200 返回，必须显式判断，否则会静默显示成「暂无数据」
    if (res.code !== 0 || !res.data) {
      list.value = []
      total.value = 0
      loadError.value = true
      ElMessage.error(res.message || '加载审计记录失败')
      return
    }
    loadError.value = false
    list.value = res.data.list || []
    total.value = res.data.total || 0
  } catch {
    // HTTP / 网络层错误已由 request.ts 拦截器统一提示，这里只清空数据，避免重复弹两条
    list.value = []
    total.value = 0
    loadError.value = true
  } finally {
    loading.value = false
  }
}

/** 同一路由不同 query 不会重新挂载，这里跟随 workflowKey 变化刷新 */
watch(
  () => route.query.workflowKey,
  (value) => {
    const next = typeof value === 'string' ? value : ''
    if (next === filters.value.workflowKey) return
    filters.value.workflowKey = next
    page.value = 1
    loadLogs()
  },
)

onMounted(loadLogs)
</script>

<style scoped>
.audit-logs__key {
  font-family: monospace;
  font-size: 12px;
}
.audit-logs__from {
  margin-left: 4px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.audit-logs__hash {
  font-family: monospace;
  font-size: 12px;
}
</style>
