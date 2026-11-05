<!--
 * AI 工作流图编辑器（E1 画布 + 草稿；E2 发布 + 回滚）
 * - 打开时优先加载草稿，没有草稿回退当前生效版本（只读镜像），再没有就 start → end 骨架
 * - 保存只调用草稿接口：草稿不影响线上，引擎仍读 ai_workflows.current_version_id
 * - 发布只在「已保存且无未保存改动」时可用；成功后刷新，草稿区回到无草稿
 * - 回滚入口在版本列表里，只切 current_version_id，不复制版本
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

import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { saveAiWorkflowDraft } from '@/api/aiWorkflowEditor'
import EditorToolbar from './EditorToolbar.vue'
import EditorCanvas from './EditorCanvas.vue'
import NodeConfigDrawer from './NodeConfigDrawer.vue'
import WorkflowVersionDialog from './WorkflowVersionDialog.vue'
import { NODE_TYPE_LABELS, nextNodeKey, toDefinition } from './graphMapping'
import { validateGraph } from './useGraphValidation'
import { useWorkflowPublish } from './useWorkflowPublish'
import { useWorkflowEditorState } from './useWorkflowEditorState'
import type { AiWorkflowNodeType } from '@/types'

const route = useRoute()
const router = useRouter()

const {
  loading, meta, workflowKey, workflowName, draftVersionNo, currentVersionNo,
  nodes, edges, dirty, validationErrors, selectedKey, load,
} = useWorkflowEditorState(() => String(route.params.idOrKey ?? ''))

const saving = ref(false)
const drawerVisible = ref(false)
const versionDialogVisible = ref(false)

const selectedNode = computed<FlowNode | null>(() => nodes.value.find((node) => node.id === selectedKey.value) ?? null)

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

function handleNodesChange(next: FlowNode[], meaningful = true) {
  nodes.value = next
  if (meaningful) dirty.value = true
}

function handleEdgesChange(next: FlowEdge[], meaningful = true) {
  edges.value = next
  if (meaningful) dirty.value = true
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
