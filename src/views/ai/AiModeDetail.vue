<!--
 * AI 智能体调试台（详情页）
 * 大模型 + 绑定技能 + 系统提示词（需保存后生效）+ 测试模板/输入 → 一键调试
 * 完整展示：请求日志、返回日志、解析结果；历史调试记录可回看
-->
<template>
  <div class="ai-mode-detail">
    <!-- 顶部：智能体信息 -->
    <BaseCard>
      <div class="detail-header">
        <div>
          <h3 class="mode-title">
            {{ mode?.modeName || '智能体调试' }}
            <el-tag v-if="isMultiAgent" size="small" type="warning" style="margin-left: 8px;">多Agent</el-tag>
          </h3>
          <p v-if="mode?.description" class="mode-desc">{{ mode.description }}</p>
        </div>
        <div class="header-actions">
          <el-tag v-if="mode" :type="mode.enabled ? 'success' : 'danger'" size="small">
            {{ mode.enabled ? '已启用' : '已停用' }}
          </el-tag>
          <el-button size="small" text @click="router.back()">返回列表</el-button>
        </div>
      </div>
    </BaseCard>

    <!-- 配置区 -->
    <BaseCard title="调试配置">
      <el-form label-width="90px" label-position="left">
        <el-form-item label="大模型选择" required>
          <el-select
            v-model="debugForm.modelId"
            placeholder="请选择大模型"
            style="width: 320px;"
          >
            <el-option
              v-for="opt in modelOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
          <span v-if="!modelOptions.length" class="form-tip">暂无大模型，请先在「AI 设置」中配置</span>
        </el-form-item>

        <el-form-item label="调用 Skills">
          <el-select
            v-model="debugForm.skillIds"
            multiple
            clearable
            collapse-tags
            collapse-tags-tooltip
            placeholder="选择要调用的技能（默认已预填智能体绑定）"
            style="width: 100%;"
          >
            <el-option
              v-for="opt in skillOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
          <span v-if="isDirty" class="form-tip form-tip--warn">修改尚未生效，请先保存</span>
        </el-form-item>

        <el-form-item label="系统提示词">
          <el-input
            v-model="debugForm.systemPrompt"
            type="textarea"
            :rows="4"
            placeholder="自定义系统提示词（留空则仅使用技能内容），技能内容会自动追加在后"
          />
          <span v-if="isDirty" class="form-tip form-tip--warn">修改尚未生效，请先保存</span>
        </el-form-item>

        <el-form-item label="测试模板">
          <el-select
            v-model="selectedTemplateLabel"
            clearable
            placeholder="选择测试模板（可清空后自行输入）"
            style="width: 320px;"
            @change="handleTemplateChange"
          >
            <el-option
              v-for="opt in templateOptions"
              :key="opt.label"
              :label="opt.label"
              :value="opt.label"
            />
          </el-select>
          <span class="form-tip">选择后填入下方测试输入，可再修改</span>
        </el-form-item>

        <el-form-item label="测试输入" required>
          <el-input
            v-model="debugForm.input"
            type="textarea"
            :rows="4"
            placeholder="输入测试内容，如一条股票短信、一段文本等"
          />
        </el-form-item>

        <el-form-item>
          <el-button type="success" :loading="saving" :disabled="!isDirty" @click="handleSaveConfig">
            保存配置
          </el-button>
          <el-button type="primary" :loading="running" :disabled="running" @click="handleRun">
            发送调试
          </el-button>
          <el-button v-if="running" type="danger" :loading="cancelling" @click="handleCancel">
            取消调试
          </el-button>
          <span class="form-tip">{{ isDirty ? '有未保存修改，调试将使用库中已保存配置；请先保存后再调试' : runTipText }}</span>
        </el-form-item>
      </el-form>
    </BaseCard>

    <!-- 结果区 -->
    <BaseCard title="调试结果">
      <el-tabs v-model="activeTab">
        <!-- 请求日志 -->
        <el-tab-pane label="请求日志" name="request">
          <div v-if="requestLog" class="log-block">
            <pre class="log-pre">{{ requestLog }}</pre>
          </div>
          <el-empty v-else description="尚未调试，点击「发送调试」生成请求日志" :image-size="60" />
        </el-tab-pane>

        <!-- 返回日志 -->
        <el-tab-pane label="返回日志" name="response">
          <template v-if="runStatus === 'error' || runStatus === 'cancelled' || runStatus === 'interrupted'">
            <el-alert
              v-if="errorMessage"
              :title="errorMessage"
              :type="runStatus === 'error' ? 'error' : 'warning'"
              :closable="false"
              show-icon
            />
            <el-empty v-else :description="runStatus === 'cancelled' ? '已取消' : runStatus === 'interrupted' ? '服务重启导致中断' : '调用失败'" :image-size="60" />
          </template>
          <div v-else-if="running" class="log-block">
            <span class="form-tip">运行中，每 2 秒自动刷新结果…</span>
          </div>
          <div v-else-if="responseLog" class="log-block">
            <pre class="log-pre">{{ responseLog }}</pre>
          </div>
          <el-empty v-else description="尚未调试，点击「发送调试」生成返回日志" :image-size="60" />
        </el-tab-pane>

        <!-- 解析结果 -->
        <el-tab-pane label="解析结果" name="parse">
          <div v-if="parseResult" class="log-block">
            <div class="parse-header">
              <el-tag size="small" type="success">解析成功</el-tag>
            </div>
            <pre class="log-pre">{{ parseResultText }}</pre>
          </div>
          <el-empty
            v-else-if="parseStatus === 'failed'"
            description="解析失败：返回内容中未提取到有效 JSON"
            :image-size="60"
          />
          <el-empty v-else description="尚未调试，点击「发送调试」生成解析结果" :image-size="60" />
        </el-tab-pane>

        <!-- Agent 轨迹（多 Agent 运行方式） -->
        <el-tab-pane v-if="agentTraces.length" label="Agent 轨迹" name="traces">
          <el-collapse>
            <el-collapse-item
              v-for="(trace, idx) in agentTraces"
              :key="`${trace.role}-${idx}`"
              :name="`${trace.role}-${idx}`"
            >
              <template #title>
                <span style="display: flex; align-items: center; gap: 8px;">
                  <strong>{{ trace.name || trace.role }}</strong>
                  <el-tag size="small" :type="trace.status === 'success' ? 'success' : 'danger'">
                    {{ trace.status === 'success' ? '成功' : '失败' }}
                  </el-tag>
                  <el-tag
                    size="small"
                    :type="trace.parseStatus === 'success' ? 'success' : trace.parseStatus === 'failed' ? 'danger' : 'info'"
                  >
                    解析{{ parseStatusText(trace.parseStatus || 'none') }}
                  </el-tag>
                  <span style="font-size: 12px; color: var(--text-secondary);">
                    {{ trace.durationMs != null ? `${trace.durationMs}ms` : '' }}
                  </span>
                </span>
              </template>
              <el-alert
                v-if="trace.errorMessage"
                :title="trace.errorMessage"
                type="error"
                :closable="false"
                show-icon
                style="margin-bottom: 8px;"
              />
              <div class="log-block" style="margin-bottom: 8px;">
                <div class="parse-header"><el-tag size="small">解析 JSON</el-tag></div>
                <pre class="log-pre">{{ formatTraceJson(trace.parseResult) }}</pre>
              </div>
              <div class="log-block">
                <div class="parse-header"><el-tag size="small">原始返回</el-tag></div>
                <pre class="log-pre">{{ trace.responseLog || '无' }}</pre>
              </div>
            </el-collapse-item>
          </el-collapse>
        </el-tab-pane>
      </el-tabs>
    </BaseCard>

    <!-- 历史运行记录 -->
    <BaseCard title="历史调试记录">
      <BaseTable
        :columns="runColumns"
        :data="runsList"
        :loading="runsLoading"
        show-actions
        :action-width="90"
        :total="runsTotal"
        :page="runsPage"
        :page-size="runsPageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <!-- 状态列 -->
        <template #col-status="{ row }">
          <el-tag size="small" :type="statusTagType(row.status)">{{ statusText(row.status) }}</el-tag>
        </template>

        <!-- Token 列 -->
        <template #col-promptTokens="{ row }">
          {{ row.promptTokens != null ? row.promptTokens : '—' }}
        </template>
        <template #col-completionTokens="{ row }">
          {{ row.completionTokens != null ? row.completionTokens : '—' }}
        </template>

        <!-- 成本列 -->
        <template #col-costYuan="{ row }">
          {{ row.costYuan != null ? `¥${Number(row.costYuan).toFixed(4)}` : '—' }}
        </template>

        <!-- 解析状态列 -->
        <template #col-parseStatus="{ row }">
          <el-tag
            size="small"
            :type="row.parseStatus === 'success' ? 'success' : row.parseStatus === 'failed' ? 'danger' : 'info'"
          >
            {{ parseStatusText(row.parseStatus) }}
          </el-tag>
        </template>

        <!-- 时间列 -->
        <template #col-createdAt="{ row }">
          {{ formatTime(row.createdAt) }}
        </template>

        <!-- 空数据 -->
        <template #empty>
          <el-empty description="暂无调试记录" />
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button size="small" type="primary" text @click="openRunDetail(row)">查看</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 用量统计 -->
    <BaseCard title="用量统计（近 30 天）">
      <BaseTable
        :columns="usageColumns"
        :data="usageStats?.models || []"
        :loading="usageLoading"
        :show-pagination="false"
        :show-actions="false"
      >
        <template #col-costYuan="{ row }">
          {{ row.costYuan != null ? `¥${Number(row.costYuan).toFixed(4)}` : '—' }}
        </template>
        <template #col-avgDurationMs="{ row }">
          {{ row.avgDurationMs != null ? `${Math.round(Number(row.avgDurationMs))}ms` : '—' }}
        </template>
        <template #empty>
          <el-empty description="暂无用量数据" :image-size="60" />
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 运行记录详情弹窗 -->
    <el-dialog
      v-model="runDetailVisible"
      :title="`调试记录 #${runDetail?.id || ''}`"
      width="820px"
      destroy-on-close
    >
      <div v-if="runDetail" class="run-detail">
        <div class="run-meta">
          <el-tag size="small" :type="statusTagType(runDetail.status)">{{ statusText(runDetail.status) }}</el-tag>
          <span class="run-meta-item">模型：{{ runDetail.modelName }}</span>
          <span class="run-meta-item">耗时：{{ runDetail.durationMs != null ? `${runDetail.durationMs}ms` : '—' }}</span>
          <span class="run-meta-item">
            Token：{{ runDetail.promptTokens != null ? `${runDetail.promptTokens}+${runDetail.completionTokens ?? 0}` : '—' }}
          </span>
          <span class="run-meta-item">
            成本：{{ runDetail.costYuan != null ? `¥${Number(runDetail.costYuan).toFixed(4)}` : '—' }}
          </span>
          <span class="run-meta-item">时间：{{ formatTime(runDetail.createdAt) }}</span>
        </div>
        <el-alert
          v-if="runDetail.errorMessage"
          :title="runDetail.errorMessage"
          type="error"
          :closable="false"
          show-icon
          style="margin-bottom: 6px;"
        />
        <el-tabs>
          <el-tab-pane label="请求日志">
            <pre class="log-pre">{{ runDetail.requestLog || '无' }}</pre>
          </el-tab-pane>
          <el-tab-pane label="返回日志">
            <pre class="log-pre">{{ runDetail.responseLog || '无' }}</pre>
          </el-tab-pane>
          <el-tab-pane label="解析结果">
            <pre class="log-pre">{{ formatParseResult(runDetail.parseResult) }}</pre>
          </el-tab-pane>
          <el-tab-pane v-if="detailAgentTraces.length" label="Agent 轨迹">
            <el-collapse>
              <el-collapse-item
                v-for="(trace, idx) in detailAgentTraces"
                :key="`d-${trace.role}-${idx}`"
                :name="`d-${trace.role}-${idx}`"
              >
                <template #title>
                  <span>{{ trace.name || trace.role }} · {{ trace.status }} · {{ trace.durationMs }}ms</span>
                </template>
                <pre class="log-pre">{{ formatTraceJson(trace.parseResult) }}</pre>
              </el-collapse-item>
            </el-collapse>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiModeDetail' })

import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getAiModes, updateAiMode, runAiMode, getAiModeRun, cancelAiModeRun, getAiModeRuns, getAiModeUsageStats } from '@/api/aiMode'
import { getAiModels } from '@/api/aiModel'
import { getAiSkills } from '@/api/aiSkills'
import { BaseCard, BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import type { AiModeRecord, AiModeRunRecord, AiModelRecord, AiModeUsageStats } from '@/types'
import {
  getAiModeTestTemplates,
  getDefaultAiModeTestTemplate,
} from './aiModeTestTemplates'

const route = useRoute()
const router = useRouter()
const modeId = computed(() => Number(route.query.modeId) || 0)

/** 智能体数据（从列表接口按 id 查找） */
const mode = ref<AiModeRecord | null>(null)
const isMultiAgent = computed(() => mode.value?.runMode === 'multi_agent')
/** 多 Agent 角色数（从 agentConfig 解析，损坏时按 4 提示） */
const agentRoleCount = computed(() => {
  try {
    const cfg = mode.value?.agentConfig ? JSON.parse(mode.value.agentConfig) : null
    return Array.isArray(cfg?.roles) && cfg.roles.length ? cfg.roles.length : 4
  } catch {
    return 4
  }
})

const runTipText = computed(() =>
  isMultiAgent.value
    ? `将并行调用 ${agentRoleCount.value} 个角色 Agent 并再汇总（约 1–3 分钟），可中途取消`
    : '多技能大请求 LLM 处理可能较慢（最长约 60 秒），可中途取消',
)

/** 大模型列表与下拉选项 */
const models = ref<AiModelRecord[]>([])
const modelOptions = computed(() =>
  models.value.map((m) => ({ label: `${m.modelName}（${m.model}）`, value: m.id }))
)

/** 技能列表与下拉选项 */
const skillsList = ref<any[]>([])
const skillOptions = computed(() =>
  skillsList.value.map((s) => ({ label: `${s.skillName}（${s.skillKey}）`, value: s.id }))
)

/** 已落库的技能 / 提示词（用于 dirty 对比；大模型与测试输入不参与） */
const savedSkillIds = ref<number[]>([])
const savedSystemPrompt = ref('')

/** 调试表单（Skills/提示词需保存后生效；modelId/input 仅本次调试） */
const debugForm = reactive({
  modelId: 0 as number,
  skillIds: [] as number[],
  systemPrompt: '',
  input: '',
})

/** 技能 ID 集合是否一致（忽略顺序） */
function sameSkillIds(a: number[], b: number[]) {
  if (a.length !== b.length) return false
  const sa = [...a].sort((x, y) => x - y)
  const sb = [...b].sort((x, y) => x - y)
  return sa.every((id, i) => id === sb[i])
}

/** Skills / 系统提示词相对库是否有未保存修改 */
const isDirty = computed(() => {
  if (!mode.value) return false
  const promptDirty = (debugForm.systemPrompt || '') !== (savedSystemPrompt.value || '')
  const skillsDirty = !sameSkillIds(debugForm.skillIds, savedSkillIds.value)
  return promptDirty || skillsDirty
})

/** 测试模板 */
const selectedTemplateLabel = ref<string | null>(null)
const templateOptions = computed(() => getAiModeTestTemplates(mode.value?.modeName))

function applyTemplateByLabel(label: string | null) {
  if (!label) return
  const found = templateOptions.value.find((t) => t.label === label)
  if (found) debugForm.input = found.content
}

function handleTemplateChange(label: string | null) {
  applyTemplateByLabel(label)
}

/** 按智能体预填默认测试模板（仅首次加载智能体时） */
function applyDefaultTemplate() {
  const def = getDefaultAiModeTestTemplate(mode.value?.modeName)
  if (!def) return
  selectedTemplateLabel.value = def.label
  debugForm.input = def.content
}

const saving = ref(false)

/** 调试结果 */
const running = ref(false)
const activeTab = ref('request')
const requestLog = ref('')
const responseLog = ref('')
const parseResult = ref<Record<string, any> | null>(null)
const parseStatus = ref('none')
const runStatus = ref('success')
const errorMessage = ref('')

/** 解析结果格式化文本 */
const parseResultText = computed(() => {
  if (!parseResult.value) return ''
  try {
    return JSON.stringify(parseResult.value, null, 2)
  } catch {
    return String(parseResult.value)
  }
})

/** 多 Agent 轨迹列表 */
const agentTraces = computed(() => {
  const traces = parseResult.value?.agentTraces
  return Array.isArray(traces) ? traces : []
})

const detailAgentTraces = computed(() => {
  if (!runDetail.value?.parseResult) return []
  try {
    const obj = typeof runDetail.value.parseResult === 'string'
      ? JSON.parse(runDetail.value.parseResult)
      : runDetail.value.parseResult
    return Array.isArray(obj?.agentTraces) ? obj.agentTraces : []
  } catch {
    return []
  }
})

function formatTraceJson(val: any) {
  if (!val) return '无'
  try {
    return JSON.stringify(val, null, 2)
  } catch {
    return String(val)
  }
}

/** 加载智能体：从列表中找到当前 modeId 的智能体，并预填配置 */
async function loadMode(options?: { applyDefaultInput?: boolean }) {
  const res = await getAiModes()
  const found = (res.data || []).find((m: AiModeRecord) => m.id === modeId.value)
  if (!found) {
    ElMessage.warning('智能体不存在或已删除')
    return
  }
  mode.value = found
  const skillIds = found.skills?.map((s) => s.id) || []
  debugForm.skillIds = [...skillIds]
  debugForm.systemPrompt = found.systemPrompt || ''
  savedSkillIds.value = [...skillIds]
  savedSystemPrompt.value = found.systemPrompt || ''
  if (options?.applyDefaultInput) {
    applyDefaultTemplate()
  }
}

/** 保存 Skills / 系统提示词到智能体（写库后才对调试与业务生效） */
async function handleSaveConfig() {
  if (!mode.value) {
    ElMessage.warning('智能体未加载')
    return
  }
  if (!isDirty.value) {
    ElMessage.info('没有需要保存的修改')
    return
  }
  saving.value = true
  try {
    await updateAiMode(mode.value.id, {
      modeName: mode.value.modeName,
      description: mode.value.description || '',
      systemPrompt: debugForm.systemPrompt,
      skillIds: debugForm.skillIds,
      enabled: mode.value.enabled,
      runMode: mode.value.runMode,
      agentConfig: mode.value.agentConfig,
      temperature: mode.value.temperature != null ? Number(mode.value.temperature) : null,
      maxTokens: mode.value.maxTokens != null ? Number(mode.value.maxTokens) : null,
    })
    ElMessage.success('配置已保存，后续调试与业务调用将使用新配置')
    await loadMode()
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

/** 加载大模型：默认选中默认模型（无默认则选第一个） */
async function loadModels() {
  const res = await getAiModels()
  models.value = res.data || []
  const defaultModel = models.value.find((m) => m.isDefault) || models.value[0]
  if (defaultModel) debugForm.modelId = defaultModel.id
}

/** 加载技能列表 */
async function loadSkills() {
  const res = await getAiSkills()
  skillsList.value = (res.data || []) as any[]
}

/** 发送调试：异步启动（立刻返回 runId），前端每 2 秒轮询结果，可中途取消 */
const currentRunId = ref(0)
const cancelling = ref(false)
let pollTimer: ReturnType<typeof setInterval> | null = null

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function handleRun() {
  if (!debugForm.modelId) {
    ElMessage.warning('请选择大模型')
    return
  }
  if (!debugForm.input.trim()) {
    ElMessage.warning('请输入测试内容')
    return
  }
  if (isDirty.value) {
    ElMessage.warning('有未保存的 Skills/系统提示词修改，请先点击「保存配置」后再调试')
    return
  }
  running.value = true
  runStatus.value = 'running'
  errorMessage.value = ''
  responseLog.value = ''
  requestLog.value = ''
  parseResult.value = null
  parseStatus.value = 'none'
  activeTab.value = 'response'
  try {
    // 不传 skillIds / systemPrompt，后端使用 ai_modes 已保存配置（与业务调用一致）
    const res = await runAiMode(modeId.value, {
      modelId: debugForm.modelId,
      input: debugForm.input,
    })
    currentRunId.value = res.data.runId
    startPolling(res.data.runId)
  } catch (e: any) {
    // 启动失败（智能体停用/模型缺失等），拦截器已提示
    running.value = false
    currentRunId.value = 0
    errorMessage.value = e?.message || ''
    runStatus.value = 'error'
    activeTab.value = 'response'
  }
}

/** 每 2 秒轮询运行记录，直到状态不再是 running */
function startPolling(runId: number) {
  stopPolling()
  pollTimer = setInterval(async () => {
    try {
      const res = await getAiModeRun(runId)
      const run = res.data
      if (run.status !== 'running') {
        stopPolling()
        await finishRun(run)
      }
    } catch {
      // 单次轮询失败静默，等下一轮
    }
  }, 2000)
}

/** 运行结束：把落库记录渲染到结果区 */
async function finishRun(run: AiModeRunRecord) {
  running.value = false
  currentRunId.value = 0
  requestLog.value = run.requestLog || ''
  responseLog.value = run.responseLog || ''
  let parsed: Record<string, any> | null = null
  try {
    parsed = run.parseResult ? JSON.parse(run.parseResult) : null
  } catch {
    parsed = null
  }
  parseResult.value = parsed
  parseStatus.value = run.parseStatus
  runStatus.value = run.status
  errorMessage.value = run.errorMessage || ''
  activeTab.value = run.status === 'success' && Array.isArray(parsed?.agentTraces) ? 'traces' : 'response'
  if (run.status === 'success') {
    ElMessage.success('调试完成')
  } else if (run.status === 'cancelled') {
    ElMessage.warning('调试已取消')
  } else {
    ElMessage.error(run.errorMessage || '调试失败')
  }
  await Promise.all([loadRuns(), loadUsageStats()])
}

/** 取消当前运行中的调试 */
async function handleCancel() {
  if (!currentRunId.value || cancelling.value) return
  cancelling.value = true
  try {
    await cancelAiModeRun(currentRunId.value)
    ElMessage.info('已请求取消，等待任务停止…')
    // 最终状态由轮询确认
  } catch (e: any) {
    ElMessage.error(e?.message || '取消失败')
  } finally {
    cancelling.value = false
  }
}

/** 历史运行记录 */
const runsList = ref<AiModeRunRecord[]>([])
const runsLoading = ref(false)
const runsTotal = ref(0)
const runsPage = ref(1)
const runsPageSize = ref(10)

const runColumns: ColumnConfig[] = [
  { prop: 'createdAt', label: '时间', minWidth: 150 },
  { prop: 'modelName', label: '模型', minWidth: 120 },
  { prop: 'status', label: '状态', width: 80, align: 'center' },
  { prop: 'parseStatus', label: '解析', width: 90, align: 'center' },
  { prop: 'durationMs', label: '耗时(ms)', width: 100, align: 'right' },
  { prop: 'promptTokens', label: '输入tok', width: 90, align: 'right' },
  { prop: 'completionTokens', label: '输出tok', width: 90, align: 'right' },
  { prop: 'costYuan', label: '成本', width: 100, align: 'right' },
  { prop: 'inputContent', label: '测试输入', minWidth: 200, ellipsis: true },
]

/** 状态标签（running|success|error|cancelled|interrupted） */
function statusText(status: string) {
  if (status === 'success') return '成功'
  if (status === 'running') return '运行中'
  if (status === 'cancelled') return '已取消'
  if (status === 'interrupted') return '已中断'
  return '失败'
}

function statusTagType(status: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'success') return 'success'
  if (status === 'running') return 'warning'
  if (status === 'cancelled' || status === 'interrupted') return 'info'
  return 'danger'
}

async function loadRuns() {
  runsLoading.value = true
  try {
    const res = await getAiModeRuns(modeId.value, { page: runsPage.value, pageSize: runsPageSize.value })
    runsList.value = res.data?.list || []
    runsTotal.value = res.data?.total || 0
  } catch (e: any) {
    ElMessage.error(e?.message || '加载调试记录失败')
  } finally {
    runsLoading.value = false
  }
}

function handlePageChange(p: number) {
  runsPage.value = p
  loadRuns()
}

function handleSizeChange(size: number) {
  runsPageSize.value = size
  runsPage.value = 1
  loadRuns()
}

/** 用量统计（近 30 天，按模型分组） */
const usageStats = ref<AiModeUsageStats | null>(null)
const usageLoading = ref(false)

const usageColumns: ColumnConfig[] = [
  { prop: 'modelName', label: '模型', minWidth: 140 },
  { prop: 'runs', label: '运行次数', width: 90, align: 'right' },
  { prop: 'successRuns', label: '成功', width: 70, align: 'right' },
  { prop: 'promptTokens', label: '输入 tokens', width: 110, align: 'right' },
  { prop: 'completionTokens', label: '输出 tokens', width: 110, align: 'right' },
  { prop: 'totalTokens', label: '总 tokens', width: 110, align: 'right' },
  { prop: 'costYuan', label: '成本', width: 110, align: 'right' },
  { prop: 'avgDurationMs', label: '平均耗时', width: 100, align: 'right' },
]

async function loadUsageStats() {
  usageLoading.value = true
  try {
    const res = await getAiModeUsageStats(modeId.value, { days: 30 })
    usageStats.value = res.data || null
  } catch {
    usageStats.value = null
  } finally {
    usageLoading.value = false
  }
}

/** 查看运行记录详情 */
const runDetailVisible = ref(false)
const runDetail = ref<AiModeRunRecord | null>(null)

function openRunDetail(row: AiModeRunRecord) {
  runDetail.value = row
  runDetailVisible.value = true
}

/** 解析状态文案 */
function parseStatusText(status: string) {
  if (status === 'success') return '成功'
  if (status === 'failed') return '失败'
  return '无'
}

/** 格式化解析结果（字符串 → 美化 JSON） */
function formatParseResult(parseResultStr: string | null) {
  if (!parseResultStr) return '无'
  try {
    return JSON.stringify(JSON.parse(parseResultStr), null, 2)
  } catch {
    return parseResultStr
  }
}

/** 时间格式化 */
function formatTime(time: string) {
  if (!time) return '—'
  const d = new Date(time)
  if (isNaN(d.getTime())) return time
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

onMounted(async () => {
  if (!modeId.value) {
    ElMessage.warning('缺少智能体 ID，请从列表页进入')
    return
  }
  await Promise.all([loadMode({ applyDefaultInput: true }), loadModels(), loadSkills()])
  await Promise.all([loadRuns(), loadUsageStats()])
})

onUnmounted(() => {
  stopPolling()
})
</script>

<style scoped>
.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}
.mode-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.mode-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.form-tip {
  margin-left: 10px;
  font-size: 12px;
  color: var(--text-secondary);
}
.form-tip--warn {
  color: var(--el-color-warning);
}
.log-block {
  background: #f7f8fa;
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 8px;
  max-height: 420px;
  overflow: auto;
}
.log-pre {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: 'Consolas', 'Monaco', monospace;
}
.parse-header {
  margin-bottom: 8px;
}
.run-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  font-size: 13px;
}
.run-meta-item {
  color: var(--text-secondary);
}
</style>
