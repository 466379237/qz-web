<!--
 * 工作流画布：Vue Flow 承载拖拽/连线/删除
 * - 画布只负责交互，图的真值由 WorkflowEditor 持有（受控模式：props nodes/edges + change 事件回写）
 * - 连线即时校验（单出边/自连/成环）在前端先拦，后端保存时仍会权威校验
 * - 视图能力：MiniMap、连线箭头、多选框选、右键空白加节点、容器尺寸变化后 fitView
-->
<template>
  <div ref="rootRef" class="wf-canvas" @dragover="handleDragOver" @drop="handleDrop">
    <VueFlow
      :id="FLOW_ID"
      :nodes="nodes"
      :edges="edges"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :min-zoom="0.2"
      :max-zoom="2"
      :default-viewport="{ x: 0, y: 0, zoom: 0.9 }"
      :default-edge-options="defaultEdgeOptions"
      :selection-key-code="'Shift'"
      :multi-selection-key-code="'Shift'"
      :delete-key-code="DELETE_KEYS"
      fit-view-on-init
      @nodes-change="handleNodesChange"
      @edges-change="handleEdgesChange"
      @connect="handleConnect"
      @edge-click="handleEdgeClick"
      @node-click="handleNodeClick"
      @node-drag-stop="handleNodeDragStop"
      @pane-context-menu="handlePaneContextMenu"
    >
      <Background pattern-color="#d0d4dc" :gap="18" />
      <Controls />
      <MiniMap pannable zoomable :node-color="miniMapColor" />
    </VueFlow>
    <div v-if="!nodes.length" class="wf-canvas__empty">从上方节点面板拖入 start 开始搭建（也可右键画布快速添加）</div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowEditorCanvas' })

import { onMounted, onUnmounted, ref } from 'vue'
import { VueFlow, useVueFlow, applyNodeChanges, applyEdgeChanges, MarkerType } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/controls/dist/style.css'
import '@vue-flow/minimap/dist/style.css'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, EdgeTypesObject, Node as FlowNode, NodeTypesObject } from '@vue-flow/core'
import WorkflowNodeCard from './WorkflowNodeCard.vue'
import WorkflowEdge from './WorkflowEdge.vue'
import BatchContainerNode from './BatchContainerNode.vue'
import { checkConnection } from './useGraphValidation'
import { isBatchFrameNode } from './batchContainers'
import { NODE_TYPE_COLORS } from './graphMapping'
import type { AiWorkflowNodeType } from '@/types'

/** 显式 flow id：父组件要通过 useVueFlow 拿到同一实例才能调用 fitView/聚焦 */
const FLOW_ID = 'ai-workflow-editor'
/** 删除键：同时接受 Delete 与 Backspace（工具栏提示写的是 Delete） */
const DELETE_KEYS = ['Delete', 'Backspace']

const props = defineProps<{
  nodes: FlowNode[]
  edges: FlowEdge[]
}>()

const emit = defineEmits<{
  (e: 'graph-nodes-change', nodes: FlowNode[], meaningful: boolean): void
  (e: 'graph-edges-change', edges: FlowEdge[], meaningful: boolean): void
  (e: 'connect-edge', payload: { source: string; target: string }): void
  (e: 'select-node', nodeKey: string): void
  (e: 'select-edge', edgeId: string): void
  (e: 'drop-node', type: AiWorkflowNodeType, position: { x: number; y: number }): void
  (e: 'pane-context-menu', payload: { flowPosition: { x: number; y: number }; screenX: number; screenY: number }): void
  (e: 'node-position-change', positions: Array<{ id: string; x: number; y: number }>): void
}>()

const rootRef = ref<HTMLElement | null>(null)
// 自定义节点收到的 props 是 Vue Flow 的 NodeProps，SFC 的 props 声明更窄，这里做一次显式收窄
const nodeTypes = {
  workflow: WorkflowNodeCard,
  // 批量容器框是派生节点（只看不编辑），由 batchContainers.ts 计算
  batchFrame: BatchContainerNode,
} as unknown as NodeTypesObject
// 自定义边：标签渲染在 HTML 层，才不会被节点卡片遮住
const edgeTypes = {
  workflow: WorkflowEdge,
} as unknown as EdgeTypesObject
const defaultEdgeOptions = {
  type: 'smoothstep',
  markerEnd: MarkerType.ArrowClosed,
  animated: false,
}

/** MiniMap 颜色与卡片左侧色条共用一份类型色；批量容器框用低透明度底块表达分组面积 */
function miniMapColor(node: FlowNode): string {
  if (isBatchFrameNode(node)) return 'rgba(14, 165, 233, 0.12)'
  return NODE_TYPE_COLORS[node.data?.nodeType as AiWorkflowNodeType] ?? '#c0c4cc'
}

/** 画布坐标换算：拖拽落点用的是屏幕坐标，必须转成 flow 坐标 */
const { screenToFlowCoordinate, fitView, addSelectedNodes, removeSelectedNodes, getSelectedNodes, findNode } = useVueFlow({ id: FLOW_ID })

/**
 * 只有真实编辑才置 dirty：VueFlow 在挂载/测量时会发 dimensions/select 变更，
 * 若一并算作改动，刚打开编辑器就会显示「有未保存改动」，发布按钮被 false-positive 拦住。
 */
// position 不在其中：拖动中若把坐标写回 props 会与 Vue Flow 内部状态形成回写竞争（画面抖动），
// 坐标统一在 node-drag-stop 时一次性同步
const MEANINGFUL_NODE_CHANGES = new Set(['add', 'remove', 'replace'])
const MEANINGFUL_EDGE_CHANGES = new Set(['add', 'remove', 'replace'])

/**
 * Vue Flow 内部节点是 props 节点的克隆（带 computedPosition），官方 applyNodeChanges
 * 对受控数组会跳过 position 变更；因此这里只合并 add/remove/select，坐标由 drag-stop 同步。
 */
function handleNodesChange(changes: any[]) {
  const list = changes ?? []
  const meaningful = list.some((c) => MEANINGFUL_NODE_CHANGES.has(c?.type))
  const structural = list.filter((c) => c?.type !== 'position')
  const next = structural.length
    ? (applyNodeChanges(structural, props.nodes as any) as unknown as FlowNode[])
    : props.nodes
  emit('graph-nodes-change', next, meaningful)
}

/** 拖拽结束：一次性把最终坐标同步给受控图（含多选拖动） */
function handleNodeDragStop(payload: { nodes?: FlowNode[]; node?: FlowNode }) {
  const dragged = payload.nodes ?? (payload.node ? [payload.node] : [])
  if (!dragged.length) return
  emit('node-position-change', dragged.map((node) => ({
    id: node.id,
    x: node.position.x,
    y: node.position.y,
  })))
}

function handleEdgesChange(changes: any[]) {
  const meaningful = (changes ?? []).some((c) => MEANINGFUL_EDGE_CHANGES.has(c?.type))
  emit('graph-edges-change', applyEdgeChanges(changes, props.edges as any) as unknown as FlowEdge[], meaningful)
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

/** 点击连线：抛给上层打开边配置弹窗（label / conditionKey / isDefault） */
function handleEdgeClick(payload: { edge?: FlowEdge }) {
  if (payload?.edge?.id) emit('select-edge', String(payload.edge.id))
}

/** 右键空白：把 flow 坐标和屏幕坐标一起抛给上层，由上层弹出「添加节点」菜单 */
function handlePaneContextMenu(event: MouseEvent) {
  event.preventDefault()
  const position = screenToFlowCoordinate({ x: event.clientX, y: event.clientY })
  emit('pane-context-menu', {
    flowPosition: { x: position.x, y: position.y },
    screenX: event.clientX,
    screenY: event.clientY,
  })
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

/**
 * 容器尺寸变化（窗口缩放/浏览器 125%、150% 缩放/侧栏开合）后重新 fitView，
 * 否则画布会停在旧视口位置，表现为「图跑到画布外」。
 */
let resizeTimer: ReturnType<typeof setTimeout> | null = null
let lastWidth = 0
let lastHeight = 0
const observer = new ResizeObserver((entries) => {
  const entry = entries[0]
  if (!entry) return
  const width = Math.round(entry.contentRect.width)
  const height = Math.round(entry.contentRect.height)
  if (Math.abs(width - lastWidth) < 8 && Math.abs(height - lastHeight) < 8) return
  lastWidth = width
  lastHeight = height
  if (resizeTimer) clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (props.nodes.length) fitView({ padding: 0.2, duration: 200 })
  }, 180)
})

onMounted(() => {
  if (rootRef.value) observer.observe(rootRef.value)
})

onUnmounted(() => {
  if (resizeTimer) clearTimeout(resizeTimer)
  observer.disconnect()
})

/** 供上层使用：自动整理后自适应、校验问题点击聚焦节点 */
function focusNode(nodeKey: string) {
  // 先清掉旧选中再选中目标节点，保证「定位」和画布选中态一致
  const selected = getSelectedNodes.value
  if (selected.length) removeSelectedNodes(selected)
  // addSelectedNodes 内部按 node.id 匹配，必须传画布里的真实节点对象（字符串 id 选不中）
  const target = findNode(nodeKey)
  if (target) addSelectedNodes([target])
  fitView({ nodes: [nodeKey], duration: 400, maxZoom: 1.2, padding: 0.3 })
}
function fitAll() {
  fitView({ padding: 0.2, duration: 200 })
}

defineExpose({ focusNode, fitAll })
</script>

<style scoped>
.wf-canvas {
  position: relative;
  height: 100%;
  min-height: 0;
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
  border: none;
  background: transparent;
  padding: 0;
}
.wf-canvas :deep(.vue-flow__minimap) {
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-card);
}
/* 边标签层默认排在节点层之前，会被卡片盖住；抬到未选中节点（z-index 0）之上 */
.wf-canvas :deep(.vue-flow__edge-labels) {
  z-index: 4;
}
</style>
