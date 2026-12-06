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
  /** 当前股票名称，用于新会话标题与展示 */
  stockName?: Ref<string>
  /** 当前复盘日（YYYY-MM-DD） */
  tradeDate: Ref<string>
  /** 复盘标识，用于本地去重 */
  reviewUuid: Ref<string>
  /** 是否已具备触发条件（AI 总览完成等） */
  canPrompt: Ref<boolean>
}

export function useHoldingChangeChatPrompt(options: UseHoldingChangeChatPromptOptions) {
  const { stockCode, stockName, tradeDate, reviewUuid, canPrompt } = options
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
   * 切换个股时作废上一只股票遗留的待确认卡，并清掉本地「已处理」标记。
   * 不清标记的话，切回来时 tryPrompt 会因 isAcked 直接返回 handled，后端重新询问白做。
   * @returns 是否确实作废了内容
   */
  async function invalidateForStock(stockCode: string): Promise<boolean> {
    const code = String(stockCode || '')
    if (!/^\d{6}$/.test(code)) return false
    const changed = await chatStore.invalidatePendingForStock(code)
    if (changed) {
      // 清掉该股所有复盘日/ reviewUuid 的本地标记（key 含日期与 reviewUuid，逐个前缀清理）
      try {
        const prefix = `holding_change_chat_ack_v2:`
        const keys: string[] = []
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i)
          if (k && k.startsWith(prefix) && k.endsWith(`:${code}`)) keys.push(k)
        }
        keys.forEach((k) => localStorage.removeItem(k))
      } catch {
        // 隐私模式忽略
      }
    }
    return changed
  }

  /**
   * 尝试推送一次
   * @param options.force 忽略本地「已处理」标记，直接问服务端。
   *   用在「对账明确失衡」的场景：本地标记可能来自上一次已处理，但记录被删/改之后
   *   差额又变了，必须让服务端按新差额决定要不要重新问。
   * @returns triggered=确认卡待处理（新建或复用原卡重新展开）；handled=聊天侧已处理（不要再回退卖出弹窗）；none=未处理
   */
  async function tryPrompt(options?: { force?: boolean }): Promise<HoldingChangePromptOutcome> {
    const code = String(stockCode.value || '')
    const date = String(tradeDate.value || '')
    if (!canPrompt.value || !/^\d{6}$/.test(code) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'none'
    if (!options?.force && isAcked()) return 'handled'

    const result = await chatStore.promptHoldingChange({
      tradeDate: date,
      stockCode: code,
      stockName: stockName?.value || undefined,
      reviewUuid: reviewUuid.value || undefined,
    })
    // 只在用户真正处理（确认/取消）后记住；triggered 时用户还没选，刷新后要能再提示
    // force 模式下服务端说 handled 说明差额没变、确实处理过了，照旧记标记
    if (result === 'handled') markAck()
    return result
  }

  return { tryPrompt, invalidateForStock }
}
