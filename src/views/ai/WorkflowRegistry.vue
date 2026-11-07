<!--
 * AI 工作流注册表（读 + 编辑入口）
 * 展示：工作流列表 → 版本/节点结构、run 列表 → run 详情（step trace 逐次尝试）、工具注册清单
 * 编辑：新建工作流 / 进入画布编辑器（写接口仅超管，后端 403 会提示）
-->
<template>
  <div class="workflow-registry">
    <WorkflowListCard
      :can-create="canWrite"
      @open-detail="handleOpenDetail"
      @open-runs="handleOpenRuns"
      @open-audit="handleOpenAudit"
      @open-editor="handleOpenEditor"
      @create="handleOpenCreate"
    />
    <AiToolRegistryCard class="workflow-registry__tools" />

    <!-- 版本 / 节点结构（只读抽屉） -->
    <WorkflowDetailDrawer v-model="detailVisible" :workflow="activeWorkflow" @open-audit="handleOpenAuditFromDetail" />

    <!-- 执行记录 + step trace（只读抽屉） -->
    <WorkflowRunsDrawer v-model="runsVisible" :workflow="activeWorkflow" />

    <!-- 新建工作流：创建 v1 草稿后直接进编辑器 -->
    <WorkflowCreateDialog v-model="createVisible" :can-write="canWrite" @created="handleCreated" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiWorkflowRegistry' })

import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { AiWorkflowListItem } from '@/types'
import WorkflowListCard from './components/WorkflowListCard.vue'
import WorkflowDetailDrawer from './components/WorkflowDetailDrawer.vue'
import WorkflowRunsDrawer from './components/WorkflowRunsDrawer.vue'
import AiToolRegistryCard from './components/AiToolRegistryCard.vue'
import WorkflowCreateDialog from './workflow-editor/WorkflowCreateDialog.vue'

const router = useRouter()
const authStore = useAuthStore()

/** 写操作权限位：仅前端体验层，服务端 403 才是安全边界 */
const canWrite = computed(() => authStore.isSuperAdmin)

const detailVisible = ref(false)
const runsVisible = ref(false)
const createVisible = ref(false)
const activeWorkflow = ref<AiWorkflowListItem | null>(null)

/** 打开版本/节点结构抽屉 */
function handleOpenDetail(row: AiWorkflowListItem) {
  activeWorkflow.value = row
  detailVisible.value = true
}

/** 打开执行记录抽屉（自动按该工作流过滤 run 列表） */
function handleOpenRuns(row: AiWorkflowListItem) {
  activeWorkflow.value = row
  runsVisible.value = true
}

/** 跳审计查询页：带 workflowKey 预筛选，只读，不涉及画布编辑逻辑 */
function handleOpenAudit(row: AiWorkflowListItem) {
  router.push({ name: 'AiWorkflowAuditLogs', query: { workflowKey: row.workflowKey } })
}

/** 结构弹窗里的审计入口：先关弹窗再跳，避免返回时弹窗还挂着 */
function handleOpenAuditFromDetail() {
  const row = activeWorkflow.value
  detailVisible.value = false
  if (row) handleOpenAudit(row)
}

/** 进入画布编辑器（用 workflowKey 做路由参数，稳定且便于排障） */
function handleOpenEditor(row: AiWorkflowListItem) {
  router.push(`/ai/workflows/${row.workflowKey}/editor`)
}

function handleOpenCreate() {
  if (!canWrite.value) return
  createVisible.value = true
}

/** 新建成功后关闭弹窗并进入编辑器 */
function handleCreated(workflowKey: string) {
  createVisible.value = false
  router.push(`/ai/workflows/${workflowKey}/editor`)
}
</script>

<style scoped>
.workflow-registry__tools {
  margin-top: 8px;
  display: block;
}
</style>
