import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { publishAiWorkflow } from '@/api/aiWorkflowEditor'
import { toFriendlyMessage } from '@/utils/errorMessage'

/**
 * 发布动作（E2）
 *
 * 为什么单独抽 composable：发布涉及「有未保存改动拦截 + 二次确认 + 成功后刷新编辑态」，
 * 放在 WorkflowEditor 里会把组件撑过 300 行；发布只认已保存草稿，不拿画布内存态直接发。
 */
export function useWorkflowPublish(options: {
  getWorkflowKey: () => string
  getDraftVersionNo: () => number | null
  getCurrentVersionNo: () => number | null
  getDraftNodeCount: () => number
  isDirty: () => boolean
  onSuccess: () => Promise<void> | void
}) {
  const publishing = ref(false)

  async function handlePublish() {
    const draftVersionNo = options.getDraftVersionNo()
    if (draftVersionNo == null) {
      ElMessage.warning('没有可发布的草稿，请先保存草稿')
      return
    }
    if (options.isDirty()) {
      ElMessage.warning('有未保存改动，请先保存草稿再发布（发布只会发布已保存的草稿）')
      return
    }
    const currentVersionNo = options.getCurrentVersionNo()
    const nodeCount = options.getDraftNodeCount()
    const switchText = currentVersionNo == null
      ? '当前没有线上版本，首次发布后线上会切到该版本'
      : `当前线上 v${currentVersionNo} 将降级为历史版本`
    try {
      await ElMessageBox.confirm(
        `将把草稿 v${draftVersionNo}（${nodeCount} 个节点）发布为线上版本；${switchText}。` +
        '发布只切换线上生效版本，不会打开灰度开关。是否继续？',
        '确认发布',
        { type: 'warning', confirmButtonText: '确认发布', cancelButtonText: '取消' },
      )
    } catch {
      return
    }

    publishing.value = true
    try {
      const res = await publishAiWorkflow(options.getWorkflowKey())
      const data = res.data
      ElMessage.success(
        `已发布 v${data.publishedVersionNo}（${data.nodeCount} 个节点）；` +
        `enabled=${data.enabled ? 'true' : 'false'}（发布不等于打开灰度）`,
      )
      await options.onSuccess()
    } catch (e: any) {
      // 带响应的错误（含 403）由 request 拦截器给出人话提示，这里只兜底非响应异常
      if (!e?.response) ElMessage.error(toFriendlyMessage(e, '发布失败'))
    } finally {
      publishing.value = false
    }
  }

  return { publishing, handlePublish }
}
