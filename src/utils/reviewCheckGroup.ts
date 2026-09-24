/**
 * 个人复盘检查环节（关注股购入检查 / 渠道商持仓检查）的分组与 AI 建议标签映射
 * 供检查面板与右侧悬浮目录共用，避免两处维护同一套排序与配色规则
 */
import type { ChannelHoldingCheckItem } from '@/types'

/** 渠道商 AI 建议标签配色（继续持有/减仓/卖出） */
export const CHANNEL_SUGGEST_TAG: Record<string, string> = { 继续持有: 'success', 减仓: 'warning', 卖出: 'danger' }

/** 关注股 AI 建议标签配色（建议购入/观望/不购入） */
export const WATCHLIST_SUGGEST_TAG: Record<string, string> = { 建议购入: 'success', 观望: 'warning', 不购入: 'danger' }

/** AI 建议优先级：越小越靠前（继续持有 > 减仓 > 卖出 > 未分析） */
const AI_SUGGEST_PRIORITY: Record<string, number> = { 继续持有: 0, 减仓: 1, 卖出: 2 }

/** 渠道商分组（渠道商 + 其下股票列表） */
export interface ChannelHoldingGroup {
  channelId: number
  channelName: string
  items: ChannelHoldingCheckItem[]
}

/** 单只股票安全得分（安全优先：继续持有 2 分 > 减仓 1 分 > 卖出/未分析 0 分） */
function safetyScore(suggest: string | null | undefined) {
  const s = String(suggest || '').trim()
  if (s === '继续持有') return 2
  if (s === '减仓') return 1
  return 0
}

/**
 * 渠道商股票分组（与面板展示顺序一致）：
 * 组内按 AI 建议优先级稳定排序（Array.prototype.sort 稳定，同级保持原顺序）；
 * 组间按安全均分降序（安全优先：继续持有占比越高的渠道商排越前；均分相同保持原顺序）
 * @param items 检查项原始列表
 * @returns 分组后的新数组（不修改入参顺序）
 */
export function groupChannelHoldingItems(items: ChannelHoldingCheckItem[] = []): ChannelHoldingGroup[] {
  const map = new Map<number, ChannelHoldingGroup>()
  for (const it of items || []) {
    let group = map.get(it.channelId)
    if (!group) {
      group = { channelId: it.channelId, channelName: it.channelName, items: [] }
      map.set(it.channelId, group)
    }
    group.items.push(it)
  }
  const list = Array.from(map.values())
  for (const g of list) {
    g.items.sort(
      (a, b) =>
        (AI_SUGGEST_PRIORITY[String(a.aiSuggest || '').trim()] ?? 3) -
        (AI_SUGGEST_PRIORITY[String(b.aiSuggest || '').trim()] ?? 3),
    )
  }
  return list.sort((a, b) => {
    const scoreA = a.items.reduce((s, it) => s + safetyScore(it.aiSuggest), 0) / a.items.length
    const scoreB = b.items.reduce((s, it) => s + safetyScore(it.aiSuggest), 0) / b.items.length
    return scoreB - scoreA
  })
}
