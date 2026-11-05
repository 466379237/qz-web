import { ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { getAiWorkflowDraft, getAiWorkflowEditorMeta } from '@/api/aiWorkflowEditor'
import { getAiWorkflowDetail } from '@/api/aiWorkflowRegistry'
import { toFlowGraph } from './graphMapping'
import type { ValidationIssue } from './useGraphValidation'
import type { AiWorkflowDefinition, AiWorkflowEditorMeta } from '@/types'

/**
 * 编辑器加载态（E2 拆分：WorkflowEditor 保持 ≤300 行）
 * 打开顺序：元数据 + 版本详情 + 草稿并发拉取；有草稿用草稿，否则回退当前生效版本，再否则骨架。
 */
export function useWorkflowEditorState(getIdOrKey: () => string) {
  const loading = ref(false)
  const meta = ref<AiWorkflowEditorMeta | null>(null)
  const workflowKey = ref('')
  const workflowName = ref('')
  const draftVersionNo = ref<number | null>(null)
  const currentVersionNo = ref<number | null>(null)
  // 图数据整体替换而非原地改，用 shallowRef 避免 Vue 深层 UnwrapRef 推导（FlowNode 泛型很深）
  const nodes = shallowRef<FlowNode[]>([])
  const edges = shallowRef<FlowEdge[]>([])
  const dirty = ref(false)
  // 校验问题带 nodeKey，画布上可点击定位
  const validationIssues = ref<ValidationIssue[]>([])
  const selectedKey = ref('')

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
    const idOrKey = String(getIdOrKey() ?? '').trim()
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
      validationIssues.value = []
      selectedKey.value = ''
    } catch (e: any) {
      ElMessage.error(e?.message || '加载工作流失败')
    } finally {
      loading.value = false
    }
  }

  return {
    loading, meta, workflowKey, workflowName, draftVersionNo, currentVersionNo,
    nodes, edges, dirty, validationIssues, selectedKey, load,
  }
}
