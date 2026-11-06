/**
 * 编辑器写操作（校验 / 保存草稿 / 自动整理 / 返回）
 * 从 WorkflowEditor 抽出，保证组件 ≤300 行。
 */
import { ref } from 'vue'
import type { Ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { saveAiWorkflowDraft } from '@/api/aiWorkflowEditor'
import { toFriendlyMessage } from '@/utils/errorMessage'
import { toDefinition } from './graphMapping'
import { validateGraph } from './useGraphValidation'
import type { ValidationIssue } from './useGraphValidation'
import type { AiWorkflowEditorMeta } from '@/types'

export function useEditorWorkflowOps(options: {
  getWorkflowKey: () => string
  getMeta: () => AiWorkflowEditorMeta | null
  getNodes: () => FlowNode[]
  getEdges: () => FlowEdge[]
  setDraftVersionNo: (versionNo: number) => void
  validationIssues: Ref<ValidationIssue[]>
  /** 保存成功：把当前图设为新的「已保存」基准（dirty 由签名对比自动回算） */
  markSaved: () => void
  autoLayout: () => boolean
  fitAll: () => void
  goBack: () => void
}) {
  const saving = ref(false)

  /** 保存前先跑前端全量校验：单出边/成环/必填/config 白名单 */
  function runValidation(): boolean {
    const result = validateGraph(options.getNodes(), options.getEdges(), options.getMeta())
    options.validationIssues.value = result.issues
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
      const res = await saveAiWorkflowDraft(options.getWorkflowKey(), {
        definition: toDefinition(options.getNodes(), options.getEdges()),
        remark: 'U1 画布保存',
      })
      options.setDraftVersionNo(res.data.versionNo)
      options.markSaved()
      ElMessage.success(`草稿已保存 v${res.data.versionNo}（节点 ${res.data.nodeCount} / 边 ${res.data.edgeCount}），线上不受影响`)
    } catch (error: any) {
      // 带响应的错误（含 403）已由 request 拦截器给出人话提示，这里只兜底非响应异常，避免同一错误弹两次
      if (!error?.response) ElMessage.error(toFriendlyMessage(error, '保存草稿失败'))
    } finally {
      saving.value = false
    }
  }

  /** 自动整理只重排坐标，链路（edges/seq）不变 */
  function handleAutoLayout() {
    if (!options.autoLayout()) {
      ElMessage.warning('画布为空，无需整理')
      return
    }
    options.fitAll()
    ElMessage.success('已按链路重新整理布局（未改动任何连线）')
  }

  function handleBack() {
    options.goBack()
  }

  return { saving, runValidation, handleSaveDraft, handleAutoLayout, handleBack }
}
