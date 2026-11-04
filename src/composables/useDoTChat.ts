import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import {
  parseDoTChat,
  previewDoTChat,
  previewDoTChatBatch,
  resolveDoTChatCandidate,
  createDoTRecord,
  createDoTRecordsBatch,
} from '@/api/doT'
import { doTErrorMessage } from '@/utils/doT'
import type {
  DoTChatBatchPreviewResult,
  DoTChatBatchCreateResult,
  DoTChatCandidate,
  DoTChatDraft,
  DoTChatMissing,
  DoTChatParseResult,
  DoTChatPreviewResult,
  DoTRecordDetail,
} from '@/types/doT'

/**
 * 做T 聊天登记状态机（P1 + 一句话多笔）
 *
 * 流程：用户消息 → parse（意图+抽参+标的）→
 *   未命中 → 返回 false，聊天面板照常走 SSE；
 *   缺参/歧义 → 卡片追问（一次只问一个；歧义给候选 chip）；
 *   完整 → preview（同一算价内核，不落库）→ 用户确认 →
 *     单笔：POST /do-t/records（source=CHAT）
 *     多笔：POST /do-t/records/batch（整批一个事务，逐笔独立幂等键）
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
  /** 全部草稿（单笔时长度为 1；批量时每笔一份，卡片可逐行编辑/删除） */
  const recordsRef = ref<DoTChatDraft[]>([])
  /** 首笔草稿（单笔卡片沿用原结构） */
  const draftRef = ref<DoTChatDraft | null>(null)
  const missingRef = ref<DoTChatMissing | null>(null)
  const candidatesRef = ref<DoTChatCandidate[]>([])
  /** 单笔预览结果（含 feasible=false 的拒绝原因） */
  const previewRef = ref<DoTChatPreviewResult | null>(null)
  /** 批量预览结果（逐笔可行性与合计） */
  const batchPreviewRef = ref<DoTChatBatchPreviewResult | null>(null)
  /** 单笔确认落库后的记录摘要（已记录态展示） */
  const recordedRef = ref<DoTRecordDetail | null>(null)
  /** 批量确认后的结果（已登记 N 笔） */
  const batchResultRef = ref<DoTChatBatchCreateResult | null>(null)
  /** 触发本次流程的原文（卡片顶部展示） */
  const sourceTextRef = ref('')
  const busyRef = ref(false)
  /** 单次批量上限（解析返回，默认 10） */
  const limitRef = ref(10)
  /** 文本声明的笔数（「做了3笔」），用于卡片提示 */
  const declaredCountRef = ref<number | null>(null)
  /** 追问轮数上限：超过就让用户去表单登记，避免无限循环 */
  const missedRoundsRef = ref(0)
  const MAX_MISS_ROUNDS = 3

  const hasCardRef = computed(() => cardStateRef.value !== 'idle')
  /** 是否多笔形态（卡片切换成批量表格） */
  const isBatchRef = computed(() => recordsRef.value.length > 1)
  /** 行数超上限（不允许确认，需明确提示） */
  const overLimitRef = computed(() => recordsRef.value.length > limitRef.value)
  /** 批量是否全部可行（任一行不可行即禁止确认） */
  const batchFeasibleRef = computed(() => {
    const preview = batchPreviewRef.value
    if (!preview || overLimitRef.value) return false
    const items = preview.items || []
    return items.length === recordsRef.value.length && items.every((item) => item.feasible)
  })

  /** 重置整个流程（新消息进来或关闭面板时调用） */
  function reset() {
    cardStateRef.value = 'idle'
    recordsRef.value = []
    draftRef.value = null
    missingRef.value = null
    candidatesRef.value = []
    previewRef.value = null
    batchPreviewRef.value = null
    recordedRef.value = null
    batchResultRef.value = null
    sourceTextRef.value = ''
    busyRef.value = false
    limitRef.value = 10
    declaredCountRef.value = null
    missedRoundsRef.value = 0
  }

  /** 跑一次预览（单笔沿用原接口；多笔走批量接口，逐笔同一算价内核） */
  async function runPreview() {
    const records = recordsRef.value
    if (!records.length) return
    cardStateRef.value = 'previewing'
    previewRef.value = null
    batchPreviewRef.value = null
    busyRef.value = true
    try {
      if (records.length > 1) {
        const res = await previewDoTChatBatch(records)
        if (res.code !== 0 || !res.data) {
          batchPreviewRef.value = {
            feasible: false,
            code: res.code,
            reason: res.message || '预览失败',
            items: [],
          }
        } else {
          batchPreviewRef.value = res.data
          // 后端对缺失的成交时间补了「当前时间」并参与算价；
          // 回写草稿保证确认落库用同一时间，卡片读数与最终记录才能逐位一致
          const items = res.data.items || []
          recordsRef.value = records.map((record, index) => {
            const openTime = items[index]?.openTime
            return openTime && !record.openTime ? { ...record, openTime } : record
          })
          draftRef.value = recordsRef.value[0] ?? null
        }
      } else {
        const res = await previewDoTChat(records[0])
        if (res.code !== 0 || !res.data) {
          previewRef.value = { feasible: false, reason: res.message || '预览失败' }
        } else {
          previewRef.value = res.data
          if (res.data.openTime && !recordsRef.value[0].openTime) {
            recordsRef.value = [{ ...recordsRef.value[0], openTime: res.data.openTime }]
            draftRef.value = recordsRef.value[0]
          }
        }
      }
      cardStateRef.value = 'ready'
    } catch (e: any) {
      if (recordsRef.value.length > 1) {
        batchPreviewRef.value = { feasible: false, reason: e?.message || '预览失败，请稍后重试', items: [] }
      } else {
        previewRef.value = { feasible: false, reason: e?.message || '预览失败，请稍后重试' }
      }
      cardStateRef.value = 'ready'
    } finally {
      busyRef.value = false
    }
  }

  /** 处理解析返回：缺参/歧义追问 或 直接预览 */
  async function absorbParse(data: DoTChatParseResult) {
    const records = data.records && data.records.length
      ? data.records
      : (data.draft ? [data.draft] : [])
    recordsRef.value = records
    draftRef.value = records[0] ?? null
    missingRef.value = data.missing
    candidatesRef.value = data.candidates || []
    limitRef.value = data.limit ?? 10
    declaredCountRef.value = data.declaredCount ?? null
    previewRef.value = null
    batchPreviewRef.value = null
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
      // 多笔形态下把每一笔都带上：追问只补方向/日期时后端逐笔保留，不会塌缩成单笔
      const res = await parseDoTChat(
        text,
        withDraft ? draftRef.value : null,
        withDraft ? recordsRef.value : undefined,
      )
      if (res.code !== 0 || !res.data) return false // 解析异常不拦聊天
      if (!res.data.matched) return false
      sourceTextRef.value = text
      recordedRef.value = null
      batchResultRef.value = null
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
      const res = await resolveDoTChatCandidate(candidate, draftRef.value, recordsRef.value)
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
      const res = await parseDoTChat(text, draftRef.value, recordsRef.value)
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

  /** 单笔卡片上直接改价格/数量/时间后重算（等价于改第一笔） */
  function updateDraft(patch: Partial<DoTChatDraft>) {
    updateRecordAt(0, patch)
  }

  /** 批量卡片逐行编辑后重算（index 从 0 开始） */
  function updateRecordAt(index: number, patch: Partial<DoTChatDraft>) {
    const list = recordsRef.value.slice()
    if (!list[index]) return
    list[index] = { ...list[index], ...patch }
    recordsRef.value = list
    if (index === 0) draftRef.value = list[0]
    missingRef.value = null
    candidatesRef.value = []
  }

  /** 批量卡片删除某行（至少保留 1 笔，删到 1 笔时退回单笔卡片） */
  function removeRecordAt(index: number) {
    if (recordsRef.value.length <= 1) return
    recordsRef.value = recordsRef.value.filter((_, i) => i !== index)
    draftRef.value = recordsRef.value[0] ?? null
    batchPreviewRef.value = null
  }

  /** 确认记录：单笔走原接口，多笔走批量接口（后端整批事务 + 逐笔幂等） */
  async function confirmRecord() {
    const records = recordsRef.value
    const first = records[0]
    // 先把会参与落库的字段取成局部常量：跨 await 后 TS 无法保持属性收窄
    const direction = first?.direction
    const stockCode = first?.stockCode
    const openPrice = first?.openPrice
    const openQty = first?.openQty
    if (!stockCode || !direction || !openPrice || !openQty) {
      ElMessage.warning('信息还没补全，无法登记')
      return
    }
    if (overLimitRef.value) {
      ElMessage.warning(`一次最多登记 ${limitRef.value} 笔，请拆分后再提交`)
      return
    }
    cardStateRef.value = 'confirming'
    busyRef.value = true
    try {
      if (records.length > 1) {
        const res = await createDoTRecordsBatch(records, 'CHAT')
        if (res.code !== 0 || !res.data) {
          ElMessage.error(doTErrorMessage(Number(res?.code ?? 5000), res?.message || '批量登记失败'))
          cardStateRef.value = 'ready'
          return
        }
        batchResultRef.value = res.data
        if (res.data.duplicated) ElMessage.success(`这批 ${res.data.total} 笔已存在，未重复登记`)
        else ElMessage.success(`已登记 ${res.data.created} 笔`)
        cardStateRef.value = 'done'
        return
      }

      const res = await createDoTRecord({
        direction,
        stockCode,
        stockName: first.stockName || undefined,
        openPrice,
        openQty,
        openTime: first.openTime || undefined,
        targetMode: first.targetMode,
        targetRate: first.targetMode === 'RATE' ? (first.targetRate ?? 0.005) : undefined,
        targetAmount: first.targetMode === 'AMOUNT' ? 0 : undefined,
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
    isBatchRef,
    overLimitRef,
    batchFeasibleRef,
    limitRef,
    declaredCountRef,
    recordsRef,
    draftRef,
    missingRef,
    candidatesRef,
    previewRef,
    batchPreviewRef,
    recordedRef,
    batchResultRef,
    sourceTextRef,
    busyRef,
    // 动作
    handleMessage,
    pickCandidate,
    answerMissing,
    updateDraft,
    updateRecordAt,
    removeRecordAt,
    confirmRecord,
    cancelCard,
    dismissCard,
    reset,
    runPreview,
  }
}

/** 供卡片兜底渲染（解析异常时展示空结构） */
export { emptyDraft }
