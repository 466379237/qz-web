<!--
 * 工作流画布：Vue Flow 承载拖拽/连线/删除
 * - 画布只负责交互，图的真值由 WorkflowEditor 持有（受控模式：props nodes/edges + change 事件回写）
 * - 连线即时校验（单出边/自连/成环）在前端先拦，后端保存时仍会权威校验
-->
<template>
  <div class="wf-canvas" @dragover="handleDragOver" @drop="handleDrop">
    <VueFlow
      :nodes="nodes"
      :edges="edges"
      :min-zoom="0.2"
      :max-zoom="2"
      :default-viewport="{ x: 0, y: 0, zoom: 0.9 }"
      fit-view-on-init
      @nodes-change="handleNodesChange"
      @edges-change="handleEdgesChange"
      @connect="handleConnect"
      @node-click="handleNodeClick"
    >
      <Background pattern-color="#d0d4dc" :gap="18" />
      <Controls />
    </VueFlow>
    <div v-if="!nodes.length" class="wf-canvas__empty">从上方节点面板拖入 start 开始搭建</div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowEditorCanvas' })

import { VueFlow, useVueFlow, applyNodeChanges, applyEdgeChanges } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { checkConnection } from './useGraphValidation'
import type { AiWorkflowNodeType } from '@/types'

const props = defineProps<{
  nodes: FlowNode[]
  edges: FlowEdge[]
}>()

const emit = defineEmits<{
  (e: 'graph-nodes-change', nodes: FlowNode[]): void
  (e: 'graph-edges-change', edges: FlowEdge[]): void
  (e: 'connect-edge', payload: { source: string; target: string }): void
  (e: 'select-node', nodeKey: string): void
  (e: 'drop-node', type: AiWorkflowNodeType, position: { x: number; y: number }): void
}>()

/** 画布坐标换算：拖拽落点用的是屏幕坐标，必须转成 flow 坐标 */
const { screenToFlowCoordinate } = useVueFlow()

function handleNodesChange(changes: any[]) {
  emit('graph-nodes-change', applyNodeChanges(changes, props.nodes as any) as unknown as FlowNode[])
}

function handleEdgesChange(changes: any[]) {
  emit('graph-edges-change', applyEdgeChanges(changes, props.edges as any) as unknown as FlowEdge[])
}

/** 连线：先跑前端即时校验，不合法直接提示（不让用户画上去再保存失败） */
function handleConnect(connection: { source?: string | null; target?: string | null }) {
  const source = connection.source
  const target = connection.target
  if (!source || !target) return
  const result = checkConnection(source, target, props.nodes, props.edges)
  if (!result.ok) {
    ElMessage.warning(result.reason || '连线不合法')
    return
  }
  emit('connect-edge', { source, target })
}

function handleNodeClick(payload: { node?: FlowNode }) {
  if (payload?.node?.id) emit('select-node', payload.node.id)
}

function handleDragOver(event: DragEvent) {
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
}

/** 从节点面板拖入：按落点创建节点，nodeKey 由上层按类型生成 */
function handleDrop(event: DragEvent) {
  event.preventDefault()
  const type = event.dataTransfer?.getData('application/vueflow') as AiWorkflowNodeType
  if (!type) return
  const position = screenToFlowCoordinate({ x: event.clientX, y: event.clientY })
  emit('drop-node', type, { x: position.x, y: position.y })
}
</script>

<style scoped>
.wf-canvas {
  position: relative;
  height: 100%;
  min-height: 520px;
  background: var(--bg-page);
}
.wf-canvas__empty {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 12px;
  color: var(--text-secondary);
  pointer-events: none;
}
.wf-canvas :deep(.vue-flow__node) {
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 12px;
  border-width: 2px;
}
.wf-canvas :deep(.wf-node--start) {
  border-color: #67c23a;
}
.wf-canvas :deep(.wf-node--end) {
  border-color: #909399;
}
.wf-canvas :deep(.wf-node--llm) {
  border-color: #8e5bf3;
}
.wf-canvas :deep(.wf-node--rule) {
  border-color: #e6a23c;
}
.wf-canvas :deep(.wf-node--tool) {
  border-color: #409eff;
}
.wf-canvas :deep(.wf-node--validate) {
  border-color: #14b8a6;
}
</style>
