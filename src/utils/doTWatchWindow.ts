import { isWorkingDay, getNextWorkingDay } from './holidays'
import type { DoTMonitorDuration } from '@/types/doT'

/**
 * 做T 监听名单「监听时段」前端计算（仅用于弹窗与列表的「预计监听到 …」预览）
 *
 * 口径必须与后端 src/utils/doTWatchWindow.ts 一致（方案 v1.5）：按交易日 + 到期收敛到收盘。
 * 为什么前端也要算：用户选完时长要立刻看到「预计监听到 2026-11-06 15:00」，
 * 不能等提交后才从后端拿；提交后列表仍以后端返回值（monitorEndAt）为准，避免两端漂移。
 *
 * 注意：收盘时刻这里用默认 15:00；若后端把 do_t_watch_close_time 改成别的值，
 * 预览与真实到期可能有分钟级差异，列表展示始终以后端为准。
 */

export const DOT_WATCH_CLOSE_TIME = '15:00'
export const DOT_WATCH_WEEK_TRADING_DAYS = 5

/** 时长三档（弹窗 el-segmented 与列表列文案共用） */
export const DOT_MONITOR_DURATION_OPTIONS: Array<{ value: DoTMonitorDuration; label: string }> = [
  { value: 'DAY', label: '1天' },
  { value: 'WEEK', label: '1周' },
  { value: 'MONTH', label: '1个月' },
]

/** 档位 → 展示文案 */
export function monitorDurationLabel(duration: DoTMonitorDuration): string {
  return DOT_MONITOR_DURATION_OPTIONS.find((opt) => opt.value === duration)?.label ?? duration
}

/** 本地日期键 YYYY-MM-DD（不要用 toISOString，会被 UTC 带偏） */
export function formatDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 加 N 个自然月保持同日；目标月无该日取月末（1-31 → 2-28） */
export function addMonthsKeepingDay(dateKey: string, months: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const target = new Date(y, m - 1 + months, 1, 12, 0, 0)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  const day = Math.min(d, lastDay)
  return formatDateKey(new Date(target.getFullYear(), target.getMonth(), day, 12, 0, 0))
}

/** 指定日期键的收盘时刻 */
function atClose(dateKey: string): Date {
  const [hour, minute] = DOT_WATCH_CLOSE_TIME.split(':').map(Number)
  const pad = (n: number) => String(n).padStart(2, '0')
  return new Date(`${dateKey}T${pad(hour)}:${pad(minute)}:00`)
}

/**
 * 计算到期时刻（与后端 computeMonitorWindow 同口径）：
 *   DAY   交易日且 now < 15:00 → 当日 15:00；否则下一交易日 15:00
 *   WEEK  起始日（非交易日顺延）第 1 个交易日，数 5 个交易日 → 末日 15:00
 *   MONTH 自然月同日（无同日取月末），非交易日顺延 → 该日 15:00
 */
export function computeMonitorEnd(duration: DoTMonitorDuration, now: Date = new Date()): Date {
  const todayKey = formatDateKey(now)
  const [closeHour, closeMinute] = DOT_WATCH_CLOSE_TIME.split(':').map(Number)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const closeMinutes = closeHour * 60 + closeMinute

  let endKey: string
  if (duration === 'DAY') {
    const inSession = isWorkingDay(todayKey) && nowMinutes < closeMinutes
    endKey = inSession ? todayKey : getNextWorkingDay(todayKey)
  } else if (duration === 'WEEK') {
    let cursor = isWorkingDay(todayKey) ? todayKey : getNextWorkingDay(todayKey)
    for (let i = 1; i < DOT_WATCH_WEEK_TRADING_DAYS; i++) {
      cursor = getNextWorkingDay(cursor)
    }
    endKey = cursor
  } else {
    let cursor = addMonthsKeepingDay(todayKey, 1)
    if (!isWorkingDay(cursor)) cursor = getNextWorkingDay(cursor)
    endKey = cursor
  }
  return atClose(endKey)
}

/** 到期展示：YYYY-MM-DD HH:mm（与弹窗提示一致） */
export function formatMonitorDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${formatDateKey(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 剩余时间文案（与后端 formatRemainingText 同口径） */
export function formatWatchRemaining(endAt: Date, now: Date = new Date()): string {
  const diffMs = endAt.getTime() - now.getTime()
  if (diffMs <= 0) return '已过期'
  const totalMinutes = Math.floor(diffMs / 60000)
  const days = Math.floor(totalMinutes / (24 * 60))
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return hours > 0 ? `${days} 天 ${hours} 小时` : `${days} 天`
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`
  return `${Math.max(minutes, 1)} 分钟`
}

/** 剩余小时数（用于 ≤24h / ≤1h 的高亮分级） */
export function remainingHours(endAtText: string, now: Date = new Date()): number {
  const endAt = new Date(endAtText.replace(' ', 'T'))
  if (Number.isNaN(endAt.getTime())) return Number.POSITIVE_INFINITY
  return (endAt.getTime() - now.getTime()) / 3600000
}
