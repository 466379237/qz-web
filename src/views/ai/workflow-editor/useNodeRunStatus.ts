import { ref, watch } from 'vue'
import { getAiWorkflowRunDetail } from '@/api/aiWorkflowRegistry'
import type { AiWorkflowStepItem } from '@/types'

/**
 * 运行角标数据源
 *
 * 可选降级：只有当路由带 ?runId=xxx 时才请求 run 详情并生成角标；
 * 普通编辑（没有 runId）不发请求、不显示任何角标。
 */
export function useNodeRunStatus(getRunId: () => number | null) {
  const steps = ref<AiWorkflowStepItem[]>([])
  const loading = ref(false)
  const error = ref('')
  let requestToken = 0

  async function reload() {
    const runId = getRunId()
    const token = ++requestToken
    if (!runId) {
      steps.value = []
      error.value = ''
      loading.value = false
      return
    }
    loading.value = true
    error.value = ''
    try {
      const res = await getAiWorkflowRunDetail(runId)
      // 快速切换 runId 时丢弃过期响应
      if (token !== requestToken) return
      steps.value = res.data?.steps ?? []
    } catch (err) {
      if (token !== requestToken) return
      steps.value = []
      error.value = err instanceof Error ? err.message : '运行记录加载失败'
    } finally {
      if (token === requestToken) loading.value = false
    }
  }

  watch(getRunId, reload, { immediate: true })

  return { steps, loading, error, reload }
}
