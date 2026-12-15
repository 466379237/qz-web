import type {
  InvestmentEventLevel,
  InvestmentEventStatus,
  InvestmentEventAiEvalStatus,
  InvestmentEventFactStatus,
  InvestmentEventImpactDirection,
  InvestmentEventImpactStrength,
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
  if (status === 'AI_PARTIAL') return '部分完成'
  if (status === 'AI_ERROR') return '评估失败'
  return '待评估'
}

/** AI 评估状态标签类型 */
export function aiEvalTagType(status?: InvestmentEventAiEvalStatus | string) {
  if (status === 'AI_RUNNING') return 'warning'
  if (status === 'AI_DONE') return 'success'
  if (status === 'AI_PARTIAL') return 'warning'
  if (status === 'AI_ERROR') return 'danger'
  return 'info'
}

/** 事件核验状态文案 */
export function factStatusLabel(status?: InvestmentEventFactStatus | string) {
  switch (status) {
    case 'VERIFIED': return '已证实'
    case 'PARTIALLY_VERIFIED': return '部分证实'
    case 'REFUTED': return '已证伪'
    case 'DISPUTED': return '存在争议'
    case 'UNVERIFIABLE': return '无法证实'
    case 'NOT_CHECKED': return '未核验'
    default: return '未核验'
  }
}

export function factStatusTagType(status?: InvestmentEventFactStatus | string) {
  switch (status) {
    case 'VERIFIED': return 'success'
    case 'PARTIALLY_VERIFIED': return 'warning'
    case 'REFUTED': return 'danger'
    case 'DISPUTED': return 'warning'
    case 'UNVERIFIABLE': return 'info'
    default: return 'info'
  }
}

/** 影响方向文案/颜色（A 股利好红、利空绿） */
export function impactDirectionLabel(direction?: InvestmentEventImpactDirection | string) {
  switch (direction) {
    case 'POSITIVE': return '利好'
    case 'NEGATIVE': return '利空'
    case 'NEUTRAL': return '中性'
    case 'MIXED': return '分化'
    case 'UNKNOWN': return '未明确'
    default: return '未明确'
  }
}

export function impactDirectionTagType(direction?: InvestmentEventImpactDirection | string) {
  switch (direction) {
    case 'POSITIVE': return 'danger'
    case 'NEGATIVE': return 'success'
    case 'NEUTRAL': return 'info'
    case 'MIXED': return 'warning'
    default: return 'info'
  }
}

export function impactStrengthLabel(strength?: InvestmentEventImpactStrength | string) {
  switch (strength) {
    case 'HIGH': return '强'
    case 'MEDIUM': return '中'
    case 'LOW': return '弱'
    case 'UNKNOWN': return '未知'
    default: return '未知'
  }
}

export function impactStrengthTagType(strength?: InvestmentEventImpactStrength | string) {
  if (strength === 'HIGH') return 'danger'
  if (strength === 'MEDIUM') return 'warning'
  if (strength === 'LOW') return 'info'
  return 'info'
}

/** 影响有效期文案 */
export function formatImpactPeriod(start?: string | null, end?: string | null, longTerm?: boolean) {
  const s = start ? String(start).slice(0, 10) : ''
  const e = end ? String(end).slice(0, 10) : ''
  if (longTerm) return s ? `${s} 起长期` : '长期有效'
  if (s && e) return `${s} ~ ${e}`
  if (s) return `${s} 起（结束未知）`
  if (e) return `至 ${e}`
  return '未确定'
}

/** 复盘事件纳入/排除原因中文文案（与后端 reasonCode 对齐） */
export const EVENT_REASON_LABELS: Record<string, string> = {
  NOT_KNOWN_AT_CUTOFF: '复盘日尚不可知',
  DELETED_AT_CUTOFF: '复盘日时已删除',
  STATUS_EXCLUDED: '已不关注或押后',
  FOLLOW_EXPIRED: '关注期限已到期',
  FACT_HISTORY_INCOMPLETE: '缺少当时的事实原文历史',
  STATE_HISTORY_INCOMPLETE: '缺少当时的状态历史',
  LEGACY_INCOMPLETE: '旧版分析结果不完整',
  NO_MATCHING_ANALYSIS_AT_CUTOFF: '缺少复盘日时匹配的分析版本',
  EVIDENCE_DATE_UNKNOWN: '证据发布时间不可确认',
  UNKNOWN_PERIOD: '影响有效期未知',
  NOT_STARTED: '影响尚未开始',
  EXPIRED: '影响已过期',
  NO_SCOPE_MATCH: '未命中本次板块/持仓范围',
  AI_NOT_RELATED: 'AI 判断与本次板块不相关',
  PENDING_SEMANTIC: '待 AI 语义复核',
  AI_UNCERTAIN: 'AI 语义无法确定',
  SCREEN_DEGRADED: 'AI 语义复核不可用',
  CANDIDATE_TRUNCATED: '候选超过 50 条被截断',
  DIRECT_STOCK: '持仓股票直接关联',
  SECTOR_EXACT: '板块精确命中',
  SECTOR_ALIAS: '板块别名命中',
  SECTOR_AI: 'AI 语义判断相关',
}

export function reviewEventReasonLabel(code?: string, fallback?: string) {
  if (!code) return fallback || '-'
  return EVENT_REASON_LABELS[code] || fallback || code
}

export function reviewEventReasonTagType(code?: string) {
  if (!code) return 'info'
  if (['DIRECT_STOCK', 'SECTOR_EXACT', 'SECTOR_ALIAS', 'SECTOR_AI'].includes(code)) return 'success'
  if (['PENDING_SEMANTIC', 'AI_UNCERTAIN', 'SCREEN_DEGRADED', 'CANDIDATE_TRUNCATED', 'EVIDENCE_DATE_UNKNOWN'].includes(code)) return 'warning'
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
