<!--
  试运行结果（U2）

  两种模式共用同一个结果弹窗，但信息重心不同：
  - validate_only：图统计、调用估算、生效上限、错误定位（未调用模型）
  - live：run 汇总 + 节点级轨迹（耗时 / 尝试次数 / 输出摘要，展开看完整输入输出）
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="900px"
    top="6vh"
    append-to-body
    destroy-on-close
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <!-- 只校验 -->
    <template v-if="validateResult">
      <el-alert
        :type="validateResult.valid ? 'success' : 'error'"
        :closable="false"
        show-icon
        :title="validateResult.valid ? '校验通过（未调用模型，未产生成本）' : `校验未通过：${validateResult.errors.length} 项问题（未调用模型）`"
      />

      <el-descriptions :column="3" border size="small" class="wf-trial__desc">
        <el-descriptions-item label="节点 / 边">
          {{ validateResult.stats ? `${validateResult.stats.nodeCount} / ${validateResult.stats.edgeCount}` : '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="LLM 节点">
          {{ validateResult.stats?.llmNodeCount ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="写节点 / 批量">
          {{ validateResult.stats ? `${validateResult.stats.writeNodeCount} / ${validateResult.stats.batchNodeCount}` : '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="预计 LLM 调用">
          {{ estimatedText }}
        </el-descriptions-item>
        <el-descriptions-item label="定义来源">
          {{ validateResult.definitionSource === 'request' ? '当前画布（含未保存改动）' : '库中最新草稿' }}
        </el-descriptions-item>
        <el-descriptions-item label="草稿版本 ID">
          {{ validateResult.draftVersionId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="生效上限" :span="3">
          {{ limitsText }}
        </el-descriptions-item>
      </el-descriptions>

      <div v-if="issues.length" class="wf-trial__section">
        <div class="wf-trial__subtitle">问题（点击定位到画布节点）</div>
        <button
          v-for="(issue, index) in issues"
          :key="index"
          type="button"
          class="wf-trial__issue"
          @click="emit('focus', issue)"
        >
          <el-tag size="small" type="danger" effect="plain">错误</el-tag>
          <span>{{ issue.message }}</span>
          <span v-if="issue.nodeKey" class="wf-trial__issue-key">→ {{ issue.nodeKey }}</span>
        </button>
      </div>

      <div v-if="validateResult.warnings.length" class="wf-trial__section">
        <div class="wf-trial__subtitle">提示</div>
        <ul class="wf-trial__list">
          <li v-for="(item, index) in validateResult.warnings" :key="index">{{ item }}</li>
        </ul>
      </div>
    </template>

    <!-- 真实试运行 -->
    <template v-else-if="liveResult">
      <el-alert
        :type="outcome.status === 'SUCCESS' ? 'success' : 'warning'"
        :closable="false"
        show-icon
        :title="`真实试运行：${outcome.status}（TRIAL 记录，不写正式业务数据）`"
      />

      <el-descriptions :column="4" border size="small" class="wf-trial__desc">
        <el-descriptions-item label="运行号">{{ outcome.runNo }}</el-descriptions-item>
        <el-descriptions-item label="总步数">{{ outcome.totalSteps }}</el-descriptions-item>
        <el-descriptions-item label="耗时">{{ formatDuration(outcome.durationMs) }}</el-descriptions-item>
        <el-descriptions-item label="LLM 调用">{{ outcome.llmCalls }}</el-descriptions-item>
        <el-descriptions-item label="工具调用">{{ outcome.toolCalls }}</el-descriptions-item>
        <el-descriptions-item label="Token（入/出）">
          {{ outcome.promptTokens }} / {{ outcome.completionTokens }}
        </el-descriptions-item>
        <el-descriptions-item label="成本">{{ outcome.costYuan }} 元</el-descriptions-item>
        <el-descriptions-item label="定义来源">
          {{ liveResult.definitionSource === 'request' ? '当前画布' : '库中草稿' }}
        </el-descriptions-item>
        <el-descriptions-item v-if="outcome.shadowBlocked" label="影子模式拦截写操作" :span="4">
          {{ outcome.shadowBlocked }} 次（试运行按设计不写正式数据）
        </el-descriptions-item>
        <el-descriptions-item v-if="outcome.errorMessage" label="失败原因" :span="4">
          {{ failureText }}
        </el-descriptions-item>
      </el-descriptions>

      <div v-if="liveResult.warnings.length" class="wf-trial__section">
        <div class="wf-trial__subtitle">提示</div>
        <ul class="wf-trial__list">
          <li v-for="(item, index) in liveResult.warnings" :key="index">{{ item }}</li>
        </ul>
      </div>

      <div class="wf-trial__section">
        <div class="wf-trial__subtitle">
          节点轨迹
          <span class="wf-trial__muted">（节点级只记录尝试次数；LLM/工具调用总数见上方汇总）</span>
        </div>
        <el-table
          v-loading="stepsLoading"
          :data="steps"
          row-key="id"
          size="small"
          max-height="340"
          empty-text="没有节点轨迹"
          @expand-change="handleExpand"
        >
          <el-table-column type="expand">
            <template #default="{ row }">
              <div class="wf-trial__step-detail">
                <div v-if="loadingIds.includes(row.id)" class="wf-trial__muted">加载完整输入输出…</div>
                <template v-else-if="detailMap[row.id]">
                  <div class="wf-trial__subtitle">输入</div>
                  <pre class="wf-trial__pre">{{ pretty(detailMap[row.id]?.inputJson) }}</pre>
                  <div class="wf-trial__subtitle">输出</div>
                  <pre class="wf-trial__pre">{{ pretty(detailMap[row.id]?.outputJson) }}</pre>
                  <div v-if="detailMap[row.id]?.inputJsonTruncated || detailMap[row.id]?.outputJsonTruncated" class="wf-trial__muted">
                    内容超过 32KB 已截断
                  </div>
                </template>
                <div v-else class="wf-trial__muted">完整输入输出加载失败（不影响上方摘要）</div>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="nodeKey" label="节点" min-width="150" show-overflow-tooltip />
          <el-table-column prop="nodeType" label="类型" width="100" />
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="statusType(row.status)">{{ row.status }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="耗时" width="90">
            <template #default="{ row }">{{ formatDuration(row.durationMs) }}</template>
          </el-table-column>
          <el-table-column prop="attemptNo" label="尝试" width="70" />
          <el-table-column prop="outputSummary" label="输出摘要" min-width="220" show-overflow-tooltip />
        </el-table>
      </div>
    </template>

    <template #footer>
      <el-button type="primary" @click="emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { getAiWorkflowStepDetail } from '@/api/aiWorkflowRegistry'
import type {
  AiWorkflowStepDetail,
  AiWorkflowStepItem,
  AiWorkflowTrialLiveResult,
  AiWorkflowTrialRunResult,
  AiWorkflowTrialValidateResult,
} from '@/types'
import type { ValidationIssue } from './useGraphValidation'
import { formatDiagnosticsError } from './diagnosticsErrors'

defineOptions({ name: 'TrialRunResultDialog' })

const props = defineProps<{
  modelValue: boolean
  result: AiWorkflowTrialRunResult | null
  issues: ValidationIssue[]
  steps: AiWorkflowStepItem[]
  stepsLoading: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'focus', issue: ValidationIssue): void
}>()

const validateResult = computed<AiWorkflowTrialValidateResult | null>(() => {
  const current = props.result
  return current && current.mode === 'validate_only' ? current : null
})
const liveResult = computed<AiWorkflowTrialLiveResult | null>(() => {
  const current = props.result
  return current && current.mode === 'live' ? current : null
})
const outcome = computed(() => liveResult.value?.outcome ?? ({} as AiWorkflowTrialLiveResult['outcome']))
const title = computed(() => (liveResult.value ? '试运行结果（真实调用）' : '校验结果（未调用模型）'))

/** outcome.errorMessage 自带 [CODE]，配额类要翻成人话，不能把细分码直接甩给用户 */
const failureText = computed(() => {
  const current = outcome.value
  if (!current.errorMessage) return ''
  return formatDiagnosticsError({ errorCode: current.errorCodeName ?? '', message: current.errorMessage })
})

const estimatedText = computed(() => {
  const stats = validateResult.value?.stats
  if (!stats) return '—'
  if (stats.estimatedLlmCalls == null) return '无法估算'
  return `${stats.estimatedLlmCalls} 次${stats.conservative ? '（保守估算）' : '（估算）'}`
})

const limitsText = computed(() => {
  const limits = validateResult.value?.limits
  if (!limits) return '—'
  const cost = limits.maxCostYuan != null ? `${limits.maxCostYuan} 元` : '不限'
  const batch = limits.maxBatchItems != null ? `${limits.maxBatchItems} 条/批` : '不限'
  return `步数 ${limits.maxSteps} · LLM ${limits.maxLlmCalls} 次 · 成本 ${cost} · 批量 ${batch}`
})

/* 行展开时按需拉取完整输入输出（run 详情只有摘要） */
const detailMap = ref<Record<number, AiWorkflowStepDetail | null>>({})
const loadingIds = ref<number[]>([])

async function handleExpand(row: AiWorkflowStepItem, expandedRows: AiWorkflowStepItem[]) {
  if (!expandedRows.includes(row)) return
  if (detailMap.value[row.id] || loadingIds.value.includes(row.id)) return
  loadingIds.value.push(row.id)
  try {
    const res = await getAiWorkflowStepDetail(row.id)
    detailMap.value[row.id] = res.code === 0 && res.data ? res.data : null
  } catch {
    detailMap.value[row.id] = null
  } finally {
    loadingIds.value = loadingIds.value.filter((id) => id !== row.id)
  }
}

function pretty(raw: string | null | undefined): string {
  if (!raw) return '—'
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return '—'
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`
}

function statusType(status: string): 'success' | 'danger' | 'warning' | 'info' {
  if (status === 'SUCCESS' || status === 'success') return 'success'
  if (status === 'FAILED' || status === 'failed') return 'danger'
  if (status === 'SKIPPED' || status === 'skipped') return 'warning'
  return 'info'
}
</script>

<style scoped>
.wf-trial__desc {
  margin-top: 12px;
}
.wf-trial__section {
  margin-top: 14px;
}
.wf-trial__subtitle {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.wf-trial__muted {
  font-weight: 400;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.wf-trial__list {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.8;
  color: var(--el-text-color-regular);
}
.wf-trial__issue {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  margin-bottom: 6px;
  font-size: 12px;
  line-height: 1.6;
  text-align: left;
  cursor: pointer;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  color: var(--el-text-color-regular);
}
.wf-trial__issue:hover {
  border-color: var(--el-color-primary);
}
.wf-trial__issue-key {
  margin-left: auto;
  color: var(--el-color-primary);
}
.wf-trial__step-detail {
  padding: 8px 16px 12px;
}
.wf-trial__pre {
  max-height: 220px;
  padding: 8px 10px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}
</style>
