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
      @validate="runValidation"
      @reset="load"
      @back="handleBack"
      @save="handleSaveDraft"
      @publish="handlePublish"
      @versions="versionDialogVisible = true"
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
        @drop-node="addNode"
        @node-position-change="updateNodePositions"
        @pane-context-menu="openContextMenu"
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

    <!-- 右键空白添加节点：落点用 flow 坐标，菜单用屏幕坐标 -->
    <CanvasContextMenu :menu="contextMenu" :items="paletteItems" @select="handleContextAdd" />

    <NodeConfigDrawer
      v-model="drawerVisible"
      :node="selectedNode"
      :meta="meta"
      :batch-options="batchOptions"
      @apply="updateNodeConfig"
      @remove="handleRemoveNode"
    />

    <EdgeConfigDialog
      v-model="edgeDialogVisible"
      :edge="selectedEdge"
      :source-node="selectedEdgeSource"
      @save="handleSaveEdgeConfig"
    />

    <WorkflowVersionDialog
      v-model="versionDialogVisible"
      :workflow-key="workflowKey"
      :current-version-no="currentVersionNo"
      @rolled-back="handleRolledBack"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiWorkflowEditor' })

import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { Node as FlowNode } from '@vue-flow/core'
import { saveAiWorkflowDraft } from '@/api/aiWorkflowEditor'
import EditorToolbar from './EditorToolbar.vue'
import EditorCanvas from './EditorCanvas.vue'
import NodeConfigDrawer from './NodeConfigDrawer.vue'
import EdgeConfigDialog from './EdgeConfigDialog.vue'
import WorkflowVersionDialog from './WorkflowVersionDialog.vue'
import ValidationIssueList from './ValidationIssueList.vue'
import CanvasContextMenu from './CanvasContextMenu.vue'
import CanvasStatusOverlay from './CanvasStatusOverlay.vue'
import { NODE_PALETTE, toDefinition } from './graphMapping'
import { withBatchFrames } from './batchContainers'
import { decorateEdges } from './edgePresentation'
import { collectBatchHints } from './batchConstraints'
import { buildNodeRunStatusMap, withRunStatus } from './runStatus'
import { useNodeRunStatus } from './useNodeRunStatus'
import { useWorkflowGraphActions } from './useWorkflowGraphActions'
import type { EdgeConfigPayload } from './useWorkflowGraphActions'
import type { ValidationIssue } from './useGraphValidation'
import { validateGraph } from './useGraphValidation'
import { useWorkflowPublish } from './useWorkflowPublish'
import { useWorkflowEditorState } from './useWorkflowEditorState'
import type { AiWorkflowNodeType } from '@/types'

const route = useRoute()
const router = useRouter()

const {
  loading, meta, workflowKey, workflowName, draftVersionNo, currentVersionNo,
  nodes, edges, dirty, validationIssues, selectedKey, load,
} = useWorkflowEditorState(() => String(route.params.idOrKey ?? ''))

const {
  addNode, updateNodeConfig, removeNode, connectEdge, updateEdgeConfig,
  applyNodesChange, applyEdgesChange, updateNodePositions, autoLayout,
} = useWorkflowGraphActions({ nodes, edges, dirty, selectedKey, validationIssues })

const saving = ref(false)
const drawerVisible = ref(false)
const versionDialogVisible = ref(false)
const edgeDialogVisible = ref(false)
const selectedEdgeId = ref('')
const canvasRef = ref<InstanceType<typeof EditorCanvas> | null>(null)

/** 右键菜单：null 表示关闭；坐标来自画布（flow 坐标 + 屏幕坐标） */
const contextMenu = ref<{ flowPosition: { x: number; y: number }; screenX: number; screenY: number } | null>(null)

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
  .map((node) => ({
    value: node.id,
    label: `${node.id}（${nodes.value.filter((item) => item.data?.parentBatchKey === node.id).length} 项）`,
  })))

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

/** 边配置保存：写回 data + label 并置脏；默认边互斥在 graphActions 内处理 */
function handleSaveEdgeConfig(payload: EdgeConfigPayload) {
  updateEdgeConfig(payload)
}

function handleRemoveNode() {
  removeNode()
  drawerVisible.value = false
}

/** 打开右键菜单；点击页面其它位置关闭（监听在 onMounted，onUnmounted 清理） */
function openContextMenu(payload: { flowPosition: { x: number; y: number }; screenX: number; screenY: number }) {
  // 菜单是 fixed 定位，靠近视口右下角会被裁掉，先把坐标夹进可视区（按菜单实际尺寸留余量）
  const MENU_WIDTH = 160
  const MENU_HEIGHT = 280
  contextMenu.value = {
    flowPosition: payload.flowPosition,
    screenX: Math.max(8, Math.min(payload.screenX, window.innerWidth - MENU_WIDTH)),
    screenY: Math.max(8, Math.min(payload.screenY, window.innerHeight - MENU_HEIGHT)),
  }
}

function handleContextAdd(type: AiWorkflowNodeType) {
  const menu = contextMenu.value
  contextMenu.value = null
  if (!menu) return
  addNode(type, menu.flowPosition)
}

function closeContextMenu() {
  contextMenu.value = null
}

/** 自动整理只重排坐标，链路（edges/seq）不变 */
function handleAutoLayout() {
  if (!autoLayout()) {
    ElMessage.warning('画布为空，无需整理')
    return
  }
  canvasRef.value?.fitAll()
  ElMessage.success('已按链路重新整理布局（未改动任何连线）')
}

/** 校验问题点击定位：选中并聚焦到对应节点/连线 */
function focusIssue(issue: ValidationIssue) {
  if (issue.nodeKey) {
    selectedKey.value = issue.nodeKey
    canvasRef.value?.focusNode(issue.nodeKey)
    return
  }
  if (issue.edgeKey) {
    const [source] = issue.edgeKey.split('->')
    if (source) {
      selectedKey.value = source
      canvasRef.value?.focusNode(source)
    }
  }
}

/** 保存前先跑前端全量校验：单出边/成环/必填/config 白名单 */
function runValidation(): boolean {
  const result = validateGraph(nodes.value, edges.value, meta.value)
  validationIssues.value = result.issues
  if (!result.ok) {
    ElMessage.error(`校验未通过：${result.errors[0]}`)
    return false
  }
  ElMessage.success('校验通过')
  return true
}

async function handleSaveDraft() {
  if (!runValidation()) return
  saving.value = true
  try {
    const res = await saveAiWorkflowDraft(workflowKey.value, {
      definition: toDefinition(nodes.value, edges.value),
      remark: 'U1 画布保存',
    })
    draftVersionNo.value = res.data.versionNo
    dirty.value = false
    ElMessage.success(`草稿已保存 v${res.data.versionNo}（节点 ${res.data.nodeCount} / 边 ${res.data.edgeCount}），线上不受影响`)
  } catch (e: any) {
    ElMessage.error(e?.message || '保存草稿失败')
  } finally {
    saving.value = false
  }
}

function handleBack() {
  router.push('/ai/workflows')
}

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
