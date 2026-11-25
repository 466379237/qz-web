<!--
 * AI 执行监控页（只读）
 * 监听范围：工作流执行（ai_workflow_runs）、智能体执行（ai_mode_runs）、技能使用（间接推导）
 * 数据源：
 *   - GET /ai-monitor/overview        总览统计
 *   - GET /ai-monitor/workflow-runs   工作流执行列表
 *   - GET /ai-monitor/mode-runs       智能体执行列表
 *   - GET /ai-monitor/skill-usage     技能使用统计
 * 页面停留时每 30 秒自动轮询刷新（可在页面上关闭）；keep-alive 失活时暂停轮询
-->
<template>
  <div class="monitor-page">
    <!-- 顶部：全局筛选 + 总览统计卡片 -->
    <BaseCard>
      <div class="monitor-page__toolbar">
        <SearchBar
          :model="rangeFilters"
          :fields="rangeFields"
          @search="handleRangeSearch"
          @reset="handleRangeReset"
        />
        <div class="monitor-page__refresh">
          <el-switch v-model="autoRefreshRef" size="small" @change="handleAutoRefreshChange" />
          <span class="monitor-page__refresh-label">30s 自动刷新</span>
          <el-button size="small" :loading="overviewLoadingRef" @click="refreshAll(false)">
            <el-icon><Refresh /></el-icon>刷新
          </el-button>
        </div>
      </div>

      <div class="monitor-page__stats">
        <div class="monitor-page__stat">
          <span class="monitor-page__stat-label">总执行次数</span>
          <span class="monitor-page__stat-value">{{ formatNumber(overviewRef?.total.runs) }}</span>
          <span class="monitor-page__stat-sub">
            工作流 {{ formatNumber(overviewRef?.workflow.runs) }} / 智能体 {{ formatNumber(overviewRef?.mode.runs) }}
          </span>
        </div>
        <div class="monitor-page__stat">
          <span class="monitor-page__stat-label">成功率</span>
          <span class="monitor-page__stat-value">{{ formatPercent(overviewRef?.total.successRate) }}</span>
          <span class="monitor-page__stat-sub">
            成功 {{ formatNumber(overviewRef?.total.successRuns) }} 次
          </span>
        </div>
        <div class="monitor-page__stat">
          <span class="monitor-page__stat-label">Token 消耗</span>
          <span class="monitor-page__stat-value">{{ formatNumber(overviewRef?.total.totalTokens) }}</span>
          <span class="monitor-page__stat-sub">
            输入 {{ formatNumber(tokenPromptSum) }} / 输出 {{ formatNumber(tokenCompletionSum) }}
          </span>
        </div>
        <div class="monitor-page__stat">
          <span class="monitor-page__stat-label">成本（元）</span>
          <span class="monitor-page__stat-value">{{ formatCost(overviewRef?.total.costYuan) }}</span>
          <span class="monitor-page__stat-sub">
            工作流 {{ formatCost(overviewRef?.workflow.costYuan) }} / 智能体 {{ formatCost(overviewRef?.mode.costYuan) }}
          </span>
        </div>
        <div class="monitor-page__stat">
          <span class="monitor-page__stat-label">平均耗时</span>
          <span class="monitor-page__stat-value">{{ formatDurationMs(overviewRef?.total.avgDurationMs) }}</span>
          <span class="monitor-page__stat-sub">
            工作流 {{ formatDurationMs(overviewRef?.workflow.avgDurationMs) }} / 智能体 {{ formatDurationMs(overviewRef?.mode.avgDurationMs) }}
          </span>
        </div>
      </div>
    </BaseCard>

    <!-- 系统告警：行情工作流配额超限等关键异常（由后端 systemAlert 落库） -->
    <BaseCard title="系统告警">
      <template #header>
        <span class="monitor-page__muted">最近 20 条</span>
      </template>
      <BaseTable
        :columns="alertColumns"
        :data="alertsRef"
        :loading="alertsLoadingRef"
        :show-pagination="false"
        :empty-text="alertsLoadErrorRef ? '加载失败，请稍后重试' : '暂无告警'"
      >
        <template #col-level="{ row }">
          <el-tag size="small" :type="alertLevelTagType(row.level)">{{ row.level }}</el-tag>
        </template>
        <template #col-occurredAt="{ row }">
          {{ formatDateTime(row.occurredAt) }}
        </template>
        <template #col-workflowKey="{ row }">
          <span class="monitor-page__mono">{{ row.workflowKey || '—' }}</span>
        </template>
        <template #col-message="{ row }">
          <span>{{ row.message }}</span>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 三个来源分 Tab 展示 -->
    <BaseCard class="monitor-page__tabs-card">
      <el-tabs v-model="activeTabRef" @tab-change="handleTabChange">
        <!-- Tab 1：工作流执行 -->
        <el-tab-pane label="工作流执行" name="workflow">
          <SearchBar :model="wfFiltersRef" :fields="wfSearchFields" @search="() => handleSearch('workflow')" @reset="() => handleReset('workflow')" />
          <BaseTable
            :columns="wfColumns"
            :data="wfListRef"
            :loading="wfLoadingRef"
            :total="wfTotalRef"
            :page="wfPageRef"
            :page-size="wfPageSizeRef"
            :empty-text="wfLoadErrorRef ? '加载失败，请稍后重试' : '暂无执行记录'"
            @page-change="(p: number) => handlePageChange('workflow', p)"
            @size-change="(s: number) => handleSizeChange('workflow', s)"
          >
            <template #col-status="{ row }">
              <el-tag size="small" :type="wfStatusTagType(row.status)">{{ wfStatusLabel(row.status) }}</el-tag>
            </template>
            <template #col-workflowName="{ row }">
              <span>{{ row.workflowName || `ID ${row.workflowId}` }}</span>
              <span class="monitor-page__muted">（{{ row.workflowKey || '—' }}）</span>
            </template>
            <template #col-triggerType="{ row }">
              {{ triggerTypeLabel(row.triggerType) }}
            </template>
            <template #col-costYuan="{ row }">
              {{ formatCost(row.costYuan) }}
            </template>
            <template #col-durationMs="{ row }">
              {{ formatDurationMs(row.durationMs) }}
            </template>
            <template #col-startedAt="{ row }">
              {{ formatDateTime(row.startedAt) }}
            </template>
            <template #col-result="{ row }">
              <span v-if="row.status === 'SUCCESS'" class="monitor-page__muted">—</span>
              <span v-else class="monitor-page__error">{{ row.errorCodeName || row.errorMessage || '—' }}</span>
            </template>
          </BaseTable>
        </el-tab-pane>

        <!-- Tab 2：智能体执行 -->
        <el-tab-pane label="智能体执行" name="mode">
          <SearchBar :model="modeFiltersRef" :fields="modeSearchFields" @search="() => handleSearch('mode')" @reset="() => handleReset('mode')" />
          <BaseTable
            :columns="modeColumns"
            :data="modeListRef"
            :loading="modeLoadingRef"
            :total="modeTotalRef"
            :page="modePageRef"
            :page-size="modePageSizeRef"
            :empty-text="modeLoadErrorRef ? '加载失败，请稍后重试' : '暂无执行记录'"
            @page-change="(p: number) => handlePageChange('mode', p)"
            @size-change="(s: number) => handleSizeChange('mode', s)"
          >
            <template #col-status="{ row }">
              <el-tag size="small" :type="modeStatusTagType(row.status)">{{ modeStatusLabel(row.status) }}</el-tag>
            </template>
            <template #col-modeName="{ row }">
              {{ row.modeName || `ID ${row.modeId}` }}
            </template>
            <template #col-parseStatus="{ row }">
              <el-tag v-if="row.parseStatus === 'success'" size="small" type="success">解析成功</el-tag>
              <el-tag v-else-if="row.parseStatus === 'failed'" size="small" type="danger">解析失败</el-tag>
              <el-tag v-else size="small" type="info">未解析</el-tag>
            </template>
            <template #col-costYuan="{ row }">
              {{ formatCost(row.costYuan) }}
            </template>
            <template #col-durationMs="{ row }">
              {{ formatDurationMs(row.durationMs) }}
            </template>
            <template #col-createdAt="{ row }">
              {{ formatDateTime(row.createdAt) }}
            </template>
            <template #col-result="{ row }">
              <span v-if="row.status === 'success'" class="monitor-page__muted">—</span>
              <span v-else class="monitor-page__error">{{ row.errorMessage || '—' }}</span>
            </template>
          </BaseTable>
        </el-tab-pane>

        <!-- Tab 3：技能使用（间接推导口径：绑定智能体运行次数合计） -->
        <el-tab-pane label="技能使用" name="skill">
          <SearchBar :model="skillFiltersRef" :fields="skillSearchFields" @search="() => handleSearch('skill')" @reset="() => handleReset('skill')" />
          <BaseTable
            :columns="skillColumns"
            :data="skillListRef"
            :loading="skillLoadingRef"
            :show-pagination="false"
            :empty-text="skillLoadErrorRef ? '加载失败，请稍后重试' : '暂无技能'"
          >
            <template #col-enabled="{ row }">
              <el-tag size="small" :type="row.enabled ? 'success' : 'info'">{{ row.enabled ? '启用' : '停用' }}</el-tag>
            </template>
            <template #col-skillKey="{ row }">
              <span class="monitor-page__mono">{{ row.skillKey }}</span>
            </template>
            <template #col-tokens="{ row }">
              {{ formatNumber(row.promptTokens + row.completionTokens) }}
            </template>
            <template #col-costYuan="{ row }">
              {{ formatCost(row.costYuan) }}
            </template>
            <template #col-avgDurationMs="{ row }">
              {{ formatDurationMs(row.avgDurationMs) }}
            </template>
          </BaseTable>
        </el-tab-pane>
      </el-tabs>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiExecutionMonitor' })

import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { BaseCard, BaseTable, SearchBar } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import {
  getAiMonitorAlerts,
  getAiMonitorModeRuns,
  getAiMonitorOverview,
  getAiMonitorSkillUsage,
  getAiMonitorWorkflowRuns,
} from '@/api/aiMonitor'
import type {
  AiMonitorModeRunItem,
  AiMonitorOverview,
  AiMonitorSkillUsageItem,
  AiMonitorWorkflowRunItem,
  SystemAlertItem,
} from '@/types'
import { formatDateTime, formatNumber, formatPercent } from '@/utils/format'

/** 轮询间隔：30 秒（用户确认的实时性口径） */
const AUTO_REFRESH_INTERVAL_MS = 30_000

type TabKey = 'workflow' | 'mode' | 'skill'

// ---------- 全局筛选 + 总览 ----------

const rangeFilters = ref({ dateRange: null as string[] | null })
const rangeFields: FieldConfig[] = [
  { prop: 'dateRange', label: '时间范围', type: 'dateRange', width: '240px' },
]

const overviewRef = ref<AiMonitorOverview | null>(null)
const overviewLoadingRef = ref(false)

/** token 合计拆分（模板里避免多条表达式，抽成 computed） */
const tokenPromptSum = computed(() =>
  (overviewRef.value?.workflow.promptTokens ?? 0) + (overviewRef.value?.mode.promptTokens ?? 0),
)
const tokenCompletionSum = computed(() =>
  (overviewRef.value?.workflow.completionTokens ?? 0) + (overviewRef.value?.mode.completionTokens ?? 0),
)

function rangeParams() {
  return {
    startTime: rangeFilters.value.dateRange?.[0] || undefined,
    endTime: rangeFilters.value.dateRange?.[1] || undefined,
  }
}

async function loadOverview(silent = false) {
  if (!silent) overviewLoadingRef.value = true
  try {
    const res = await getAiMonitorOverview(rangeParams())
    if (res.code !== 0 || !res.data) {
      if (!silent) ElMessage.error(res.message || '加载总览统计失败')
      return
    }
    overviewRef.value = res.data
  } catch {
    // HTTP/网络错误由 request.ts 拦截器统一提示，这里静默避免重复弹窗
  } finally {
    overviewLoadingRef.value = false
  }
}

function handleRangeSearch() {
  loadOverview()
  loadActiveTab(false)
}

// ---------- 系统告警 ----------

const alertsRef = ref<SystemAlertItem[]>([])
const alertsLoadingRef = ref(false)
const alertsLoadErrorRef = ref(false)

const alertColumns: ColumnConfig[] = [
  { prop: 'occurredAt', label: '发生时间', width: 155 },
  { prop: 'level', label: '级别', width: 90, align: 'center' },
  { prop: 'workflowKey', label: '工作流', width: 180, ellipsis: true },
  { prop: 'errorCode', label: '错误码', width: 200, ellipsis: true },
  { prop: 'message', label: '提示', minWidth: 260 },
]

function alertLevelTagType(level: string): 'danger' | 'warning' | 'info' {
  if (level === 'CRITICAL') return 'danger'
  if (level === 'WARNING') return 'warning'
  return 'info'
}

async function loadAlerts(silent = false) {
  if (!silent) alertsLoadingRef.value = true
  try {
    const res = await getAiMonitorAlerts({ limit: 20 })
    if (res.code !== 0 || !res.data) {
      alertsRef.value = []
      alertsLoadErrorRef.value = true
      if (!silent) ElMessage.error(res.message || '加载系统告警失败')
      return
    }
    alertsLoadErrorRef.value = false
    alertsRef.value = res.data
  } catch {
    alertsRef.value = []
    alertsLoadErrorRef.value = true
  } finally {
    alertsLoadingRef.value = false
  }
}

function handleRangeReset() {
  rangeFilters.value = { dateRange: null }
  loadOverview()
  loadActiveTab(false)
}

// ---------- 三个 Tab 的状态 ----------

const activeTabRef = ref<TabKey>('workflow')

const wfFiltersRef = ref({ status: '', keyword: '' })
const wfListRef = ref<AiMonitorWorkflowRunItem[]>([])
const wfLoadingRef = ref(false)
const wfLoadErrorRef = ref(false)
const wfTotalRef = ref(0)
const wfPageRef = ref(1)
const wfPageSizeRef = ref(20)

const modeFiltersRef = ref({ status: '', keyword: '' })
const modeListRef = ref<AiMonitorModeRunItem[]>([])
const modeLoadingRef = ref(false)
const modeLoadErrorRef = ref(false)
const modeTotalRef = ref(0)
const modePageRef = ref(1)
const modePageSizeRef = ref(20)

const skillFiltersRef = ref({ keyword: '' })
const skillListRef = ref<AiMonitorSkillUsageItem[]>([])
const skillLoadingRef = ref(false)
const skillLoadErrorRef = ref(false)

/** 工作流 run 状态文案（与 WorkflowRunsDrawer 保持一致） */
const WF_STATUS_LABELS: Record<string, string> = {
  PENDING: '待执行',
  RUNNING: '执行中',
  SUCCESS: '成功',
  FAILED: '失败',
  CANCELLED: '已取消',
  INTERRUPTED: '已中断',
  PARTIAL: '部分成功',
  WAITING_APPROVAL: '待审批',
}

function wfStatusLabel(status: string): string {
  return WF_STATUS_LABELS[status] ?? status
}

function wfStatusTagType(status: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'FAILED') return 'danger'
  if (['CANCELLED', 'INTERRUPTED', 'PARTIAL', 'WAITING_APPROVAL'].includes(status)) return 'warning'
  return 'info'
}

/** 智能体 run 状态文案（后端小写枚举） */
const MODE_STATUS_OPTIONS = [
  { label: '成功', value: 'success' },
  { label: '执行中', value: 'running' },
  { label: '失败', value: 'error' },
  { label: '已取消', value: 'cancelled' },
  { label: '已中断', value: 'interrupted' },
]

function modeStatusLabel(status: string): string {
  return MODE_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status
}

function modeStatusTagType(status: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'success') return 'success'
  if (status === 'error') return 'danger'
  if (['cancelled', 'interrupted'].includes(status)) return 'warning'
  return 'info'
}

function triggerTypeLabel(type: string): string {
  const map: Record<string, string> = { MANUAL: '手动', API: 'API', SCHEDULED: '定时' }
  return map[type] ?? type
}

// ---------- 各 Tab 查询与列定义 ----------

const wfSearchFields: FieldConfig[] = [
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    placeholder: '全部',
    width: '140px',
    clearable: true,
    options: Object.entries(WF_STATUS_LABELS).map(([value, label]) => ({ label, value })),
  },
  { prop: 'keyword', label: '关键字', type: 'input', placeholder: 'runNo / 业务键 / 工作流名', width: '220px' },
]

const wfColumns: ColumnConfig[] = [
  { prop: 'workflowName', label: '工作流', minWidth: 200, ellipsis: true },
  { prop: 'runNo', label: 'runNo', width: 180, ellipsis: true },
  { prop: 'status', label: '状态', width: 90 },
  { prop: 'triggerType', label: '触发', width: 80, align: 'center' },
  { prop: 'totalSteps', label: '步数', width: 70, align: 'center' },
  { prop: 'llmCalls', label: 'LLM', width: 70, align: 'center' },
  { prop: 'promptTokens', label: '输入tok', width: 90, align: 'right' },
  { prop: 'completionTokens', label: '输出tok', width: 90, align: 'right' },
  { prop: 'costYuan', label: '成本(元)', width: 100, align: 'right' },
  { prop: 'durationMs', label: '耗时', width: 90, align: 'right' },
  { prop: 'startedAt', label: '开始时间', width: 155 },
  { prop: 'result', label: '结果/错误', minWidth: 160, ellipsis: true },
]

async function loadWorkflowRuns(silent = false) {
  if (!silent) wfLoadingRef.value = true
  try {
    const res = await getAiMonitorWorkflowRuns({
      page: wfPageRef.value,
      pageSize: wfPageSizeRef.value,
      status: wfFiltersRef.value.status || undefined,
      keyword: wfFiltersRef.value.keyword.trim() || undefined,
      ...rangeParams(),
    })
    if (res.code !== 0 || !res.data) {
      wfListRef.value = []
      wfTotalRef.value = 0
      wfLoadErrorRef.value = true
      if (!silent) ElMessage.error(res.message || '加载工作流执行记录失败')
      return
    }
    wfLoadErrorRef.value = false
    wfListRef.value = res.data.list || []
    wfTotalRef.value = res.data.total || 0
  } catch {
    wfListRef.value = []
    wfTotalRef.value = 0
    wfLoadErrorRef.value = true
  } finally {
    wfLoadingRef.value = false
  }
}

const modeSearchFields: FieldConfig[] = [
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    placeholder: '全部',
    width: '140px',
    clearable: true,
    options: MODE_STATUS_OPTIONS,
  },
  { prop: 'keyword', label: '关键字', type: 'input', placeholder: '智能体名 / 输入内容', width: '220px' },
]

const modeColumns: ColumnConfig[] = [
  { prop: 'modeName', label: '智能体', width: 140, ellipsis: true },
  { prop: 'modelName', label: '模型', width: 120, ellipsis: true },
  { prop: 'inputDigest', label: '输入摘要', minWidth: 180, ellipsis: true },
  { prop: 'status', label: '状态', width: 90 },
  { prop: 'parseStatus', label: '解析', width: 95 },
  { prop: 'promptTokens', label: '输入tok', width: 90, align: 'right' },
  { prop: 'completionTokens', label: '输出tok', width: 90, align: 'right' },
  { prop: 'costYuan', label: '成本(元)', width: 100, align: 'right' },
  { prop: 'durationMs', label: '耗时', width: 90, align: 'right' },
  { prop: 'createdAt', label: '时间', width: 155 },
  { prop: 'result', label: '结果/错误', minWidth: 160, ellipsis: true },
]

async function loadModeRuns(silent = false) {
  if (!silent) modeLoadingRef.value = true
  try {
    const res = await getAiMonitorModeRuns({
      page: modePageRef.value,
      pageSize: modePageSizeRef.value,
      status: modeFiltersRef.value.status || undefined,
      keyword: modeFiltersRef.value.keyword.trim() || undefined,
      ...rangeParams(),
    })
    if (res.code !== 0 || !res.data) {
      modeListRef.value = []
      modeTotalRef.value = 0
      modeLoadErrorRef.value = true
      if (!silent) ElMessage.error(res.message || '加载智能体执行记录失败')
      return
    }
    modeLoadErrorRef.value = false
    modeListRef.value = res.data.list || []
    modeTotalRef.value = res.data.total || 0
  } catch {
    modeListRef.value = []
    modeTotalRef.value = 0
    modeLoadErrorRef.value = true
  } finally {
    modeLoadingRef.value = false
  }
}

const skillSearchFields: FieldConfig[] = [
  { prop: 'keyword', label: '关键字', type: 'input', placeholder: '技能 key / 名称', width: '220px' },
]

const skillColumns: ColumnConfig[] = [
  { prop: 'skillName', label: '技能', minWidth: 140, ellipsis: true },
  { prop: 'skillKey', label: '技能 Key', minWidth: 140, ellipsis: true },
  { prop: 'enabled', label: '状态', width: 80, align: 'center' },
  { prop: 'modeCount', label: '绑定智能体', width: 100, align: 'center' },
  { prop: 'runCount', label: '使用次数', width: 100, align: 'center' },
  { prop: 'successRuns', label: '成功次数', width: 100, align: 'center' },
  { prop: 'tokens', label: 'Token 合计', width: 110, align: 'right' },
  { prop: 'costYuan', label: '成本(元)', width: 100, align: 'right' },
  { prop: 'avgDurationMs', label: '平均耗时', width: 100, align: 'right' },
]

async function loadSkillUsage(silent = false) {
  if (!silent) skillLoadingRef.value = true
  try {
    const res = await getAiMonitorSkillUsage({
      keyword: skillFiltersRef.value.keyword.trim() || undefined,
      ...rangeParams(),
    })
    if (res.code !== 0 || !Array.isArray(res.data)) {
      skillListRef.value = []
      skillLoadErrorRef.value = true
      if (!silent) ElMessage.error(res.message || '加载技能使用统计失败')
      return
    }
    skillLoadErrorRef.value = false
    skillListRef.value = res.data
  } catch {
    skillListRef.value = []
    skillLoadErrorRef.value = true
  } finally {
    skillLoadingRef.value = false
  }
}

/** 加载当前激活 Tab 的数据（轮询与手动刷新共用） */
function loadActiveTab(silent: boolean) {
  if (activeTabRef.value === 'workflow') loadWorkflowRuns(silent)
  else if (activeTabRef.value === 'mode') loadModeRuns(silent)
  else loadSkillUsage(silent)
}

/** 刷新全部：总览 + 系统告警 + 当前 Tab */
function refreshAll(silent: boolean) {
  loadOverview(silent)
  loadAlerts(silent)
  loadActiveTab(silent)
}

// ---------- 交互：筛选 / 分页 / Tab 切换 ----------

function handleSearch(tab: TabKey) {
  if (tab === 'workflow') {
    wfPageRef.value = 1
    loadWorkflowRuns()
  } else if (tab === 'mode') {
    modePageRef.value = 1
    loadModeRuns()
  } else {
    loadSkillUsage()
  }
}

function handleReset(tab: TabKey) {
  if (tab === 'workflow') {
    wfFiltersRef.value = { status: '', keyword: '' }
    wfPageRef.value = 1
    loadWorkflowRuns()
  } else if (tab === 'mode') {
    modeFiltersRef.value = { status: '', keyword: '' }
    modePageRef.value = 1
    loadModeRuns()
  } else {
    skillFiltersRef.value = { keyword: '' }
    loadSkillUsage()
  }
}

function handlePageChange(tab: TabKey, p: number) {
  if (tab === 'workflow') {
    wfPageRef.value = p
    loadWorkflowRuns()
  } else {
    modePageRef.value = p
    loadModeRuns()
  }
}

function handleSizeChange(tab: TabKey, s: number) {
  if (tab === 'workflow') {
    wfPageSizeRef.value = s
    wfPageRef.value = 1
    loadWorkflowRuns()
  } else {
    modePageSizeRef.value = s
    modePageRef.value = 1
    loadModeRuns()
  }
}

/** Tab 懒加载：首次切入某 Tab 才发请求，之后切回沿用已加载数据 */
const loadedTabs = new Set<TabKey>(['workflow'])

function handleTabChange(tab: string | number) {
  const key = tab as TabKey
  if (loadedTabs.has(key)) return
  loadedTabs.add(key)
  loadActiveTab(false)
}

// ---------- 30s 自动轮询（keep-alive 失活时暂停） ----------

const autoRefreshRef = ref(true)
let refreshTimer: number | null = null

function startAutoRefresh() {
  stopAutoRefresh()
  if (!autoRefreshRef.value) return
  refreshTimer = window.setInterval(() => {
    // 轮询走静默模式：不转圈、失败不弹窗，避免干扰浏览
    refreshAll(true)
  }, AUTO_REFRESH_INTERVAL_MS)
}

function stopAutoRefresh() {
  if (refreshTimer != null) {
    window.clearInterval(refreshTimer)
    refreshTimer = null
  }
}

function handleAutoRefreshChange(enabled: boolean | string | number) {
  if (enabled) {
    startAutoRefresh()
    refreshAll(false)
  } else {
    stopAutoRefresh()
  }
}

// ---------- 展示格式化 ----------

/** 成本：decimal 字段后端序列化为字符串，统一转数字保留 4 位；null（未配单价）显示 — */
function formatCost(value: number | string | null | undefined): string {
  if (value == null || value === '') return '—'
  return Number(value).toFixed(4)
}

/** 耗时：超过 1s 用秒展示，否则毫秒；null 显示 — */
function formatDurationMs(value: number | null | undefined): string {
  if (value == null) return '—'
  if (value >= 1000) return `${(value / 1000).toFixed(1)}s`
  return `${value}ms`
}

// ---------- 生命周期 ----------

onMounted(() => {
  loadOverview()
  loadAlerts()
  loadWorkflowRuns()
  startAutoRefresh()
})

// keep-alive：组件被缓存后重新激活时恢复轮询，防止后台空转刷接口
onActivated(() => startAutoRefresh())
onDeactivated(() => stopAutoRefresh())
onUnmounted(() => stopAutoRefresh())
</script>

<style scoped>
.monitor-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.monitor-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.monitor-page__refresh {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 12px;
  white-space: nowrap;
}

.monitor-page__refresh-label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.monitor-page__stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-top: 8px;
}

.monitor-page__stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 16px;
  border: 1px solid var(--border, #dcdfe6);
  border-radius: 6px;
  background: var(--bg, #f5f7fa);
}

.monitor-page__stat-label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.monitor-page__stat-value {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
}

.monitor-page__stat-sub {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.monitor-page__muted {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.monitor-page__error {
  font-size: 12px;
  color: var(--el-color-danger, #f56c6c);
}

.monitor-page__mono {
  font-family: monospace;
  font-size: 12px;
}
</style>
