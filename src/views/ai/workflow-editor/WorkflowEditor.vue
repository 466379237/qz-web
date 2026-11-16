<!--
 * AI 工作流图编辑器（E1 画布 + 草稿；E2 发布 + 回滚；U1 体验基线）
 * - 打开时优先加载草稿，没有草稿回退当前生效版本（只读镜像），再没有就 start → end 骨架
 * - 保存只调用草稿接口：草稿不影响线上，引擎仍读 ai_workflows.current_version_id
 * - 发布只在「已保存且无未保存改动」时可用；成功后刷新，草稿区回到无草稿
 * - 回滚入口在版本列表里，只切 current_version_id，不复制版本
 * - 布局（节点坐标）随 definition 落库，刷新/重开/发布后回读都不丢
-->
<template>
  <div class="wf-editor">
    <EditorToolbar
      :meta="meta"
      :workflow-name="workflowName"
      :workflow-key="workflowKey"
      :draft-version-no="draftVersionNo"
      :current-version-no="currentVersionNo"
      :dirty="dirty"
      :saving="saving"
      :publishing="publishing"
      :has-draft="draftVersionNo != null"
      :can-write="canWrite"
      :validating="validating"
      :trial-running="trialRunning"
      @validate="handleValidate"
      @trial-run="handleTrialRun"
      @reset="load"
      @back="handleBack"
      @save="handleSaveDraft"
      @publish="handlePublish"
      @versions="versionDialogVisible = true"
      @diff="diffVisible = true"
      @auto-layout="handleAutoLayout"
    />

    <div v-loading="loading" class="wf-editor__body">
      <EditorCanvas
        ref="canvasRef"
        :nodes="canvasNodes"
        :edges="canvasEdges"
        @graph-nodes-change="applyNodesChange"
        @graph-edges-change="applyEdgesChange"
        @connect-edge="connectEdge"
        @select-node="handleSelectNode"
        @select-edge="handleSelectEdge"
        @node-position-change="updateNodePositions"
        @pane-context-menu="openContextMenu"
        @node-context-menu="openNodeContextMenu"
      />
      <CanvasStatusOverlay
        :hints="liveHints"
        :run-id="runId"
        :run-loading="runLoading"
        :run-error="runError"
        @focus="focusIssue"
      />
    </div>

    <ValidationIssueList v-if="validationIssues.length" :issues="validationIssues" @focus="focusIssue" />

    <!-- 右键空白添加节点 / 右键节点删除：落点用 flow 坐标，菜单用屏幕坐标 -->
    <CanvasContextMenu
      :menu="contextMenu"
      :items="paletteItems"
      :node-menu="nodeContextMenu"
      @select="handleContextAdd"
      @remove-node="handleContextRemoveNode"
    />

    <NodeConfigDrawer
      v-model="drawerVisible"
      :node="selectedNode"
      :meta="meta"
      :batch-options="batchOptions"
      :rewind-options="rewindOptions"
      @apply="updateNodeConfig"
      @remove="handleRemoveNode"
      @test="nodeTestVisible = true"
    />

    <EdgeConfigDialog
      v-model="edgeDialogVisible"
      :edge="selectedEdge"
      :source-node="selectedEdgeSource"
      @save="updateEdgeConfig"
      @delete="handleRemoveEdge"
    />

    <WorkflowVersionDialog
      v-model="versionDialogVisible"
      :workflow-key="workflowKey"
      :current-version-no="currentVersionNo"
      :can-write="canWrite"
      @rolled-back="handleRolledBack"
    />

    <!-- 发布前对比：草稿 vs 线上生效版本，纯前端计算 -->
    <PublishDiffDialog
      v-model="diffVisible"
      :draft="draftDefinition"
      :published="publishedDefinition"
      :published-version-no="currentVersionNo"
      :dirty="dirty"
    />

    <!-- U2：试运行确认（真实调用必须让用户明确知道成本） -->
    <TrialRunConfirmDialog
      v-model="confirmVisible"
      :stats="precheck?.stats ?? null"
      :limits="precheck?.limits ?? null"
      :definition-source="precheck?.definitionSource ?? 'request'"
      :warnings="precheck?.warnings ?? []"
      @confirm="confirmTrialRun"
    />

    <!-- U2：校验/试运行结果（错误可点击定位到画布节点） -->
    <TrialRunResultDialog
      v-model="resultVisible"
      :result="result"
      :issues="resultIssues"
      :steps="trialSteps"
      :steps-loading="stepsLoading"
      @focus="handleResultFocus"
    />

    <!-- U2：节点单测（只针对当前选中节点） -->
    <NodeTestDrawer
      v-model="nodeTestVisible"
      :node-label="nodeTestLabel"
      :definition-node="nodeTestDefinitionNode"
      :edges="draftDefinition.edges"
      :workflow-key="workflowKey"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiWorkflowEditor' })

import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Node as FlowNode } from '@vue-flow/core'
import EditorToolbar from './EditorToolbar.vue'
import EditorCanvas from './EditorCanvas.vue'
import NodeConfigDrawer from './NodeConfigDrawer.vue'
import EdgeConfigDialog from './EdgeConfigDialog.vue'
import WorkflowVersionDialog from './WorkflowVersionDialog.vue'
import PublishDiffDialog from './PublishDiffDialog.vue'
import ValidationIssueList from './ValidationIssueList.vue'
import CanvasContextMenu from './CanvasContextMenu.vue'
import CanvasStatusOverlay from './CanvasStatusOverlay.vue'
import TrialRunConfirmDialog from './TrialRunConfirmDialog.vue'
import TrialRunResultDialog from './TrialRunResultDialog.vue'
import NodeTestDrawer from './NodeTestDrawer.vue'
import { NODE_PALETTE, NODE_TYPE_LABELS, toDefinition, upstreamNodeKeys } from './graphMapping'
import { withBatchFrames } from './batchContainers'
import { decorateEdges } from './edgePresentation'
import { collectBatchHints } from './batchConstraints'
import { buildNodeRunStatusMap, withRunStatus } from './runStatus'
import { useNodeRunStatus } from './useNodeRunStatus'
import { useWorkflowGraphActions } from './useWorkflowGraphActions'
import { useWorkflowPublish } from './useWorkflowPublish'
import { useWorkflowEditorState } from './useWorkflowEditorState'
import { useWorkflowHistory } from './useWorkflowHistory'
import { useEditorGuards } from './useEditorGuards'
import { useEditorWorkflowOps } from './useEditorWorkflowOps'
import { useEditorIssueFocus } from './useEditorIssueFocus'
import { useEditorDiagnostics } from './useEditorDiagnostics'
import { useCanvasContextMenu } from './useCanvasContextMenu'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const {
  loading, meta, workflowKey, workflowName, draftVersionNo, currentVersionNo,
  nodes, edges, dirty, publishedDefinition, validationIssues, selectedKey, markSaved, load,
} = useWorkflowEditorState(() => String(route.params.idOrKey ?? ''))

/** 写操作权限位：仅前端体验层，服务端 403 才是安全边界 */
const canWrite = computed(() => authStore.isSuperAdmin)

const drawerVisible = ref(false)
const versionDialogVisible = ref(false)
const edgeDialogVisible = ref(false)
const diffVisible = ref(false)
const nodeTestVisible = ref(false)
const selectedEdgeId = ref('')
const canvasRef = ref<InstanceType<typeof EditorCanvas> | null>(null)

const history = useWorkflowHistory({
  getSnapshot: () => ({ nodes: nodes.value, edges: edges.value }),
  applySnapshot: (snapshot) => {
    nodes.value = snapshot.nodes
    edges.value = snapshot.edges
    // 撤销可能把当前选中节点/边删掉，清空选中，避免抽屉展示已不存在的对象
    selectedKey.value = ''
    selectedEdgeId.value = ''
    drawerVisible.value = false
    edgeDialogVisible.value = false
    validationIssues.value = []
  },
})

const {
  addNode, updateNodeConfig, removeNode, connectEdge, removeEdge, updateEdgeConfig,
  applyNodesChange, applyEdgesChange, updateNodePositions, autoLayout,
} = useWorkflowGraphActions({
  nodes,
  edges,
  selectedKey,
  validationIssues,
  recordHistory: history.record,
})

const {
  saving, handleSaveDraft, handleAutoLayout, handleBack,
} = useEditorWorkflowOps({
  getWorkflowKey: () => workflowKey.value,
  getMeta: () => meta.value,
  getNodes: () => nodes.value,
  getEdges: () => edges.value,
  setDraftVersionNo: (versionNo) => { draftVersionNo.value = versionNo },
  validationIssues,
  markSaved,
  autoLayout,
  fitAll: () => canvasRef.value?.fitAll(),
  goBack: () => { router.push('/ai/workflows') },
})

useEditorGuards({
  isDirty: () => dirty.value,
  undo: history.undo,
  redo: history.redo,
})

/** 发布前对比的草稿侧：画布实时内容（含未保存改动） */
const draftDefinition = computed(() => toDefinition(nodes.value, edges.value))

const { contextMenu, nodeContextMenu, openContextMenu, openNodeContextMenu, handleContextAdd, closeContextMenu } = useCanvasContextMenu(addNode)

const selectedNode = computed<FlowNode | null>(() => nodes.value.find((node) => node.id === selectedKey.value) ?? null)
/** 当前被点击的边（边配置弹窗的数据源） */
const selectedEdge = computed(() => edges.value.find((edge) => edge.id === selectedEdgeId.value) ?? null)
/** 边的起点节点：弹窗用它判断是否为 branch 出边 */
const selectedEdgeSource = computed<FlowNode | null>(
  () => nodes.value.find((node) => node.id === selectedEdge.value?.source) ?? null,
)
/** 右键菜单与工具栏共用同一份闭集，避免出现后端不认识的节点类型 */
const paletteItems = computed(() => NODE_PALETTE.filter((item) => {
  const allowed = meta.value?.nodeTypes ?? []
  return allowed.length === 0 || allowed.includes(item.type)
}))

/** 可进入的批量容器（抽屉里的「所属容器」下拉，切换即完成进入/退出） */
const batchOptions = computed(() => nodes.value
  .filter((node) => node.data?.nodeType === 'batch')
  .map((node) => {
    const memberCount = nodes.value.filter((item) => item.data?.parentBatchKey === node.id).length
    const nodeName = String(node.data?.nodeName ?? '').trim() || '批量容器'
    return { value: node.id, label: `${nodeName}（${memberCount} 项）` }
  }))

/** 失败回退目标只能选上游节点：下拉不出现当前节点和下游，避免配置出「向前回退」 */
const rewindOptions = computed(() => {
  const node = selectedNode.value
  if (!node) return []
  const upstream = upstreamNodeKeys(nodes.value, edges.value, node.id)
  return nodes.value
    .filter((item) => upstream.has(item.id))
    .map((item) => {
      const typeLabel = NODE_TYPE_LABELS[item.data?.nodeType as keyof typeof NODE_TYPE_LABELS] ?? '节点'
      const nodeName = String(item.data?.nodeName ?? '').trim() || typeLabel
      return { value: item.id, label: `${nodeName}（${typeLabel}）` }
    })
})

/** 编辑期容器约束：不点「校验」也能看到人话提示 */
const liveHints = computed(() => collectBatchHints(nodes.value, edges.value))

/** 可选运行角标：只有 URL 带 ?runId= 才拉 run 详情；没有 runId 时零请求、零角标 */
const runId = computed(() => {
  const raw = route.query.runId
  const value = Array.isArray(raw) ? raw[0] : raw
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
})
const { steps: runSteps, loading: runLoading, error: runError } = useNodeRunStatus(() => runId.value)
const runStatusMap = computed(() => buildNodeRunStatusMap(runSteps.value, nodes.value))

/** 画布节点 = 派生容器框 + 真实节点（+ 可选运行角标）；写回时 graphActions 会剥掉派生框 */
const canvasNodes = computed(() => withRunStatus(withBatchFrames(nodes.value, edges.value), runStatusMap.value))
/** 画布边 = 在真实边上叠加扇出/聚合/分支默认边的视觉表达 */
const canvasEdges = computed(() => decorateEdges(nodes.value, edges.value))

/** 发布：二次确认 + 成功后重新加载（草稿被消费 → 草稿区回到「无草稿」） */
const { publishing, handlePublish } = useWorkflowPublish({
  getWorkflowKey: () => workflowKey.value,
  getDraftVersionNo: () => draftVersionNo.value,
  getCurrentVersionNo: () => currentVersionNo.value,
  getDraftNodeCount: () => nodes.value.length,
  isDirty: () => dirty.value,
  onSuccess: () => load(),
})

/** 回滚后刷新编辑态：当前版本画布回退到目标版本，草稿区按实际草稿状态展示 */
async function handleRolledBack() {
  await load()
}

function handleSelectNode(nodeKey: string) {
  selectedKey.value = nodeKey
  drawerVisible.value = true
}

/** 点击画布上的连线：打开边配置弹窗（只改边，不改节点） */
function handleSelectEdge(edgeId: string) {
  selectedEdgeId.value = edgeId
  edgeDialogVisible.value = true
}

/** 删除当前连线：改链路（如容器内插分支）时先拆旧边，弹窗由本层关闭 */
function handleRemoveEdge() {
  if (selectedEdge.value) removeEdge(selectedEdge.value.id)
  edgeDialogVisible.value = false
  selectedEdgeId.value = ''
}

/** 删除当前选中节点：图操作走 500 行拆分后的 graphActions，抽屉关闭在本层 */
function handleRemoveNode() {
  removeNode()
  drawerVisible.value = false
}

/** 右键菜单删除节点：复用 removeNode（级联删边 + 摘 batch 成员归属 + 记撤销） */
function handleContextRemoveNode() {
  const menu = nodeContextMenu.value
  nodeContextMenu.value = null
  if (!menu) return
  selectedKey.value = menu.nodeKey
  removeNode()
  drawerVisible.value = false
}

const { focusIssue } = useEditorIssueFocus({
  selectedKey,
  focusNode: (nodeKey) => canvasRef.value?.focusNode(nodeKey),
})

/** 结果弹窗里点错误：先关弹窗再定位，否则画布聚焦被遮罩挡住、用户看不到 */
function handleResultFocus(issue: Parameters<typeof focusIssue>[0]) {
  resultVisible.value = false
  focusIssue(issue)
}

/* —— U2 诊断：服务端校验 / 试运行；错误按 nodeKey 回填到画布定位 —— */
const {
  validating, trialRunning, result, resultVisible, resultIssues,
  precheck, confirmVisible, trialSteps, stepsLoading,
  handleValidate, handleTrialRun, confirmTrialRun,
} = useEditorDiagnostics({
  getWorkflowKey: () => workflowKey.value,
  getDefinition: () => draftDefinition.value,
  validationIssues,
})

/** 节点单测的面板标题与载荷都取当前选中节点（节点已删除时为空，面板里会提示先选节点） */
const nodeTestLabel = computed(() => {
  const node = selectedNode.value
  if (!node) return '未选中节点'
  const nodeType = node.data?.nodeType
  const typeLabel = nodeType ? NODE_TYPE_LABELS[nodeType as keyof typeof NODE_TYPE_LABELS] ?? '节点' : '节点'
  const nodeName = String(node.data?.nodeName ?? '').trim() || typeLabel
  return `${nodeName}（${typeLabel}）`
})
const nodeTestDefinitionNode = computed(() => draftDefinition.value.nodes
  .find((node) => node.nodeKey === selectedKey.value) ?? null)

onMounted(() => {
  window.addEventListener('click', closeContextMenu)
  load()
})

onUnmounted(() => {
  window.removeEventListener('click', closeContextMenu)
})
</script>

<style scoped>
.wf-editor {
  position: relative;
  display: flex;
  flex-direction: column;
  /* 与页面头部/面包屑对齐：原 -130px 会在卡片下方留 20px 灰带 */
  height: calc(100vh - 110px);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--bg-card);
}
.wf-editor__body {
  position: relative;
  flex: 1;
  min-height: 0;
}
</style>
