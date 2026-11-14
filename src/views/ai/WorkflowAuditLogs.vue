<!--
 * AI 工作流审计 / 执行记录（只读）
 * - 执行记录（默认 tab）：数据源 GET /ai-workflows/runs（ai_workflow_runs），
 *   展示 workflow_key、状态、耗时、起止时间，支持展开查看节点步骤；
 *   审计表只在「定义变更」时写入，seed 工作流没有审计行，因此默认看执行记录才不会是空页。
 * - 定义变更：数据源 GET /ai-workflows/audit-logs（backend 按 created_at, id 倒序 + 服务端分页）
 * 支持 /ai/workflows/audit-logs?workflowKey=xxx 预筛选（从工作流列表/结构弹窗跳入）
 * 注意：后端只存元数据，页面不展示工作流定义正文与提示词正文
-->
<template>
  <div class="audit-logs">
    <BaseCard>
      <el-tabs v-model="activeTab">
        <!-- 执行记录：复用 runs 接口，workflow_key 由工作流清单按 workflowId 映射 -->
        <el-tab-pane label="执行记录" name="runs">
          <SearchBar
            :model="runFilters"
            :fields="runSearchFields"
            @search="handleRunSearch"
            @reset="handleRunReset"
          />

          <BaseTable
            :columns="runColumns"
            :data="runList"
            :loading="runLoading"
            show-expand
            row-key="id"
            :total="runTotal"
            :page="runPage"
            :page-size="runPageSize"
            :empty-text="runEmptyText"
            @page-change="handleRunPageChange"
            @size-change="handleRunSizeChange"
            @expand-change="handleRunExpandChange"
          >
            <template #col-workflowKey="{ row }">
              <span class="audit-logs__key">{{ workflowKeyOf(row.workflowId) }}</span>
              <span class="audit-logs__muted">{{ workflowNameOf(row.workflowId) }}</span>
            </template>

            <template #col-status="{ row }">
              <el-tag size="small" :type="runStatusTagType(row.status)">{{ runStatusLabel(row.status) }}</el-tag>
            </template>

            <template #col-durationMs="{ row }">
              {{ formatDurationMs(row.durationMs) }}
            </template>

            <template #col-startTime="{ row }">
              {{ row.startedAt ? formatDateTime(row.startedAt) : '—' }}
            </template>

            <template #col-finishTime="{ row }">
              {{ row.finishedAt ? formatDateTime(row.finishedAt) : '—' }}
            </template>

            <template #col-errorMessage="{ row }">
              <span class="audit-logs__error">{{ row.errorMessage || '—' }}</span>
            </template>

            <!-- 展开行：按 runId 懒加载步骤明细 -->
            <template #expand="{ row }">
              <div v-loading="Boolean(stepsLoading[row.id])" class="audit-logs__steps">
                <el-table :data="stepsMap[row.id] || []" size="small" border>
                  <el-table-column prop="seq" label="序号" width="60" align="center" />
                  <el-table-column prop="nodeKey" label="节点" width="150" />
                  <el-table-column prop="nodeType" label="类型" width="90" />
                  <el-table-column prop="attemptNo" label="尝试" width="60" align="center" />
                  <el-table-column label="状态" width="90">
                    <template #default="{ row: step }">
                      <el-tag size="small" :type="runStatusTagType(step.status)">{{ runStatusLabel(step.status) }}</el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column label="耗时" width="90" align="right">
                    <template #default="{ row: step }">
                      {{ formatDurationMs(step.durationMs) }}
                    </template>
                  </el-table-column>
                  <el-table-column label="开始时间" width="150">
                    <template #default="{ row: step }">
                      {{ step.startedAt ? formatDateTime(step.startedAt) : '—' }}
                    </template>
                  </el-table-column>
                  <el-table-column label="结束时间" width="150">
                    <template #default="{ row: step }">
                      {{ step.finishedAt ? formatDateTime(step.finishedAt) : '—' }}
                    </template>
                  </el-table-column>
                  <el-table-column label="错误" min-width="200" show-overflow-tooltip>
                    <template #default="{ row: step }">
                      {{ step.errorMessage || '—' }}
                    </template>
                  </el-table-column>
                </el-table>
                <span v-if="!stepsLoading[row.id] && !(stepsMap[row.id] || []).length" class="audit-logs__muted">
                  暂无步骤记录
                </span>
              </div>
            </template>
          </BaseTable>
        </el-tab-pane>

        <!-- 定义变更：保留原审计列表 -->
        <el-tab-pane label="定义变更" name="audit">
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
        </el-tab-pane>
      </el-tabs>
    </BaseCard>

    <AuditLogDetailDrawer v-model="detailVisible" :log-id="activeLogId" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiWorkflowAuditLogs' })

import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { BaseCard, BaseTable, SearchBar } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import { getAiWorkflows, getAiWorkflowAuditLogs, getAiWorkflowRunDetail, getAiWorkflowRuns } from '@/api/aiWorkflowRegistry'
import type {
  AiWorkflowAuditLogItem,
  AiWorkflowListItem,
  AiWorkflowRunListItem,
  AiWorkflowStepItem,
} from '@/types'
import { AUDIT_ACTION_LABELS, actionLabel, actionTagType, targetTypeLabel } from '@/constants/aiWorkflowAudit'
import { formatDateTime } from '@/utils/format'
import AuditLogDetailDrawer from './components/AuditLogDetailDrawer.vue'

const route = useRoute()

/** 从列表/结构弹窗跳入时带 workflowKey，直接作为两个 tab 的预筛选条件 */
const initialWorkflowKey = typeof route.query.workflowKey === 'string' ? route.query.workflowKey : ''

/** 默认看执行记录：审计表只在定义变更时写入，seed 工作流没有记录 */
const activeTab = ref<'runs' | 'audit'>('runs')

/** 工作流清单：runs 接口只返回 workflowId，需要据此映射 workflow_key / 名称与筛选条件 */
const workflowMap = ref<Record<number, AiWorkflowListItem>>({})

const runFilters = ref({
  workflowKey: initialWorkflowKey,
  status: '',
  bizKey: '',
})

const runsWorkflowId = computed(() => {
  const key = runFilters.value.workflowKey.trim()
  if (!key) return undefined
  const matched = Object.values(workflowMap.value).find((item) => item.workflowKey === key)
  return matched?.id
})

/** 填写了 workflowKey 但清单中没有匹配项时，接口会退化成「查全部」，这里显式提示并阻止误查 */
const runWorkflowNotFound = computed(() => {
  const key = runFilters.value.workflowKey.trim()
  return Boolean(key) && runsWorkflowId.value === undefined
})

/* ---------- 执行记录 ---------- */

const runList = ref<AiWorkflowRunListItem[]>([])
const runLoading = ref(false)
const runLoadError = ref(false)
const runTotal = ref(0)
const runPage = ref(1)
const runPageSize = ref(20)

/** runId → 步骤明细（展开时懒加载，避免列表接口带大字段） */
const stepsMap = ref<Record<number, AiWorkflowStepItem[]>>({})
const stepsLoading = ref<Record<number, boolean>>({})

const RUN_STATUS_OPTIONS = [
  { label: '运行中', value: 'RUNNING' },
  { label: '成功', value: 'SUCCESS' },
  { label: '失败', value: 'FAILED' },
  { label: '已取消', value: 'CANCELLED' },
  { label: '已中断', value: 'INTERRUPTED' },
]

const runSearchFields: FieldConfig[] = [
  { prop: 'workflowKey', label: '工作流', type: 'input', placeholder: 'workflowKey', width: '200px' },
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    placeholder: '全部',
    width: '130px',
    clearable: true,
    options: RUN_STATUS_OPTIONS,
  },
  { prop: 'bizKey', label: '业务键', type: 'input', placeholder: '如股票代码', width: '160px' },
]

const runColumns: ColumnConfig[] = [
  { prop: 'workflowKey', label: '工作流', minWidth: 220 },
  { prop: 'status', label: '状态', width: 90 },
  { prop: 'durationMs', label: '耗时', width: 90, align: 'right' },
  { prop: 'startTime', label: '开始时间', width: 150 },
  { prop: 'finishTime', label: '结束时间', width: 150 },
  { prop: 'runNo', label: '运行编号', width: 200, ellipsis: true },
  { prop: 'errorMessage', label: '错误信息', minWidth: 200, ellipsis: true },
]

const runEmptyText = computed(() => {
  if (runLoadError.value) return '加载失败，请稍后重试'
  if (runWorkflowNotFound.value) return '未找到该工作流，请填写完整的 workflowKey'
  return '暂无执行记录'
})

const RUN_STATUS_LABELS: Record<string, string> = {
  RUNNING: '运行中',
  SUCCESS: '成功',
  FAILED: '失败',
  CANCELLED: '已取消',
  INTERRUPTED: '已中断',
}

function runStatusLabel(status: string): string {
  return RUN_STATUS_LABELS[status] ?? status
}

function runStatusTagType(status: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'FAILED') return 'danger'
  if (status === 'RUNNING') return 'warning'
  if (['CANCELLED', 'INTERRUPTED'].includes(status)) return 'info'
  return 'info'
}

/** 耗时：超过 1s 用秒展示，否则毫秒；null 显示 —（口径与执行监控页一致） */
function formatDurationMs(value: number | null | undefined): string {
  if (value == null) return '—'
  if (value >= 1000) return `${(value / 1000).toFixed(1)}s`
  return `${value}ms`
}

function workflowKeyOf(workflowId: number): string {
  return workflowMap.value[workflowId]?.workflowKey || `ID ${workflowId}`
}

function workflowNameOf(workflowId: number): string {
  const name = workflowMap.value[workflowId]?.workflowName
  return name ? `（${name}）` : ''
}

/** 工作流清单只需拉一次：runs 筛选与 workflow_key 展示都依赖它 */
async function loadWorkflows() {
  try {
    const res = await getAiWorkflows()
    if (res.code !== 0 || !res.data) return
    const map: Record<number, AiWorkflowListItem> = {}
    for (const item of res.data) map[item.id] = item
    workflowMap.value = map
  } catch {
    // 清单失败不影响列表展示：workflow_key 退化为 ID xxx
  }
}

function handleRunSearch() {
  runPage.value = 1
  loadRuns()
}

function handleRunReset() {
  runFilters.value = { workflowKey: '', status: '', bizKey: '' }
  runPage.value = 1
  loadRuns()
}

function handleRunPageChange(p: number) {
  runPage.value = p
  loadRuns()
}

function handleRunSizeChange(size: number) {
  runPageSize.value = size
  runPage.value = 1
  loadRuns()
}

/** 展开步骤：首次展开时按 runId 拉 run 详情（含 steps），之后走缓存 */
function handleRunExpandChange(row: AiWorkflowRunListItem, expanded: boolean | AiWorkflowRunListItem[]) {
  const isExpanded = Array.isArray(expanded) ? expanded.length > 0 : Boolean(expanded)
  if (!isExpanded || stepsMap.value[row.id]) return
  loadRunSteps(row.id)
}

async function loadRunSteps(runId: number) {
  stepsLoading.value[runId] = true
  try {
    const res = await getAiWorkflowRunDetail(runId)
    stepsMap.value[runId] = res.code === 0 && res.data ? res.data.steps || [] : []
    if (res.code !== 0) ElMessage.error(res.message || '加载步骤明细失败')
  } catch {
    // HTTP 层错误已由 request.ts 统一提示，这里保留空明细避免展开区一直 loading
    stepsMap.value[runId] = []
  } finally {
    stepsLoading.value[runId] = false
  }
}

async function loadRuns() {
  if (runWorkflowNotFound.value) {
    runList.value = []
    runTotal.value = 0
    runLoadError.value = false
    return
  }
  runLoading.value = true
  try {
    const res = await getAiWorkflowRuns({
      page: runPage.value,
      pageSize: runPageSize.value,
      workflowId: runsWorkflowId.value,
      status: runFilters.value.status || undefined,
      bizKey: runFilters.value.bizKey.trim() || undefined,
    })
    // 业务错误（如 5000）走 HTTP 200 返回，必须显式判断，否则会静默显示成「暂无数据」
    if (res.code !== 0 || !res.data) {
      runList.value = []
      runTotal.value = 0
      runLoadError.value = true
      ElMessage.error(res.message || '加载执行记录失败')
      return
    }
    runLoadError.value = false
    runList.value = res.data.list || []
    runTotal.value = res.data.total || 0
  } catch {
    // HTTP / 网络层错误已由 request.ts 拦截器统一提示
    runList.value = []
    runTotal.value = 0
    runLoadError.value = true
  } finally {
    runLoading.value = false
  }
}

/* ---------- 定义变更（原审计列表） ---------- */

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

/** 同一路由不同 query 不会重新挂载，这里跟随 workflowKey 变化刷新两个 tab */
watch(
  () => route.query.workflowKey,
  (value) => {
    const next = typeof value === 'string' ? value : ''
    if (next === filters.value.workflowKey) return
    filters.value.workflowKey = next
    runFilters.value.workflowKey = next
    page.value = 1
    runPage.value = 1
    loadLogs()
    loadRuns()
  },
)

onMounted(async () => {
  // 先拿工作流清单：runs 的 workflowKey 筛选与展示都依赖 id → key 映射
  await loadWorkflows()
  loadRuns()
  loadLogs()
})
</script>

<style scoped>
.audit-logs__key {
  font-family: monospace;
  font-size: 12px;
}
.audit-logs__muted {
  margin-left: 4px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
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
.audit-logs__error {
  color: var(--el-color-danger, #f56c6c);
}
.audit-logs__steps {
  padding: 4px 12px 8px;
}
</style>
