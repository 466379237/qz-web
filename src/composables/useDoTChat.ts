import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import {
  parseDoTChat,
  previewDoTChat,
  resolveDoTChatCandidate,
  createDoTRecord,
} from '@/api/doT'
import { doTErrorMessage } from '@/utils/doT'
import type {
  DoTChatCandidate,
  DoTChatDraft,
  DoTChatMissing,
  DoTChatPreviewResult,
  DoTRecordDetail,
} from '@/types/doT'

/**
 * 做T 聊天登记状态机（P1）
 *
 * 流程：用户消息 → parse（意图+抽参+标的）→
 *   未命中 → 返回 false，聊天面板照常走 SSE；
 *   缺参/歧义 → 卡片追问（一次只问一个；歧义给候选 chip）；
 *   完整 → preview（同一算价内核，不落库）→ 用户确认 → POST /do-t/records（source=CHAT）→ 已记录态；
 *   取消 → 不落库。
 *
 * 为什么放 composable：ChatWidget 只做接线，卡片状态流转与接口调用都在这里，便于复用与回归。
 */

/** 卡片状态：idle=无卡片 */
export type DoTChatCardState =
  | 'idle' // 无卡片
  | 'missing' // 缺参/歧义，等待用户补充
  | 'previewing' // 算价中
  | 'ready' // 预览完成，等待确认（含不可行：显示原因，可改后重算）
  | 'confirming' // 落库中
  | 'done' // 已记录
  | 'cancelled' // 已取消

/** 草稿空模板（解析失败兜底用；缺失项 null） */
function emptyDraft(): DoTChatDraft {
  return {
    direction: null,
    stockCode: '',
    stockName: '',
    openPrice: null,
    openQty: null,
    openTime: null,
    targetMode: 'RATE',
    targetRate: 0.005,
    availableCash: null,
  }
}

export function useDoTChat() {
  const cardStateRef = ref<DoTChatCardState>('idle')
  /** 进行中的草稿（卡片可编辑价格/数量/时间后重算） */
  const draftRef = ref<DoTChatDraft | null>(null)
  const missingRef = ref<DoTChatMissing | null>(null)
  const candidatesRef = ref<DoTChatCandidate[]>([])
  /** 预览结果（含 feasible=false 的拒绝原因） */
  const previewRef = ref<DoTChatPreviewResult | null>(null)
  /** 确认落库后的记录摘要（已记录态展示） */
  const recordedRef = ref<DoTRecordDetail | null>(null)
  /** 触发本次流程的原文（卡片顶部展示） */
  const sourceTextRef = ref('')
  const busyRef = ref(false)
  /** 追问轮数上限：超过就让用户去表单登记，避免无限循环 */
  const missedRoundsRef = ref(0)
  const MAX_MISS_ROUNDS = 3

  const hasCardRef = computed(() => cardStateRef.value !== 'idle')

  /** 重置整个流程（新消息进来或关闭面板时调用） */
  function reset() {
    cardStateRef.value = 'idle'
    draftRef.value = null
    missingRef.value = null
    candidatesRef.value = []
    previewRef.value = null
    recordedRef.value = null
    sourceTextRef.value = ''
    busyRef.value = false
    missedRoundsRef.value = 0
  }

  /** 跑一次预览（草稿完整才可确认） */
  async function runPreview() {
    if (!draftRef.value) return
    cardStateRef.value = 'previewing'
    previewRef.value = null
    busyRef.value = true
    try {
      const res = await previewDoTChat(draftRef.value)
      if (res.code !== 0 || !res.data) {
        previewRef.value = { feasible: false, reason: res.message || '预览失败' }
      } else {
        previewRef.value = res.data
        // 后端预览时对缺失的成交时间补了「当前时间」并参与算价；
        // 回写草稿保证确认落库用同一时间，卡片读数与最终记录才能逐位一致
        if (res.data.openTime && draftRef.value && !draftRef.value.openTime) {
          draftRef.value = { ...draftRef.value, openTime: res.data.openTime }
        }
      }
      cardStateRef.value = 'ready'
    } catch (e: any) {
      previewRef.value = { feasible: false, reason: e?.message || '预览失败，请稍后重试' }
      cardStateRef.value = 'ready'
    } finally {
      busyRef.value = false
    }
  }

  /** 处理解析返回：缺参/歧义追问 或 直接预览 */
  async function absorbParse(data: { draft: DoTChatDraft | null; missing: DoTChatMissing | null; candidates: DoTChatCandidate[] }) {
    draftRef.value = data.draft
    missingRef.value = data.missing
    candidatesRef.value = data.candidates || []
    if (data.missing) {
      missedRoundsRef.value += 1
      if (missedRoundsRef.value > MAX_MISS_ROUNDS) {
        missingRef.value = {
          field: 'stock',
          question: '补全有点久了，建议到「做T记录」页用表单登记，信息更全',
        }
      }
      cardStateRef.value = 'missing'
      return
    }
    await runPreview()
  }

  /**
   * 每条用户消息先进这里分流。
   * @returns true = 命中做T 流程（卡片接管，聊天面板不再走 SSE）
   */
  async function handleMessage(text: string): Promise<boolean> {
    if (!text.trim()) return false
    // 有进行中的卡片时，新消息也先尝试合并进当前草稿（如回答「600股」）
    const withDraft = draftRef.value && cardStateRef.value !== 'done' && cardStateRef.value !== 'cancelled'
    busyRef.value = true
    try {
      const res = await parseDoTChat(text, withDraft ? draftRef.value : null)
      if (res.code !== 0 || !res.data) return false // 解析异常不拦聊天
      if (!res.data.matched) return false
      sourceTextRef.value = text
      recordedRef.value = null
      missedRoundsRef.value = 0
      await absorbParse(res.data)
      return true
    } catch {
      return false // 网络/服务异常：退回普通聊天，不让做T 分流挡住对话
    } finally {
      busyRef.value = false
    }
  }

  /** 点选歧义候选（绑定到草稿后继续追问链） */
  async function pickCandidate(candidate: DoTChatCandidate) {
    if (!draftRef.value || busyRef.value) return
    busyRef.value = true
    try {
      const res = await resolveDoTChatCandidate(candidate, draftRef.value)
      if (res.code === 0 && res.data) {
        await absorbParse(res.data)
      } else {
        ElMessage.warning(doTErrorMessage(Number(res?.code ?? 5000), res?.message || '候选切换失败'))
      }
    } catch (e: any) {
      ElMessage.error(e?.message || '候选切换失败')
    } finally {
      busyRef.value = false
    }
  }

  /** 用户在输入框里回答追问（如「600股」「12.26」）：并入当前草稿继续 */
  async function answerMissing(text: string) {
    if (!draftRef.value || busyRef.value) return
    busyRef.value = true
    try {
      const res = await parseDoTChat(text, draftRef.value)
      if (res.code === 0 && res.data) {
        await absorbParse(res.data)
      } else {
        ElMessage.warning(doTErrorMessage(Number(res?.code ?? 5000), res?.message || '解析失败'))
      }
    } catch (e: any) {
      ElMessage.error(e?.message || '解析失败')
    } finally {
      busyRef.value = false
    }
  }

  /** 卡片上直接改价格/数量/时间后重算 */
  function updateDraft(patch: Partial<DoTChatDraft>) {
    if (!draftRef.value) return
    draftRef.value = { ...draftRef.value, ...patch }
    missingRef.value = null
    candidatesRef.value = []
  }

  /** 确认记录：走与表单同一接口、同一算价；后端幂等防重复 */
  async function confirmRecord() {
    const draft = draftRef.value
    if (!draft?.stockCode || !draft.direction || !draft.openPrice || !draft.openQty) {
      ElMessage.warning('信息还没补全，无法登记')
      return
    }
    cardStateRef.value = 'confirming'
    busyRef.value = true
    try {
      const res = await createDoTRecord({
        direction: draft.direction,
        stockCode: draft.stockCode,
        stockName: draft.stockName || undefined,
        openPrice: draft.openPrice,
        openQty: draft.openQty,
        openTime: draft.openTime || undefined,
        targetMode: draft.targetMode,
        targetRate: draft.targetMode === 'RATE' ? (draft.targetRate ?? 0.005) : undefined,
        targetAmount: draft.targetMode === 'AMOUNT' ? 0 : undefined,
        source: 'CHAT',
        note: `聊天登记：${sourceTextRef.value.slice(0, 60)}`,
      })
      if (res.code !== 0 || !res.data) {
        ElMessage.error(doTErrorMessage(Number(res?.code ?? 5000), res?.message || '登记失败'))
        cardStateRef.value = 'ready'
        return
      }
      recordedRef.value = res.data
      if (res.data.duplicated) ElMessage.success('该记录已存在，未重复登记')
      else ElMessage.success('做T 记录已登记')
      cardStateRef.value = 'done'
    } catch (e: any) {
      ElMessage.error(e?.message || '登记失败')
      cardStateRef.value = 'ready'
    } finally {
      busyRef.value = false
    }
  }

  /** 取消：不落库 */
  function cancelCard() {
    cardStateRef.value = 'cancelled'
  }

  /** 已记录/已取消后关闭卡片 */
  function dismissCard() {
    reset()
  }

  return {
    // 状态
    cardStateRef,
    hasCardRef,
    draftRef,
    missingRef,
    candidatesRef,
    previewRef,
    recordedRef,
    sourceTextRef,
    busyRef,
    // 动作
    handleMessage,
    pickCandidate,
    answerMissing,
    updateDraft,
    confirmRecord,
    cancelCard,
    dismissCard,
    reset,
    runPreview,
  }
}
