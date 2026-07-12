import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
dayjs.extend(isoWeek)

/** 金额格式化：千分位 + ¥，传入 null/undefined 返回 '-' */
export function formatMoney(amount: number | null | undefined): string {
  if (amount == null) return '-'
  return `¥${amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** 数字千分位，传入 null/undefined 返回 '-' */
export function formatNumber(num: number | null | undefined): string {
  if (num == null) return '-'
  return num.toLocaleString('zh-CN')
}

/** 百分比格式化（如 +2.26%），传入 null/undefined 返回 '-' */
export function formatPercent(ratio: number | null | undefined): string {
  if (ratio == null) return '-'
  const sign = ratio >= 0 ? '+' : ''
  return `${sign}${ratio.toFixed(2)}%`
}

/** 日期格式化 YYYY-MM-DD */
export function formatDate(date: string | Date): string {
  return dayjs(date).format('YYYY-MM-DD')
}

/** 日期时间格式化 YYYY-MM-DD HH:mm */
export function formatDateTime(date: string | Date): string {
  return dayjs(date).format('YYYY-MM-DD HH:mm')
}

/** 股票代码 6 位对齐 */
export function formatStockCode(code: string): string {
  return code.padStart(6, '0')
}

/** 获取当前 ISO 周数 */
export function getCurrentWeekNumber(): { weekYear: number; weekNumber: number } {
  const now = dayjs()
  const weekYear = now.year()
  const weekNumber = now.isoWeek()
  return { weekYear, weekNumber }
}
