/**
 * A 股盘中评估窗口判断（前端口径，与后端 marketSession.ts 保持一致）
 *
 * 为什么需要：定时 AI 盯盘结果只在交易时段内有意义；收盘后/非交易日
 * 再弹「今日盯盘 AI 分析」属于过时通知，应直接静默。
 */
import { getHolidayMap, isWorkingDay } from './holidays'

const HOLIDAY_MAP = getHolidayMap(2025, 2027)
/** 09:30（开盘） */
const OPEN_MINUTES = 9 * 60 + 30
/** 15:00（收盘，整点即算收盘后） */
const CLOSE_MINUTES = 15 * 60

/** 本地日期 YYYY-MM-DD（避免 toISOString 的 UTC 偏差） */
function toLocalDateStr(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * 是否处于 A 股盘中评估窗口：交易日 09:30–15:00（含午休）
 * 收盘后（>=15:00）、未开盘、周末与法定节假日均返回 false。
 */
export function isAiEvaluationWindow(now = new Date()) {
  if (!isWorkingDay(toLocalDateStr(now), HOLIDAY_MAP)) return false
  const minutes = now.getHours() * 60 + now.getMinutes()
  return minutes >= OPEN_MINUTES && minutes < CLOSE_MINUTES
}
