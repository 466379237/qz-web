import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { previewDoTChat, previewDoTChatBatch } from '@/api/doT'
import { useChatStore } from '@/stores/chat'
import type {
  DoTChatBatchPreviewResult,
  DoTChatBatchCreateResult,
  DoTChatCandidate,
  DoTChatDraft,
  DoTChatMissing,
  DoTChatPreviewResult,
  DoTRecordDetail,
} from '@/types/doT'

/**
 * 做T 确认卡片适配器
 *
 * 工作流模式后，解析/追问/预览都由后端 `dot_register_v1` 完成；
 * 前端只负责：
 *   1) 把 confirm 事件里的 summary 灌进卡片；
 *   2) 用户改价改量时调 /do-t/chat/preview 重算（与落库同一算价内核）；
 *   3) 确认时提交最终草稿，由后端工作流写节点落库。
 */
export type DoTChatCardState =
  | 'idle'
  | 'missing'
  | 'previewing'
  | 'ready'
  | 'confirming'
  | 'done'
  | 'cancelled'

export function useDoTChat() {
  const store = useChatStore()

  const localDraftRef = ref<DoTChatDraft | null>(null)
  const recordsRef = ref<DoTChatDraft[]>([])
  const previewRef = ref<DoTChatPreviewResult | null>(null)
  const batchPreviewRef = ref<DoTChatBatchPreviewResult | null>(null)
  const recordedRef = ref<DoTRecordDetail | null>(null)
  const batchResultRef = ref<DoTChatBatchCreateResult | null>(null)
  const busyRef = ref(false)
  const stateOverrideRef = ref<'idle' | 'ready' | 'previewing' | 'confirming' | 'done' | 'cancelled'>('idle')

  const confirmation = computed(() => store.confirmationRef)
  const summary = computed<any>(() => confirmation.value?.summary ?? null)
  const limitRef = computed(() => Number(summary.value?.limit ?? 10) || 10)
  const draftRef = computed(() => localDraftRef.value)
  const missingRef = computed<DoTChatMissing | null>(() => summary.value?.missing ?? null)
  const candidatesRef = computed<DoTChatCandidate[]>(() => {
    const list = summary.value?.candidates
    return Array.isArray(list) ? list : []
  })
  const sourceTextRef = computed(() => String(summary.value?.text ?? ''))
  const isBatchRef = computed(() => recordsRef.value.length > 1)
  const overLimitRef = computed(() => recordsRef.value.length > limitRef.value)
  const cardStateRef = computed<DoTChatCardState>(() => {
    if (!confirmation.value) return 'idle'
    // 通用确认（非做T）由 ChatWidget 的通用卡片承载，这里只接做T
    if (confirmation.value.workflowKey !== 'dot_register_v1') return 'idle'
    return stateOverrideRef.value
  })

  /** confirm 事件到达：把后端 summary 灌进卡片 */
  function syncFromConfirmation() {
    const data = confirmation.value?.workflowKey === 'dot_register_v1' ? summary.value : null
    if (!data) {
      localDraftRef.value = null
      recordsRef.value = []
      previewRef.value = null
      batchPreviewRef.value = null
      recordedRef.value = null
      batchResultRef.value = null
      stateOverrideRef.value = 'idle'
      return
    }
    const records = Array.isArray(data.records) ? data.records : (data.draft ? [data.draft] : [])
    recordsRef.value = records
    localDraftRef.value = data.draft ?? records[0] ?? null
    previewRef.value = data.preview ?? null
    batchPreviewRef.value = data.batchPreview ?? null
    recordedRef.value = null
    batchResultRef.value = null
    stateOverrideRef.value = 'ready'
  }

  // 只按 approvalId 变化同步，避免确认成功后状态被重置回 ready
  watch(() => confirmation.value?.approvalId ?? null, () => syncFromConfirmation(), { immediate: true })

  /** 改价改量后重新算价（只读接口，不落库） */
  async function runPreview() {
    const records = recordsRef.value
    if (!records.length) return
    stateOverrideRef.value = 'previewing'
    busyRef.value = true
    try {
      if (records.length > 1) {
        const res = await previewDoTChatBatch(records)
        batchPreviewRef.value = res.code === 0 && res.data
          ? res.data
          : { feasible: false, reason: res.message || '预览失败', items: [] }
      } else {
        const res = await previewDoTChat(records[0])
        previewRef.value = res.code === 0 && res.data
          ? res.data
          : { feasible: false, reason: res.message || '预览失败' }
      }
      stateOverrideRef.value = 'ready'
    } catch (error: any) {
      const message = error?.message || '预览失败，请稍后重试'
      if (records.length > 1) batchPreviewRef.value = { feasible: false, reason: message, items: [] }
      else previewRef.value = { feasible: false, reason: message }
      stateOverrideRef.value = 'ready'
    } finally {
      busyRef.value = false
    }
  }

  function updateDraft(patch: Partial<DoTChatDraft>) {
    updateRecordAt(0, patch)
  }

  function updateRecordAt(index: number, patch: Partial<DoTChatDraft>) {
    const list = recordsRef.value.slice()
    if (!list[index]) return
    list[index] = { ...list[index], ...patch }
    recordsRef.value = list
    if (index === 0) localDraftRef.value = list[0]
  }

  function removeRecordAt(index: number) {
    if (recordsRef.value.length <= 1) return
    recordsRef.value = recordsRef.value.filter((_, i) => i !== index)
    localDraftRef.value = recordsRef.value[0] ?? null
    batchPreviewRef.value = null
  }

  /** 确认：提交最终草稿，后端工作流写节点落库 */
  async function confirmRecord() {
    const records = recordsRef.value
    if (!records.length || overLimitRef.value) {
      ElMessage.warning(overLimitRef.value ? `一次最多登记 ${limitRef.value} 笔` : '信息还没补全，无法登记')
      return
    }
    stateOverrideRef.value = 'confirming'
    busyRef.value = true
    try {
      const payload = records.length > 1 ? { records } : { draft: records[0] }
      const res = await store.confirmAction('approve', payload)
      const output: any = res.data?.output ?? {}
      if (records.length > 1) {
        batchResultRef.value = output?.batch ?? output
      } else {
        recordedRef.value = output?.record ?? output
      }
      stateOverrideRef.value = 'done'
      ElMessage.success(res.data?.content || '已登记')
    } catch (error: any) {
      ElMessage.error(error?.message || '登记失败')
      stateOverrideRef.value = 'ready'
    } finally {
      busyRef.value = false
    }
  }

  /** 取消：不落库 */
  async function cancelCard() {
    busyRef.value = true
    try {
      await store.confirmAction('reject')
      stateOverrideRef.value = 'cancelled'
    } catch (error: any) {
      ElMessage.error(error?.message || '取消失败')
    } finally {
      busyRef.value = false
    }
  }

  function dismissCard() {
    store.clearConfirmation()
  }

  /** 歧义候选已由后端解析处理；保留空实现兼容卡片事件 */
  function pickCandidate(_candidate: DoTChatCandidate) {
    /* no-op */
  }

  return {
    cardStateRef,
    recordsRef,
    draftRef,
    missingRef,
    candidatesRef,
    previewRef,
    batchPreviewRef,
    recordedRef,
    batchResultRef,
    sourceTextRef,
    limitRef,
    isBatchRef,
    overLimitRef,
    busyRef,
    confirmRecord,
    cancelCard,
    dismissCard,
    runPreview,
    pickCandidate,
    updateDraft,
    updateRecordAt,
    removeRecordAt,
  }
}
