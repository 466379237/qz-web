import { type Ref } from 'vue'
import { useChatStore } from '@/stores/chat'

/**
 * 个人复盘：持股数量较上一交易日变动的聊天窗主动提示
 *
 * 为什么单独抽 composable：
 *   页面只需要「到点尝试一次」；本地已处理标记、与 chat store 的交互都收敛在这里，
 *   避免 IndividualReviewPage 继续变长。
 */

export type HoldingChangePromptOutcome = 'triggered' | 'handled' | 'none'

export interface UseHoldingChangeChatPromptOptions {
  /** 当前股票代码 */
  stockCode: Ref<string>
  /** 当前复盘日（YYYY-MM-DD） */
  tradeDate: Ref<string>
  /** 复盘标识，用于本地去重 */
  reviewUuid: Ref<string>
  /** 是否已具备触发条件（AI 总览完成等） */
  canPrompt: Ref<boolean>
}

export function useHoldingChangeChatPrompt(options: UseHoldingChangeChatPromptOptions) {
  const { stockCode, tradeDate, reviewUuid, canPrompt } = options
  const chatStore = useChatStore()

  /**
   * 本地「已处理」标记：同一复盘 + 日期 + 股票，用户确认或取消过就不再提示
   * 为什么带 _v2：旧版在刚推送（用户尚未选择）时就写标记，导致刷新后不再提示；换前缀让旧标记失效
   */
  function ackKey(): string {
    return `holding_change_chat_ack_v2:${reviewUuid.value}:${tradeDate.value}:${stockCode.value}`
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

  /**
   * 尝试推送一次
   * @returns triggered=确认卡待处理（新建或复用原卡重新展开）；handled=聊天侧已处理（不要再回退卖出弹窗）；none=未处理
   */
  async function tryPrompt(): Promise<HoldingChangePromptOutcome> {
    const code = String(stockCode.value || '')
    const date = String(tradeDate.value || '')
    if (!canPrompt.value || !/^\d{6}$/.test(code) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'none'
    if (isAcked()) return 'handled'

    const result = await chatStore.promptHoldingChange({
      tradeDate: date,
      stockCode: code,
      reviewUuid: reviewUuid.value || undefined,
    })
    // 只在用户真正处理（确认/取消）后记住；triggered 时用户还没选，刷新后要能再提示
    if (result === 'handled') markAck()
    return result
  }

  return { tryPrompt }
}
