import type {
  InvestmentEventLevel,
  InvestmentEventStatus,
  InvestmentEventAiEvalStatus,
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
  if (status === 'IGNORED') return '忽略'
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
