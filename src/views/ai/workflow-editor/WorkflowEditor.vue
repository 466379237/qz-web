<!--
 * AI 工作流图编辑器（E1：画布 + 草稿）
 * - 打开时优先加载草稿，没有草稿回退当前生效版本（只读镜像），再没有就 start → end 骨架
 * - 保存只调用草稿接口：草稿不影响线上，引擎仍读 ai_workflows.current_version_id
 * - 发布/回滚属于 E2，这里没有任何发布入口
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
      @validate="runValidation"
      @reset="load"
      @back="handleBack"
      @save="handleSaveDraft"
    />

    <div v-loading="loading" class="wf-editor__body">
      <EditorCanvas
        :nodes="nodes"
        :edges="edges"
        @graph-nodes-change="handleNodesChange"
        @graph-edges-change="handleEdgesChange"
        @connect-edge="handleConnectEdge"
        @select-node="handleSelectNode"
        @drop-node="handleDropNode"
      />
    </div>

    <div v-if="validationErrors.length" class="wf-editor__errors">
      <el-alert type="error" :closable="false" title="校验未通过（保存会被后端拒绝）">
        <ul class="wf-editor__error-list">
          <li v-for="(error, index) in validationErrors" :key="index">{{ error }}</li>
        </ul>
      </el-alert>
    </div>

    <NodeConfigDrawer
      v-model="drawerVisible"
      :node="selectedNode"
      :meta="meta"
      @save="handleSaveConfig"
      @remove="handleRemoveNode"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiWorkflowEditor' })

import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import {
  getAiWorkflowDraft,
  getAiWorkflowEditorMeta,
  saveAiWorkflowDraft,
} from '@/api/aiWorkflowEditor'
import { getAiWorkflowDetail } from '@/api/aiWorkflowRegistry'
import EditorToolbar from './EditorToolbar.vue'
import EditorCanvas from './EditorCanvas.vue'
import NodeConfigDrawer from './NodeConfigDrawer.vue'
import { NODE_TYPE_LABELS, nextNodeKey, toDefinition, toFlowGraph } from './graphMapping'
import { validateGraph } from './useGraphValidation'
import type { AiWorkflowDefinition, AiWorkflowEditorMeta, AiWorkflowNodeType } from '@/types'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const saving = ref(false)
const dirty = ref(false)
const meta = ref<AiWorkflowEditorMeta | null>(null)
const workflowKey = ref('')
const workflowName = ref('')
const draftVersionNo = ref<number | null>(null)
const currentVersionNo = ref<number | null>(null)
// 图数据整体替换而非原地改，用 shallowRef 避免 Vue 深层 UnwrapRef 推导（FlowNode 泛型很深）
const nodes = shallowRef<FlowNode[]>([])
const edges = shallowRef<FlowEdge[]>([])
const selectedKey = ref('')
const drawerVisible = ref(false)
const validationErrors = ref<string[]>([])

const selectedNode = computed<FlowNode | null>(() => nodes.value.find((node) => node.id === selectedKey.value) ?? null)

/** 无草稿且无已发布版本时的最小合法图 */
function skeletonDefinition(): AiWorkflowDefinition {
  return {
    nodes: [
      { nodeKey: 'start', nodeType: 'start', nodeName: '开始', seq: 1 },
      { nodeKey: 'end', nodeType: 'end', nodeName: '结束', seq: 2 },
    ],
    edges: [{ from: 'start', to: 'end' }],
  }
}

async function load() {
  const idOrKey = String(route.params.idOrKey ?? '').trim()
  if (!idOrKey) {
    ElMessage.error('缺少工作流标识')
    return
  }
  loading.value = true
  try {
    const [metaRes, detailRes, draftRes] = await Promise.all([
      getAiWorkflowEditorMeta(),
      getAiWorkflowDetail(idOrKey),
      getAiWorkflowDraft(idOrKey),
    ])
    meta.value = metaRes.data
    const workflow = detailRes.data.workflow
    workflowKey.value = workflow.workflowKey
    workflowName.value = workflow.workflowName
    currentVersionNo.value = workflow.currentVersionNo ?? null
    draftVersionNo.value = draftRes.data.draft?.versionNo ?? null

    const definition: AiWorkflowDefinition = draftRes.data.draft?.definition
      ?? (detailRes.data.selectedVersion
        ? { nodes: detailRes.data.nodes as any, edges: detailRes.data.edges as any }
        : skeletonDefinition())
    const graph = toFlowGraph(definition)
    nodes.value = graph.nodes
    edges.value = graph.edges
    dirty.value = false
    validationErrors.value = []
    selectedKey.value = ''
  } catch (e: any) {
    ElMessage.error(e?.message || '加载工作流失败')
  } finally {
    loading.value = false
  }
}

function handleNodesChange(next: FlowNode[]) {
  nodes.value = next
  dirty.value = true
}

function handleEdgesChange(next: FlowEdge[]) {
  edges.value = next
  dirty.value = true
}

/** start/end 唯一性在拖拽时先挡一次，避免用户拖出两个入口 */
function handleDropNode(type: AiWorkflowNodeType, position: { x: number; y: number }) {
  if (type === 'start' && nodes.value.some((node) => node.data?.nodeType === 'start')) {
    ElMessage.warning('只能有一个 start 节点')
    return
  }
  if (type === 'end' && nodes.value.some((node) => node.data?.nodeType === 'end')) {
    ElMessage.warning('只能有一个 end 节点')
    return
  }
  const nodeKey = nextNodeKey(nodes.value, type)
  nodes.value = [...nodes.value, {
    id: nodeKey,
    label: `${NODE_TYPE_LABELS[type]} · ${nodeKey}`,
    position,
    class: `wf-node wf-node--${type}`,
    data: {
      nodeType: type,
      nodeName: NODE_TYPE_LABELS[type],
      handlerKey: '',
      config: {},
      timeoutMs: null,
      maxRetry: null,
    },
  }]
  dirty.value = true
}

function handleConnectEdge(payload: { source: string; target: string }) {
  edges.value = [...edges.value, {
    id: `${payload.source}->${payload.target}`,
    source: payload.source,
    target: payload.target,
    type: 'smoothstep',
  }]
  dirty.value = true
}

function handleSelectNode(nodeKey: string) {
  selectedKey.value = nodeKey
  drawerVisible.value = true
}

function handleSaveConfig(payload: {
  nodeName: string
  handlerKey: string | null
  config: Record<string, any> | null
  timeoutMs: number | null
  maxRetry: number | null
}) {
  const target = nodes.value.find((node) => node.id === selectedKey.value)
  if (!target) return
  target.data = { ...(target.data ?? {}), ...payload }
  target.label = `${NODE_TYPE_LABELS[(target.data?.nodeType as AiWorkflowNodeType)] ?? '节点'} · ${target.id}`
  nodes.value = [...nodes.value]
  dirty.value = true
  drawerVisible.value = false
}

function handleRemoveNode() {
  const nodeKey = selectedKey.value
  nodes.value = nodes.value.filter((node) => node.id !== nodeKey)
  edges.value = edges.value.filter((edge) => edge.source !== nodeKey && edge.target !== nodeKey)
  selectedKey.value = ''
  drawerVisible.value = false
  dirty.value = true
}

/** 保存前先跑前端全量校验：单出边/成环/必填/config 白名单 */
function runValidation(): boolean {
  const result = validateGraph(nodes.value, edges.value, meta.value)
  validationErrors.value = result.errors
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
      remark: 'E1 画布保存',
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

onMounted(load)
</script>

<style scoped>
.wf-editor {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 130px);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--bg-card);
}
.wf-editor__body {
  flex: 1;
  min-height: 0;
}
.wf-editor__errors {
  padding: 8px 12px;
  border-top: 1px solid var(--border);
  max-height: 140px;
  overflow: auto;
}
.wf-editor__error-list {
  margin: 4px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--danger, #f56c6c);
}
</style>
