<!--
 * 工作流执行记录弹窗（只读）
 * 列表：GET /ai-workflows/runs（瘦投影 + 索引列排序 + 服务端分页）
 * 详情：GET /ai-workflows/runs/:runId（主表 + step trace 瘦投影，逐次尝试 attemptNo）
 * 单步：GET /ai-workflows/steps/:stepId（唯一读取 input/output JSON，后端 32KB 截断）
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="1080px"
    destroy-on-close
    @update:model-value="(v: boolean) => $emit('update:modelValue', v)"
  >
    <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />

    <BaseTable
      :columns="runColumns"
      :data="runs"
      :loading="runsLoading"
      show-actions
      :action-width="110"
      :total="total"
      :page="page"
      :page-size="pageSize"
      empty-text="暂无执行记录"
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
    >
      <template #col-status="{ row }">
        <el-tag size="small" :type="statusTagType(row.status)">{{ statusLabel(row.status) }}</el-tag>
      </template>
      <template #col-fallbackUsed="{ row }">
        <el-tag v-if="row.fallbackUsed" size="small" type="warning">已回落</el-tag>
        <span v-else>—</span>
      </template>
      <template #col-costYuan="{ row }">
        {{ Number(row.costYuan || 0).toFixed(4) }}
      </template>
      <template #col-startedAt="{ row }">
        {{ formatDateTime(row.startedAt) }}
      </template>
      <template #col-errorMessage="{ row }">
        <span class="run-panel__error">{{ row.errorMessage || '—' }}</span>
      </template>
      <template #action="{ row }">
        <el-button size="small" type="primary" text @click="loadRunDetail(row.id)">Trace</el-button>
      </template>
    </BaseTable>

    <div v-if="activeRunId" class="run-panel__trace">
      <div class="run-panel__trace-head">
        <span class="run-panel__trace-title">Step Trace - run #{{ activeRunId }}（{{ steps.length }} 条）</span>
        <el-button size="small" text @click="clearTrace">收起</el-button>
      </div>
      <!-- 批次逐项汇总：仅当 step 里存在 batch 子步骤（parentStepId 非空）时渲染，与下方 trace 并存 -->
      <RunIterationSummary v-if="hasIterationSteps" :steps="steps" />
      <BaseTable
        :columns="stepColumns"
        :data="steps"
        :loading="stepsLoading"
        show-actions
        :action-width="90"
        :show-pagination="false"
        empty-text="暂无节点记录"
      >
        <template #col-status="{ row }">
          <el-tag size="small" :type="statusTagType(row.status)">{{ statusLabel(row.status) }}</el-tag>
        </template>
        <template #col-attemptNo="{ row }">
          <el-tag size="small" :type="row.attemptNo > 1 ? 'warning' : 'info'">第 {{ row.attemptNo }} 次</el-tag>
        </template>
        <template #col-startedAt="{ row }">
          {{ formatDateTime(row.startedAt) }}
        </template>
        <template #action="{ row }">
          <el-button size="small" type="info" text @click="loadStepDetail(row.id)">详情</el-button>
        </template>
      </BaseTable>
    </div>

    <!-- 单步 input/output JSON（只读，超长已截断） -->
    <el-dialog v-model="stepDialogVisible" title="节点执行详情（只读）" width="860px" append-to-body>
      <div v-if="stepDetail" class="run-panel__json">
        <div class="run-panel__json-block">
          <span class="run-panel__json-title">input_json{{ stepDetail.inputJsonTruncated ? '（超 32KB 已截断）' : '' }}</span>
          <pre class="run-panel__json-pre">{{ stepDetail.inputJson || '—' }}</pre>
        </div>
        <div class="run-panel__json-block">
          <span class="run-panel__json-title">output_json{{ stepDetail.outputJsonTruncated ? '（超 32KB 已截断）' : '' }}</span>
          <pre class="run-panel__json-pre">{{ stepDetail.outputJson || '—' }}</pre>
        </div>
      </div>
    </el-dialog>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowRunsDrawer' })

import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getAiWorkflowRunDetail,
  getAiWorkflowRuns,
  getAiWorkflowStepDetail,
} from '@/api/aiWorkflowRegistry'
import { SearchBar, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import RunIterationSummary from './RunIterationSummary.vue'
import type {
  AiWorkflowListItem,
  AiWorkflowRunListItem,
  AiWorkflowStepDetail,
  AiWorkflowStepItem,
} from '@/types'
import { formatDateTime } from '@/utils/format'

const props = defineProps<{
  modelValue: boolean
  workflow: AiWorkflowListItem | null
}>()

defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const runs = ref<AiWorkflowRunListItem[]>([])
const runsLoading = ref(false)
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const filters = ref({ status: '', bizKey: '' })

const steps = ref<AiWorkflowStepItem[]>([])
const stepsLoading = ref(false)
const activeRunId = ref<number | null>(null)

/** 存在 batch 容器子步骤才展示「按项汇总」，无 batch 的 run 不渲染空面板 */
const hasIterationSteps = computed(() => steps.value.some((step) => step.parentStepId != null))

const stepDetail = ref<AiWorkflowStepDetail | null>(null)
const stepDialogVisible = ref(false)

const title = computed(() => {
  const wf = props.workflow
  return wf ? `执行记录 - ${wf.workflowName}（${wf.workflowKey}）` : '执行记录'
})

/**
 * 状态展示文案（C-D 新增 PARTIAL / WAITING_APPROVAL）
 * 旧页面兜底：未知状态原样输出，不因后端新增枚举而白屏或报错。
 */
const STATUS_LABELS: Record<string, string> = {
  PENDING: '待执行',
  RUNNING: '执行中',
  SUCCESS: '成功',
  FAILED: '失败',
  CANCELLED: '已取消',
  INTERRUPTED: '已中断',
  PARTIAL: '部分成功',
  WAITING_APPROVAL: '待审批',
}

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status
}

const searchFields: FieldConfig[] = [
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    placeholder: '全部',
    width: '140px',
    clearable: true,
    options: ['PENDING', 'RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED', 'CANCELLED', 'INTERRUPTED', 'WAITING_APPROVAL']
      .map((s) => ({ label: STATUS_LABELS[s] ?? s, value: s })),
  },
  { prop: 'bizKey', label: '业务键', type: 'input', placeholder: 'bizKey', width: '200px' },
]

const runColumns: ColumnConfig[] = [
  { prop: 'runNo', label: 'runNo', minWidth: 190 },
  { prop: 'status', label: '状态', width: 100 },
  { prop: 'totalSteps', label: '步数', width: 70, align: 'center' },
  { prop: 'llmCalls', label: 'LLM', width: 70, align: 'center' },
  { prop: 'toolCalls', label: 'Tool', width: 70, align: 'center' },
  { prop: 'costYuan', label: '成本(元)', width: 100, align: 'right' },
  { prop: 'durationMs', label: '耗时(ms)', width: 100, align: 'right' },
  { prop: 'fallbackUsed', label: '回落', width: 90, align: 'center' },
  { prop: 'startedAt', label: '开始时间', width: 150 },
  { prop: 'errorMessage', label: '错误信息', minWidth: 160, ellipsis: true },
]

const stepColumns: ColumnConfig[] = [
  { prop: 'seq', label: '序号', width: 70, align: 'center' },
  { prop: 'nodeKey', label: '节点', minWidth: 120 },
  { prop: 'nodeType', label: '类型', width: 90, align: 'center' },
  { prop: 'status', label: '状态', width: 100 },
  { prop: 'attemptNo', label: '尝试', width: 90, align: 'center' },
  { prop: 'durationMs', label: '耗时(ms)', width: 100, align: 'right' },
  { prop: 'inputSummary', label: '输入摘要', minWidth: 160, ellipsis: true },
  { prop: 'outputSummary', label: '输出摘要', minWidth: 160, ellipsis: true },
  { prop: 'startedAt', label: '开始时间', width: 150 },
]

function statusTagType(status: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'FAILED') return 'danger'
  // PARTIAL 表示「主流程走完但部分节点降级」，用 warning 与完全失败区分
  if (status === 'CANCELLED' || status === 'INTERRUPTED' || status === 'PARTIAL' || status === 'WAITING_APPROVAL') {
    return 'warning'
  }
  return 'info'
}

function handlePageChange(p: number) {
  page.value = p
  loadRuns()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadRuns()
}

function handleSearch() {
  page.value = 1
  loadRuns()
}

function handleReset() {
  filters.value.status = ''
  filters.value.bizKey = ''
  page.value = 1
  loadRuns()
}

async function loadRuns() {
  if (!props.workflow) return
  runsLoading.value = true
  try {
    const res = await getAiWorkflowRuns({
      page: page.value,
      pageSize: pageSize.value,
      workflowId: props.workflow.id,
      status: filters.value.status || undefined,
      bizKey: filters.value.bizKey || undefined,
    })
    runs.value = res.data.list || []
    total.value = res.data.total || 0
  } catch (e: any) {
    ElMessage.error(e?.message || '加载执行记录失败')
  } finally {
    runsLoading.value = false
  }
}

async function loadRunDetail(runId: number) {
  activeRunId.value = runId
  stepsLoading.value = true
  try {
    const res = await getAiWorkflowRunDetail(runId)
    steps.value = res.data.steps || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载节点记录失败')
  } finally {
    stepsLoading.value = false
  }
}

function clearTrace() {
  activeRunId.value = null
  steps.value = []
}

async function loadStepDetail(stepId: number) {
  try {
    const res = await getAiWorkflowStepDetail(stepId)
    stepDetail.value = res.data
    stepDialogVisible.value = true
  } catch (e: any) {
    ElMessage.error(e?.message || '加载节点详情失败')
  }
}

/** 打开弹窗时按当前工作流重置并加载第一页 */
watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    page.value = 1
    filters.value = { status: '', bizKey: '' }
    clearTrace()
    loadRuns()
  },
)
</script>

<style scoped>
.run-panel__trace {
  margin-top: 16px;
}
.run-panel__trace-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.run-panel__trace-title {
  font-size: 13px;
  font-weight: 600;
}
.run-panel__error {
  color: var(--danger, #f56c6c);
  font-size: 12px;
}
.run-panel__json {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.run-panel__json-title {
  font-size: 12px;
  color: var(--text-secondary, #606266);
}
.run-panel__json-pre {
  max-height: 260px;
  overflow: auto;
  margin: 4px 0 0;
  padding: 8px;
  font-size: 12px;
  line-height: 1.5;
  background: var(--bg-muted, #f5f7fa);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
