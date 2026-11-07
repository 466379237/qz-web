/**
 * 编辑器诊断（U2）：草稿试运行 validate_only / live
 *
 * 设计要点：
 *   1) 两种模式分开：validate_only 只校验（不调模型、不建 run），live 真跑且必须二次确认；
 *   2) 试运行前先跑一次 validate_only —— 校验不过就不花钱，确认弹窗里也能给出「预计调用次数」；
 *   3) 后端业务错误是 HTTP 200 + code != 0，这里显式判断，配额错误走人话文案；
 *   4) 校验错误按已知 nodeKey / edgeKey 在文案里定位，复用画布「点击定位」交互。
 */
import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { trialRunAiWorkflow } from '@/api/aiWorkflowEditor'
import { getAiWorkflowRunDetail } from '@/api/aiWorkflowRegistry'
import { toFriendlyMessage } from '@/utils/errorMessage'
import type {
  AiWorkflowDefinition,
  AiWorkflowDiagnosticsError,
  AiWorkflowStepItem,
  AiWorkflowTrialLiveResult,
  AiWorkflowTrialRunResult,
  AiWorkflowTrialValidateResult,
} from '@/types'
import type { ValidationIssue } from './useGraphValidation'
import { formatBusinessError, parseDiagnosticsMessage } from './diagnosticsErrors'

export function useEditorDiagnostics(options: {
  getWorkflowKey: () => string
  /** 当前画布内容（含未保存改动），作为 definition 显式传给后端 */
  getDefinition: () => AiWorkflowDefinition
  validationIssues: Ref<ValidationIssue[]>
}) {
  const validating = ref(false)
  const trialRunning = ref(false)
  const result = ref<AiWorkflowTrialRunResult | null>(null)
  const resultVisible = ref(false)
  /** 试运行前的只校验结果：确认弹窗展示预计调用次数与上限 */
  const precheck = ref<AiWorkflowTrialValidateResult | null>(null)
  const confirmVisible = ref(false)
  /** live 试运行的节点级轨迹（outcome 只有汇总，节点明细来自 run 详情） */
  const trialSteps = ref<AiWorkflowStepItem[]>([])
  const stepsLoading = ref(false)

  /** 当前结果里的错误 → 可点击定位的 issue（校验失败与试运行失败共用） */
  const resultIssues = computed<ValidationIssue[]>(() => {
    const errors = result.value && result.value.mode === 'validate_only'
      ? result.value.errors
      : []
    return locateErrors(errors)
  })

  /**
   * 后端错误只带文案（无 nodeKey），按「边 key 优先、节点 key 其次」在文案里找已知标识：
   * 后端定义校验的文案统一是「节点 xxx ...」，因此能稳定命中；命不中就只展示文案，不瞎指。
   */
  function locateErrors(errors: AiWorkflowDiagnosticsError[]): ValidationIssue[] {
    if (!errors.length) return []
    const definition = options.getDefinition()
    const edgeKeys = definition.edges
      .map((edge) => String(edge.edgeKey || `${edge.from}->${edge.to}`))
      .sort((a, b) => b.length - a.length)
    const nodeKeys = definition.nodes
      .map((node) => node.nodeKey)
      .sort((a, b) => b.length - a.length)

    return errors.map((error) => {
      const parsed = parseDiagnosticsMessage(error.message, error.errorCode)
      const message = parsed.label
        ? `${parsed.label}：${parsed.detail}`
        : parsed.detail || error.message
      const raw = error.message || ''
      const edgeKey = edgeKeys.find((key) => key && raw.includes(key))
      if (edgeKey) {
        return { message, edgeKey, nodeKey: edgeKey.split('->')[0] }
      }
      const nodeKey = nodeKeys.find((key) => key && raw.includes(key))
      return nodeKey ? { message, nodeKey } : { message }
    })
  }

  /** 只校验一次（不花钱）；返回 null 表示请求本身失败，调用方不再继续 */
  async function requestValidate(): Promise<AiWorkflowTrialValidateResult | null> {
    validating.value = true
    try {
      const res = await trialRunAiWorkflow(options.getWorkflowKey(), {
        mode: 'validate_only',
        definition: options.getDefinition(),
      })
      if (res.code !== 0 || !res.data) {
        ElMessage.error(formatBusinessError(res))
        return null
      }
      return res.data as AiWorkflowTrialValidateResult
    } catch (error: any) {
      // 带响应的错误（HTTP 层）已由 request 拦截器提示，避免弹两次
      if (!error?.response) ElMessage.error(toFriendlyMessage(error, '校验失败'))
      return null
    } finally {
      validating.value = false
    }
  }

  /** 工具栏「校验」：服务端 validate_only，失败项落在画布下方列表并可点击定位 */
  async function handleValidate() {
    const data = await requestValidate()
    if (!data) return
    options.validationIssues.value = locateErrors(data.errors)
    result.value = data
    resultVisible.value = true
    if (data.valid) ElMessage.success('校验通过（未调用模型）')
    else ElMessage.error(`校验未通过：${data.errors.length} 项问题，可在结果里点击定位`)
  }

  /** 工具栏「试运行」：先校验，通过后才弹确认框（绝不点一下就真实花钱） */
  async function handleTrialRun() {
    const data = await requestValidate()
    if (!data) return
    options.validationIssues.value = locateErrors(data.errors)
    if (!data.valid) {
      result.value = data
      resultVisible.value = true
      ElMessage.error('校验未通过，未发起真实调用')
      return
    }
    precheck.value = data
    confirmVisible.value = true
  }

  /** 确认弹窗点「确认试运行」：mode=live，真实调用模型 */
  async function confirmTrialRun() {
    confirmVisible.value = false
    trialRunning.value = true
    trialSteps.value = []
    try {
      const res = await trialRunAiWorkflow(options.getWorkflowKey(), {
        mode: 'live',
        definition: options.getDefinition(),
      })
      if (res.code !== 0 || !res.data) {
        // 配额等业务错误：给出可读文案，不显示成未知错误
        ElMessage.error(formatBusinessError(res))
        return
      }
      const data = res.data as AiWorkflowTrialLiveResult
      result.value = data
      resultVisible.value = true
      if (data.outcome.status === 'SUCCESS') {
        ElMessage.success(`试运行完成：${data.outcome.runNo}（LLM 调用 ${data.outcome.llmCalls} 次）`)
      } else {
        ElMessage.warning(`试运行结束：${data.outcome.status}${data.outcome.errorMessage ? `，${data.outcome.errorMessage}` : ''}`)
      }
      void loadTrialSteps(data.outcome.runId)
    } catch (error: any) {
      if (!error?.response) ElMessage.error(toFriendlyMessage(error, '试运行失败'))
    } finally {
      trialRunning.value = false
    }
  }

  /** 节点级明细：run 详情只返回瘦投影，完整输入输出在行展开时按需拉取 */
  async function loadTrialSteps(runId: number) {
    if (!runId) return
    stepsLoading.value = true
    try {
      const res = await getAiWorkflowRunDetail(runId)
      trialSteps.value = res.data?.steps ?? []
    } catch {
      // 轨迹拉取失败不影响 outcome 汇总展示
      trialSteps.value = []
    } finally {
      stepsLoading.value = false
    }
  }

  return {
    validating, trialRunning, result, resultVisible, resultIssues,
    precheck, confirmVisible, trialSteps, stepsLoading,
    handleValidate, handleTrialRun, confirmTrialRun,
  }
}
