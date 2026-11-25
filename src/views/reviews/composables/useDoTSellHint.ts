import { ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getDoTSellHint, previewDoTChat, createDoTRecord } from '@/api/doT'
import type { DoTChatDraft, DoTChatPreviewResult, DoTCreatePayload, DoTSellHint } from '@/types/doT'

/**
 * 卖出做T聊天式引导（个人复盘-个股复盘页）
 *
 * 口径：
 *   - 只读检测：后端 /do-t/sell-hint 返回「当日卖出但尚未登记反T首腿」的数量与均价；
 *   - 落库复用 createDoTRecord，与表单/聊天同一套校验与幂等，不新增写链路；
 *   - 用户忽略或登记成功后写 localStorage 确认标记，刷新页面不再重复弹。
 */

/** 默认目标收益率：与后端做T 聊天登记默认档位一致（0.5%） */
const DEFAULT_TARGET_RATE = 0.005

export type DoTSellHintStage = 'guide' | 'preview' | 'success'

export interface UseDoTSellHintOptions {
  /** 当前股票代码 */
  stockCode: Ref<string>
  /** 当前复盘日（YYYY-MM-DD） */
  tradeDate: Ref<string>
  /** 复盘 uuid，用于本地确认标记隔离 */
  reviewUuid: Ref<string>
}

export function useDoTSellHint(options: UseDoTSellHintOptions) {
  const { stockCode, tradeDate, reviewUuid } = options

  const visibleRef = ref(false)
  const hintRef = ref<DoTSellHint | null>(null)
  const stageRef = ref<DoTSellHintStage>('guide')
  const checkingRef = ref(false)
  const previewingRef = ref(false)
  const submittingRef = ref(false)
  const qtyRef = ref(0)
  /** 首腿卖出价：操作记录取加权均价；快照差值取当日现价估算，用户可改 */
  const priceRef = ref(0)
  const previewRef = ref<DoTChatPreviewResult | null>(null)
  const errorRef = ref('')
  const draftRef = ref<DoTChatDraft | null>(null)

  /** 本地确认标记：同一复盘 + 日期 + 股票只提示一次 */
  function ackKey(): string {
    return `dot_sell_hint_ack:${reviewUuid.value}:${tradeDate.value}:${stockCode.value}`
  }

  function isAcked(): boolean {
    try {
      return localStorage.getItem(ackKey()) === '1'
    } catch {
      return false
    }
  }

  function markAck(): void {
    try {
      localStorage.setItem(ackKey(), '1')
    } catch {
      // 隐私模式/配额不足时忽略，最多下次再提示一次
    }
  }

  function resetState(): void {
    hintRef.value = null
    previewRef.value = null
    draftRef.value = null
    errorRef.value = ''
    stageRef.value = 'guide'
    qtyRef.value = 0
    priceRef.value = 0
  }

  /** 进入页面/切股时检测：命中未登记卖出才弹引导，失败静默 */
  async function maybeCheck(): Promise<void> {
    const code = stockCode.value
    const date = tradeDate.value
    if (!/^\d{6}$/.test(code) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return
    if (checkingRef.value || visibleRef.value || isAcked()) return

    checkingRef.value = true
    try {
      const res = await getDoTSellHint({ tradeDate: date, stockCode: code })
      const hint = res.data
      if (!hint || !hint.eligible || hint.suggestedQty <= 0) return
      resetState()
      hintRef.value = hint
      qtyRef.value = hint.suggestedQty
      priceRef.value = hint.avgPrice
      visibleRef.value = true
    } catch {
      // 卖出提示属增强能力，接口失败不能影响复盘主流程
    } finally {
      checkingRef.value = false
    }
  }

  /** 用当前数量构造反T首腿草稿 */
  function buildDraft(): DoTChatDraft | null {
    const hint = hintRef.value
    if (!hint) return null
    return {
      direction: 'SELL_FIRST',
      stockCode: hint.stockCode,
      stockName: hint.stockName,
      openPrice: Number(priceRef.value) || null,
      openQty: Number(qtyRef.value) || null,
      openTime: `${hint.tradeDate} 00:00:00`,
      targetMode: 'RATE',
      targetRate: DEFAULT_TARGET_RATE,
      availableCash: null,
    }
  }

  /** 预览：与落库同一算价内核，只算不写 */
  async function preview(): Promise<void> {
    const qty = Number(qtyRef.value)
    if (!Number.isInteger(qty) || qty <= 0) {
      errorRef.value = '登记数量必须为正整数'
      return
    }
    if (!(Number(priceRef.value) > 0)) {
      errorRef.value = '请填写有效的卖出价'
      return
    }
    const draft = buildDraft()
    if (!draft) return

    errorRef.value = ''
    previewingRef.value = true
    try {
      const res = await previewDoTChat(draft)
      const result = res.data
      if (!result) {
        errorRef.value = res.message || '预览失败，请稍后重试'
        return
      }
      draftRef.value = draft
      previewRef.value = result
      stageRef.value = 'preview'
      if (!result.feasible) errorRef.value = result.reason || '该数量暂不可登记'
    } catch (e: any) {
      errorRef.value = e?.response?.data?.message || e?.message || '预览失败，请稍后重试'
    } finally {
      previewingRef.value = false
    }
  }

  /** 确认登记：复用现有创建接口（source=CHAT，幂等键由后端生成） */
  async function submit(): Promise<void> {
    const draft = draftRef.value
    if (!draft || !previewRef.value?.feasible || submittingRef.value) return

    // 预览可行时关键字段已齐备；这里显式收敛类型，避免把可空草稿直接当创建入参
    const payload: DoTCreatePayload = {
      direction: 'SELL_FIRST',
      stockCode: draft.stockCode,
      stockName: draft.stockName,
      openPrice: draft.openPrice as number,
      openQty: draft.openQty as number,
      openTime: draft.openTime ?? undefined,
      targetMode: draft.targetMode,
      targetRate: draft.targetRate ?? undefined,
      source: 'CHAT',
    }

    submittingRef.value = true
    try {
      const res = await createDoTRecord(payload)
      if (res.code !== 0) throw new Error(res.message || '登记失败')
      markAck()
      stageRef.value = 'success'
      ElMessage.success(res.data?.duplicated ? '该做T 记录已存在，无需重复登记' : '已登记反T首腿')
    } catch (e: any) {
      ElMessage.error(e?.response?.data?.message || e?.message || '登记失败，请稍后重试')
    } finally {
      submittingRef.value = false
    }
  }

  /** 从预览退回引导步骤（保留数量输入，清空预览结论） */
  function back(): void {
    stageRef.value = 'guide'
    previewRef.value = null
    draftRef.value = null
    errorRef.value = ''
  }

  /** 用户确认这是减仓（不是做T）：关闭并记住，不再提示 */
  function dismiss(): void {
    markAck()
    visibleRef.value = false
    resetState()
  }

  /** 关闭弹窗（不写确认标记；后续进入仍可提示） */
  function close(): void {
    visibleRef.value = false
    resetState()
  }

  return {
    visibleRef,
    hintRef,
    stageRef,
    checkingRef,
    previewingRef,
    submittingRef,
    qtyRef,
    priceRef,
    previewRef,
    errorRef,
    maybeCheck,
    preview,
    submit,
    back,
    dismiss,
    close,
  }
}
