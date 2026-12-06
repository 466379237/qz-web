import {
  promptHoldingChange as promptHoldingChangeApi,
  invalidatePendingCards as invalidatePendingCardsApi,
} from '@/api/chat'

/**
 * 聊天主动提示：个人复盘持股变动、切股作废。
 * 从 chat store 抽出，避免会话主状态文件继续膨胀；调用方只提供会话读取/切换能力。
 */
export function useChatProactive(deps: {
  getCurrentUuid: () => string | null
  initIfNeeded: (selectInitial?: boolean) => Promise<void>
  selectConversation: (uuid: string, stockCode?: string, force?: boolean) => Promise<void>
  loadConversations: () => Promise<void>
  setVisible: (visible: boolean) => void
}) {
  /** 同一「复盘日 + 股票」未返回前不重复请求 */
  const inflight = new Set<string>()

  /**
   * triggered=有未处理内容并已展开；handled=已处理且不应打扰；none=未启用/无变化/失败。
   */
  async function promptHoldingChange(params: {
    tradeDate: string
    stockCode: string
    stockName?: string
    reviewUuid?: string
  }): Promise<'triggered' | 'handled' | 'none'> {
    const key = `${params.tradeDate}:${params.stockCode}`
    if (inflight.has(key)) return 'none'
    inflight.add(key)
    try {
      // 只拉列表，不自动创建/选择会话；后端仅在确有询问时创建股票会话
      await deps.initIfNeeded(false)
      const res = await promptHoldingChangeApi({
        tradeDate: params.tradeDate,
        stockCode: params.stockCode,
        stockName: params.stockName,
        reviewUuid: params.reviewUuid,
        // 兼容旧后端；新后端优先按 stockCode 定位股票会话
        conversationUuid: deps.getCurrentUuid() || undefined,
      })
      if (res.code !== 0 || !res.data) return 'none'
      const data = res.data
      if (!data.triggered && !data.handled) return 'none'
      // 已处理且没有待展示内容时绝不自动弹窗，避免“弹出空聊天框”
      if (!data.triggered) return 'handled'

      const targetUuid = data.conversationUuid
      if (!targetUuid) return 'none'
      // 主动消息已落库；即使 UUID 相同也必须强制刷新，否则当前空白列表不会更新
      await deps.selectConversation(targetUuid, params.stockCode, true)
      deps.setVisible(true)
      await deps.loadConversations().catch(() => {})
      return 'triggered'
    } catch {
      // 主动提示属增强能力，失败不能影响复盘主流程
      return 'none'
    } finally {
      inflight.delete(key)
    }
  }

  /** 切股时作废指定股票遗留的待确认卡；没有股票会话时后端安全返回 0 */
  async function invalidatePendingForStock(stockCode: string): Promise<boolean> {
    const code = String(stockCode || '')
    if (!/^\d{6}$/.test(code)) return false
    try {
      const res = await invalidatePendingCardsApi({ stockCode: code })
      return res.code === 0 && !!res.data && !!(res.data.cancelled || res.data.inquiryInvalidated)
    } catch {
      // 作废属清理能力，失败不能影响切股主流程
      return false
    }
  }

  return { promptHoldingChange, invalidatePendingForStock }
}
