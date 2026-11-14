<!--
 * 工作流列表明细卡片（只读）
 * 数据源：GET /ai-workflows/workflows（瘦投影）+ GET /ai-workflows/configs（链路开关判定）
-->
<template>
  <div class="workflow-list">
    <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset">
      <template #extra>
        <el-tooltip :disabled="canCreate" content="仅超级管理员可新建工作流（服务端 403 兜底）" placement="bottom">
          <span class="workflow-list__guard">
            <el-button size="small" type="primary" :disabled="!canCreate" @click="$emit('create')">新建工作流</el-button>
          </span>
        </el-tooltip>
      </template>
    </SearchBar>

    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="currentPageData"
        :loading="loading"
        show-actions
        :action-width="285"
        :total="total"
        :page="page"
        :page-size="pageSize"
        empty-text="暂无工作流"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-currentVersionNo="{ row }">
          <el-tag v-if="row.currentVersionNo != null" size="small" type="primary">v{{ row.currentVersionNo }}</el-tag>
          <span v-else>—</span>
          <el-tag v-if="row.draftVersionNo != null" size="small" type="warning" class="workflow-list__draft">
            待发布 v{{ row.draftVersionNo }}
          </el-tag>
        </template>

        <template #col-bizScene="{ row }">
          {{ bizSceneLabel(row.bizScene) }}
        </template>

        <template #col-status="{ row }">
          <el-tag size="small" :type="row.status === 'PUBLISHED' ? 'success' : 'info'">{{ statusLabel(row.status) }}</el-tag>
        </template>

        <template #col-enabled="{ row }">
          <el-tooltip :content="linkSwitchTip(row)" placement="top">
            <el-tag size="small" :type="linkSwitchTagType(row)">{{ linkSwitchLabel(row) }}</el-tag>
          </el-tooltip>
        </template>

        <template #col-updatedAt="{ row }">
          {{ formatDateTime(row.updatedAt) }}
        </template>

        <template #action="{ row }">
          <el-button size="small" type="success" text @click="$emit('open-editor', row)">编辑</el-button>
          <el-button size="small" type="primary" text @click="$emit('open-detail', row)">结构</el-button>
          <el-button size="small" type="info" text @click="$emit('open-runs', row)">执行记录</el-button>
          <el-button size="small" type="warning" text @click="$emit('open-audit', row)">审计</el-button>
        </template>
      </BaseTable>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowListCard' })

import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getAiWorkflowConfigs, getAiWorkflows } from '@/api/aiWorkflowRegistry'
import { SearchBar, BaseCard, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiWorkflowConfigItem, AiWorkflowListItem } from '@/types'
import { formatDateTime } from '@/utils/format'

/** 状态 -> 中文；未知值原样输出，避免后端新增状态时页面空白 */
const WORKFLOW_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  PUBLISHED: '已发布',
  ARCHIVED: '已归档',
}

/** 业务场景 -> 中文；未知值原样输出 */
const BIZ_SCENE_LABELS: Record<string, string> = {
  STOCK_EVAL: '股票测评',
  INVESTMENT_EVENT: '投资事件解读',
  SCHEDULED_AI_WATCH: '定时AI盯盘',
  HOTSPOT_WEEKLY_REVIEW: '热点周度复盘',
  HOTSPOT_QUERY: '热点风向查询',
  WATCHLIST_PURCHASE: '关注股购入检查',
  CHANNEL_HOLDING: '渠道商持仓检查',
  REVIEW_OVERVIEW: '复盘总览',
  REVIEW_STOCK: '复盘逐股',
  CHAT: '聊天',
  SYSTEM: '系统',
}

/** workflowKey -> 单链路开关 config key；命名与 workflowKey 不完全一致，必须显式映射 */
const CHAIN_SWITCH_KEYS: Record<string, string> = {
  stock_eval_v1: 'ai_workflow_stock_eval_v1_enabled',
  investment_event_v1: 'ai_workflow_investment_event_enabled',
  scheduled_ai_watch_v1: 'ai_workflow_scheduled_ai_watch_enabled',
  hotspot_weekly_review_v1: 'ai_workflow_weekly_review_enabled',
  hotspot_query_v1: 'ai_workflow_hotspot_query_enabled',
  watchlist_purchase_v1: 'ai_workflow_watchlist_purchase_enabled',
  channel_holding_v1: 'ai_workflow_channel_holding_enabled',
  review_overview_v1: 'ai_workflow_review_overview_enabled',
  review_stock_v1: 'ai_workflow_review_stock_enabled',
}

const MASTER_SWITCH_KEY = 'ai_workflow_enabled'
const ROLLOUT_KEY = 'ai_workflow_rollout_user_ids'

function statusLabel(status: string) {
  return WORKFLOW_STATUS_LABELS[status] ?? status
}

function bizSceneLabel(scene: string) {
  return BIZ_SCENE_LABELS[scene] ?? scene
}

function parseBool(value: string | undefined) {
  const text = String(value ?? '').trim().toLowerCase()
  return text === 'true' || text === '1'
}

defineProps<{
  /** 写操作权限位：false 时新建按钮禁用；服务端 403 才是安全边界 */
  canCreate: boolean
}>()

defineEmits<{
  (e: 'open-detail', row: AiWorkflowListItem): void
  (e: 'open-runs', row: AiWorkflowListItem): void
  (e: 'open-audit', row: AiWorkflowListItem): void
  (e: 'open-editor', row: AiWorkflowListItem): void
  (e: 'create'): void
}>()

const list = ref<AiWorkflowListItem[]>([])
const configs = ref<AiWorkflowConfigItem[]>([])
const configError = ref(false)
const loading = ref(false)

/** 灰度配置按 key 建索引，供链路开关按层判定 */
const configMap = computed(() => new Map(configs.value.map((item) => [item.key, item.value])))

const searchFields: FieldConfig[] = [
  { prop: 'keyword', label: '关键词', type: 'input', placeholder: '名称 / 标识 / 场景', width: '220px' },
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    placeholder: '全部',
    width: '140px',
    clearable: true,
    options: [
      { label: '草稿', value: 'DRAFT' },
      { label: '已发布', value: 'PUBLISHED' },
      { label: '已归档', value: 'ARCHIVED' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'workflowName', label: '工作流名称', minWidth: 160 },
  { prop: 'workflowKey', label: '标识', minWidth: 140 },
  { prop: 'bizScene', label: '业务场景', minWidth: 120 },
  { prop: 'currentVersionNo', label: '当前版本', width: 100, align: 'center' },
  { prop: 'nodeCount', label: '节点数', width: 90, align: 'center' },
  { prop: 'status', label: '状态', width: 110 },
  { prop: 'enabled', label: '链路开关', width: 100 },
  { prop: 'updatedAt', label: '更新时间', width: 150 },
]

const filters = ref({ keyword: '', status: '', appliedKeyword: '' })

/** 工作流数量有限，按关键词/状态做前端过滤，避免为列表再加后端参数 */
const filteredList = computed(() => {
  const kw = filters.value.appliedKeyword.trim().toLowerCase()
  return list.value.filter((item) => {
    const matchedKw = !kw
      || item.workflowName?.toLowerCase().includes(kw)
      || item.workflowKey?.toLowerCase().includes(kw)
      || item.bizScene?.toLowerCase().includes(kw)
      || bizSceneLabel(item.bizScene).toLowerCase().includes(kw)
      || statusLabel(item.status).toLowerCase().includes(kw)
    const matchedStatus = !filters.value.status || item.status === filters.value.status
    return matchedKw && matchedStatus
  })
})

/** 单行链路状态：无独立开关返回 null；否则按三层「与」关系计算 */
function chainState(row: AiWorkflowListItem) {
  const chainKey = CHAIN_SWITCH_KEYS[row.workflowKey]
  if (!chainKey) return null
  const masterOn = parseBool(configMap.value.get(MASTER_SWITCH_KEY))
  const rollout = String(configMap.value.get(ROLLOUT_KEY) ?? '').trim()
  const chainOn = parseBool(configMap.value.get(chainKey))
  return { masterOn, rollout, chainOn, effective: masterOn && rollout !== '' && chainOn }
}

/** 链路开关文案：加载失败/加载中/无独立开关/已开启/未开启 */
function linkSwitchLabel(row: AiWorkflowListItem) {
  if (configError.value) return '加载失败'
  if (loading.value) return '—'
  const state = chainState(row)
  if (!state) return '无独立开关'
  return state.effective ? '已开启' : '未开启'
}

function linkSwitchTagType(row: AiWorkflowListItem): 'success' | 'info' {
  const state = chainState(row)
  return state?.effective ? 'success' : 'info'
}

/** 悬停明细：直接说明是哪一层没满足，避免再被「停用」误导 */
function linkSwitchTip(row: AiWorkflowListItem) {
  if (configError.value) return '灰度配置加载失败，链路开关状态暂不可用'
  const state = chainState(row)
  if (!state) return '该工作流没有独立灰度开关（聊天/系统类）'
  const rolloutText = state.rollout === '*'
    ? '全量（*）'
    : state.rollout
      ? `指定 ${state.rollout.split(',').filter(Boolean).length} 人`
      : '空（全关）'
  return `总开关：${state.masterOn ? '开' : '关'}；白名单：${rolloutText}；链路开关：${state.chainOn ? '开' : '关'}`
}

const page = ref(1)
const pageSize = ref(10)
const total = computed(() => filteredList.value.length)

const currentPageData = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

function handlePageChange(p: number) {
  page.value = p
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

function handleSearch() {
  filters.value.appliedKeyword = filters.value.keyword
  page.value = 1
}

function handleReset() {
  filters.value.keyword = ''
  filters.value.appliedKeyword = ''
  filters.value.status = ''
  page.value = 1
}

async function loadData() {
  loading.value = true
  configError.value = false
  // 列表与灰度配置互不阻塞：配置失败时列表照常展示，链路开关列降级为「加载失败」
  const [workflowRes, configRes] = await Promise.allSettled([
    getAiWorkflows(),
    getAiWorkflowConfigs(),
  ])
  if (workflowRes.status === 'fulfilled') {
    list.value = workflowRes.value.data || []
  } else {
    ElMessage.error((workflowRes.reason as any)?.message || '加载工作流列表失败')
  }
  if (configRes.status === 'fulfilled') {
    configs.value = configRes.value.data || []
  } else {
    configs.value = []
    configError.value = true
    ElMessage.warning('灰度配置加载失败，链路开关状态暂不可用')
  }
  loading.value = false
}

onMounted(loadData)
</script>

<style scoped>
.workflow-list__draft {
  margin-left: 4px;
}
.workflow-list__guard {
  display: inline-flex;
}
</style>
