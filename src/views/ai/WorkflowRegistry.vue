<!--
 * AI 工作流注册表（只读，B7）
 * 展示：工作流列表 → 版本/节点结构、run 列表 → run 详情（step trace 逐次尝试）、工具注册清单
 * 只读页面：无编辑/启停/删除/发布入口，接口只有 GET
-->
<template>
  <div class="workflow-registry">
    <WorkflowListCard @open-detail="handleOpenDetail" @open-runs="handleOpenRuns" />
    <AiToolRegistryCard class="workflow-registry__tools" />

    <!-- 版本 / 节点结构（只读抽屉） -->
    <WorkflowDetailDrawer v-model="detailVisible" :workflow="activeWorkflow" />

    <!-- 执行记录 + step trace（只读抽屉） -->
    <WorkflowRunsDrawer v-model="runsVisible" :workflow="activeWorkflow" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiWorkflowRegistry' })

import { ref } from 'vue'
import type { AiWorkflowListItem } from '@/types'
import WorkflowListCard from './components/WorkflowListCard.vue'
import WorkflowDetailDrawer from './components/WorkflowDetailDrawer.vue'
import WorkflowRunsDrawer from './components/WorkflowRunsDrawer.vue'
import AiToolRegistryCard from './components/AiToolRegistryCard.vue'

const detailVisible = ref(false)
const runsVisible = ref(false)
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
</script>

<style scoped>
.workflow-registry__tools {
  margin-top: 8px;
  display: block;
}
</style>
