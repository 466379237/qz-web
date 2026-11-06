import { computed, ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { getAiWorkflowDraft, getAiWorkflowEditorMeta } from '@/api/aiWorkflowEditor'
import { getAiWorkflowDetail } from '@/api/aiWorkflowRegistry'
import { toDefinition, toFlowGraph } from './graphMapping'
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
  // dirty 由「当前图签名 ≠ 上次保存签名」实时算出：撤销回到已保存状态时会自动变回 false
  const savedSignature = ref('')
  const ready = ref(false)
  const dirty = computed(() => ready.value && graphSignature() !== savedSignature.value)
  // 线上生效版本定义：仅 current_version_id 非空时才有，发布前对比用
  const publishedDefinition = shallowRef<AiWorkflowDefinition | null>(null)
  // 校验问题带 nodeKey，画布上可点击定位
  const validationIssues = ref<ValidationIssue[]>([])
  const selectedKey = ref('')

  /** 图的稳定签名（与保存/加载同一套序列化口径，坐标与 seq 也参与） */
  function graphSignature(): string {
    return JSON.stringify(toDefinition(nodes.value, edges.value))
  }

  /** 保存成功 / 加载完成后调用：把当前图设为新的「已保存」基准 */
  function markSaved() {
    savedSignature.value = graphSignature()
    ready.value = true
  }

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
      // 只有 current_version_id 存在时才能拿到「线上生效版本」；否则 selectedVersion 可能回退到草稿
      publishedDefinition.value = workflow.currentVersionId != null
        ? {
            nodes: (detailRes.data.nodes ?? []) as unknown as AiWorkflowDefinition['nodes'],
            edges: (detailRes.data.edges ?? []) as unknown as AiWorkflowDefinition['edges'],
          }
        : null

      const definition: AiWorkflowDefinition = draftRes.data.draft?.definition
        ?? (detailRes.data.selectedVersion
          ? { nodes: detailRes.data.nodes as any, edges: detailRes.data.edges as any }
          : skeletonDefinition())
      const graph = toFlowGraph(definition)
      nodes.value = graph.nodes
      edges.value = graph.edges
      markSaved()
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
    nodes, edges, dirty, publishedDefinition, validationIssues, selectedKey,
    markSaved, load,
  }
}
