<!--
 * 工作流节点卡片（自定义节点）
 * 展示类型徽标 + nodeKey + 关键配置摘要，让用户不打开配置抽屉也能读懂整张图
 * 视觉只表达业务语义，不暴露 URL/method 等实现细节
-->
<template>
  <div class="wf-node-card" :class="[`wf-node-card--${nodeType}`, { 'wf-node-card--selected': selected }]">
    <Handle v-if="nodeType !== 'start'" type="target" :position="Position.Left" class="wf-node-card__handle" />
    <div class="wf-node-card__head">
      <span class="wf-node-card__icon">{{ icon }}</span>
      <span class="wf-node-card__type">{{ typeLabel }}</span>
      <span class="wf-node-card__key">{{ id }}</span>
    </div>
    <div class="wf-node-card__summary" :title="summary">{{ summary }}</div>
    <Handle v-if="nodeType !== 'end'" type="source" :position="Position.Right" class="wf-node-card__handle" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowNodeCard' })

import { computed } from 'vue'
import { Handle, Position } from '@vue-flow/core'
import { NODE_TYPE_ICONS, NODE_TYPE_LABELS, nodeSummary } from './graphMapping'
import type { AiWorkflowNodeType } from '@/types'

const props = defineProps<{
  id: string
  data: { nodeType?: AiWorkflowNodeType; handlerKey?: string | null; config?: Record<string, any> | null }
  selected?: boolean
}>()

const nodeType = computed(() => props.data?.nodeType)
const icon = computed(() => (nodeType.value ? NODE_TYPE_ICONS[nodeType.value] : '·'))
const typeLabel = computed(() => (nodeType.value ? NODE_TYPE_LABELS[nodeType.value] ?? nodeType.value : '节点'))
const summary = computed(() => nodeSummary(props.data))
</script>

<style scoped>
.wf-node-card {
  width: 200px;
  padding: 8px 10px;
  border: 2px solid var(--border);
  border-radius: 8px;
  background: var(--bg-card);
  font-size: 12px;
  box-shadow: 0 1px 4px rgb(0 0 0 / 8%);
}
.wf-node-card--selected {
  box-shadow: 0 0 0 2px var(--primary, #409eff);
}
.wf-node-card__head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.wf-node-card__icon {
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-node-card__type {
  font-weight: 600;
  white-space: nowrap;
}
.wf-node-card__key {
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: monospace;
  font-size: 11px;
  color: var(--text-secondary);
}
.wf-node-card__summary {
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--text-secondary);
}
/* 类型色只落左侧色条，避免整卡高饱和影响读图 */
.wf-node-card--start {
  border-left-color: #67c23a;
}
.wf-node-card--end {
  border-left-color: #909399;
}
.wf-node-card--llm {
  border-left-color: #8e5bf3;
}
.wf-node-card--rule {
  border-left-color: #e6a23c;
}
.wf-node-card--tool {
  border-left-color: #409eff;
}
.wf-node-card--validate {
  border-left-color: #14b8a6;
}
.wf-node-card--branch {
  border-left-color: #f56c6c;
}
.wf-node-card__handle {
  width: 8px;
  height: 8px;
  background: var(--primary, #409eff);
}
</style>
