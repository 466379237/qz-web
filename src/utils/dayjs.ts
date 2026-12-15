import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import isoWeek from 'dayjs/plugin/isoWeek'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.extend(isoWeek)

/** QZ 业务统一时区：中国不使用夏令时。 */
export const BEIJING_TIME_ZONE = 'Asia/Shanghai'

/**
 * 将后端时间统一按北京时间解释：
 * - 纯 YYYY-MM-DD 是日历日，直接解析，禁止按 UTC 转成前一天；
 * - 带 Z / ±HH:mm 的 ISO 是真实时刻，转到北京时区；
 * - 不带偏移的 YYYY-MM-DD HH:mm:ss 是北京墙钟，按 +08:00 解析。
 */
export function parseBeijingTime(value?: string | number | Date | null): dayjs.Dayjs {
  if (value == null || value === '') return dayjs().tz(BEIJING_TIME_ZONE)
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return dayjs.tz(value, BEIJING_TIME_ZONE)
  }
  if (typeof value === 'string' && !/[zZ]$|[+-]\d{2}:?\d{2}$/.test(value)) {
    return dayjs.tz(value.replace(' ', 'T'), BEIJING_TIME_ZONE)
  }
  return dayjs(value).tz(BEIJING_TIME_ZONE)
}

/** 当前北京时间；用于“今天/此刻”而不是浏览器本地时区。 */
export function nowBeijing(): dayjs.Dayjs {
  return dayjs().tz(BEIJING_TIME_ZONE)
}

export default dayjs
