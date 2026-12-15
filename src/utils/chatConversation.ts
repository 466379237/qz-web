import { nowBeijing, parseBeijingTime } from './dayjs'
import type { ChatConversation } from '@/api/chat'

/** 生成后端认可的 UUID；旧浏览器使用符合 36 位格式的兜底值 */
export function createChatUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16)
    const value = char === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

export function createLocalMessageUuid(prefix: string): string {
  return `${prefix}-${createChatUuid()}`
}

/** 从消息编排里取出涉及的股票代码（做T卡可能在 records[] 或 route.args.stockCode） */
export function chatMessageStockCodes(orch: Record<string, any> | null): string[] {
  const o = orch ?? {}
  const codes: string[] = []
  const push = (value: any) => {
    const code = String(value ?? '').trim()
    if (/^\d{6}$/.test(code)) codes.push(code)
  }
  push(o?.proactive?.stockCode)
  push(o?.route?.args?.stockCode)
  const records = o?.route?.args?.records
  if (Array.isArray(records)) records.forEach((record: any) => push(record?.stockCode))
  return codes
}

/**
 * 综合会话隔天自动新建；股票会话长期保留。
 * 不能直接比较 ISO 字符串：UTC 16:00 已是北京时间次日 00:00。
 */
export function shouldStartNewChatDay(
  currentConversation: ChatConversation | null,
  lastMessageAt?: string | null,
): boolean {
  if (currentConversation?.stockCode) return false
  const stamp = lastMessageAt || currentConversation?.lastMessageAt
  if (!stamp) return false
  const day = parseBeijingTime(stamp)
  if (!day.isValid()) return false
  return day.format('YYYY-MM-DD') !== nowBeijing().format('YYYY-MM-DD')
}

export function normalizeChatError(message: unknown): string {
  const text = String(message || '').trim()
  if (!text) return '生成失败，请重试'
  return text.replace(/^生成失败[：:]\s*/, '') || '生成失败，请重试'
}

/** 参数、权限、确认单状态等业务错误重试没有意义，直接隐藏重试入口 */
export function isRetryableChatError(message: string, payload?: any): boolean {
  const code = payload?.code ?? payload?.errorCode
  if (typeof code === 'number' && [400, 401, 403, 404, 409, 422].includes(code)) return false
  if (typeof code === 'string' && /INVALID|VALIDATION|UNAUTHORIZED|FORBIDDEN|APPROVAL|EXPIRED|ALREADY/i.test(code)) return false
  return !/参数|校验|无权|权限|登录|过期|已处理|已超时|确认单|approval|permission|unauthorized|forbidden|invalid/i.test(message)
}
