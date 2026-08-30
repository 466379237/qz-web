import type {
  InvestmentEventLevel,
  InvestmentEventStatus,
  InvestmentEventAiEvalStatus,
  InvestmentEvent,
} from '@/types'

/** 等级文案 */
export function levelLabel(level?: InvestmentEventLevel | string) {
  if (level === 'HIGH') return '高'
  if (level === 'LOW') return '低'
  return '中'
}

/** 等级标签类型 */
export function levelTagType(level?: InvestmentEventLevel | string) {
  if (level === 'HIGH') return 'danger'
  if (level === 'LOW') return 'info'
  return 'warning'
}

/** 状态文案 */
export function statusLabel(status?: InvestmentEventStatus | string) {
  if (status === 'URGENT') return '紧急'
  if (status === 'IGNORED') return '不关注'
  if (status === 'DEFERRED') return '押后'
  return '关注'
}

/** 状态标签类型 */
export function statusTagType(status?: InvestmentEventStatus | string) {
  if (status === 'URGENT') return 'danger'
  if (status === 'IGNORED') return 'info'
  if (status === 'DEFERRED') return 'warning'
  return 'primary'
}

/** AI 评估状态文案 */
export function aiEvalLabel(status?: InvestmentEventAiEvalStatus | string) {
  if (status === 'AI_RUNNING') return '正在评估'
  if (status === 'AI_DONE') return '已评估'
  if (status === 'AI_ERROR') return '评估失败'
  return '待评估'
}

/** AI 评估状态标签类型 */
export function aiEvalTagType(status?: InvestmentEventAiEvalStatus | string) {
  if (status === 'AI_RUNNING') return 'warning'
  if (status === 'AI_DONE') return 'success'
  if (status === 'AI_ERROR') return 'danger'
  return 'info'
}

/** 是否已过关注到期时间（不含已「不关注」的事件） */
export function isFollowExpired(event: Pick<InvestmentEvent, 'status' | 'followExpireAt'>): boolean {
  if (event.status === 'IGNORED') return false
  if (!event.followExpireAt) return false
  return new Date(event.followExpireAt).getTime() <= Date.now()
}

/** 「持续关注」列展示文案与标签类型 */
export function followExpireCell(event: Pick<InvestmentEvent, 'status' | 'followExpireAt'>): { text: string; tagType: string } {
  // 已不关注的事件视为关注周期结束
  if (event.status === 'IGNORED') return { text: '已结束', tagType: 'info' }
  if (!event.followExpireAt) return { text: '不限期', tagType: 'info' }

  const diffMs = new Date(event.followExpireAt).getTime() - Date.now()
  const days = Math.ceil(diffMs / 86400000)
  if (diffMs <= 0) return { text: `已到期 ${Math.abs(days)} 天`, tagType: 'danger' }
  // 不足 1 天按小时提示
  if (days < 1) {
    const hours = Math.max(1, Math.ceil(diffMs / 3600000))
    return { text: `剩 ${hours} 小时`, tagType: 'danger' }
  }
  if (days <= 3) return { text: `剩 ${days} 天`, tagType: 'danger' }
  return { text: `剩 ${days} 天`, tagType: 'primary' }
}

/** 在指定基准时间上增加 N 个自然月 */
export function addMonths(base: Date | string, months: number): string {
  const d = new Date(base)
  const day = d.getDate()
  d.setMonth(d.getMonth() + months)
  // 处理月末溢出（如 1/31 + 1 月 → 2/28）
  if (d.getDate() < day) d.setDate(0)
  return d.toISOString()
}
