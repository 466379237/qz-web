/**
 * 个人复盘 - 持股列表按「渠道商分组 + AI 建议优先级」排序
 * 规则：非渠道商来源保持原相对顺序排最前；渠道商来源按 stockSource 分组，
 *       组内按 AI 建议多级优先级排序（继续持有 > 减仓/减持 > 卖出/清仓 > 其余/空）。
 * 排序稳定：同级保持传入时的相对顺序（ES2019 起 Array.prototype.sort 稳定）。
 */
import { normalizeStockSource, isChannelStockSource } from '@/constants/strategyConfig'

/**
 * AI 建议优先级：越小越靠前（继续持有 > 减仓/减持 > 卖出/清仓 > 其余/空）
 * 说明：aiSuggestion 为 AI 自由文本建议（非枚举），按下述关键词子串判定分组
 * @param {string|null|undefined} aiSuggestion AI 建议文案
 * @returns {number} 优先级 0~3
 */
export function getSuggestionPriority(aiSuggestion) {
  const s = String(aiSuggestion || '').trim()
  if (!s) return 3
  if (s.includes('继续持有')) return 0
  if (s.includes('减仓') || s.includes('减持')) return 1
  if (s.includes('卖出') || s.includes('清仓') || s.includes('清掉')) return 2
  return 3
}

/**
 * 持股列表排序（输入输出均为新数组，不修改原数组）
 * 渠道商来源按 stockSource 归一化分组（组间按首次出现顺序），组内按建议优先级排序
 * @param {Array<object>} [list] 服务端返回的持股列表
 * @returns {Array<object>} 排序后的新数组
 */
export function sortReviewHoldingsBySuggestion(list = []) {
  const arr = [...(list || [])]
  const srcOf = (h) => normalizeStockSource(h?.stockSource)
  const nonChannel = arr.filter((h) => !isChannelStockSource(srcOf(h)))
  const channel = arr.filter((h) => isChannelStockSource(srcOf(h)))
  // 按渠道商分组（保持首次出现顺序）
  const groups = []
  const groupMap = new Map()
  for (const h of channel) {
    const key = srcOf(h)
    let group = groupMap.get(key)
    if (!group) {
      group = []
      groupMap.set(key, group)
      groups.push(group)
    }
    group.push(h)
  }
  // 组内按建议优先级稳定排序
  const sortedChannel = []
  for (const group of groups) {
    group.sort((a, b) => getSuggestionPriority(a?.aiSuggestion) - getSuggestionPriority(b?.aiSuggestion))
    sortedChannel.push(...group)
  }
  // 非渠道商保持原相对顺序排最前，渠道商分组随后
  return [...nonChannel, ...sortedChannel]
}