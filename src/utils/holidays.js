/**
 * 中国法定节假日数据（2025-2027）
 * 数据来源：2025 年依国办发明电〔2024〕12号、2026 年依国办发明电〔2025〕7号；
 *           2027 年官方通知尚未发布，日期为按放假规律推算，发布后须及时校正
 * 仅包含休假日，不包含调休上班的周末（A股周末一律休市，调休上班日仍非交易日）
 */

/** 节假日定义：名称 + 日期范围 */
const HOLIDAYS = [
  // ==== 2025 年 ====（依据国办发明电〔2024〕12号；中秋国庆连休10-01~10-08，中秋正日为10-06）
  { name: '元旦', dates: ['2025-01-01'] },
  { name: '春节', dates: generateDateRange('2025-01-28', '2025-02-04') },
  { name: '清明节', dates: generateDateRange('2025-04-04', '2025-04-06') },
  { name: '劳动节', dates: generateDateRange('2025-05-01', '2025-05-05') },
  { name: '端午节', dates: generateDateRange('2025-05-31', '2025-06-02') },
  { name: '国庆节', dates: [...generateDateRange('2025-10-01', '2025-10-05'), ...generateDateRange('2025-10-07', '2025-10-08')] },
  { name: '中秋节', dates: ['2025-10-06'] },

  // ==== 2026 年 ====（依据国办发明电〔2025〕7号；仅休假日，调休上班日不计入——A股周末一律休市）
  { name: '元旦', dates: generateDateRange('2026-01-01', '2026-01-03') },
  { name: '春节', dates: generateDateRange('2026-02-15', '2026-02-23') },
  { name: '清明节', dates: generateDateRange('2026-04-04', '2026-04-06') },
  { name: '劳动节', dates: generateDateRange('2026-05-01', '2026-05-05') },
  { name: '端午节', dates: generateDateRange('2026-06-19', '2026-06-21') },
  { name: '中秋节', dates: generateDateRange('2026-09-25', '2026-09-27') },
  { name: '国庆节', dates: generateDateRange('2026-10-01', '2026-10-07') },

  // ==== 2027 年 ====
  { name: '元旦', dates: generateDateRange('2027-01-01', '2027-01-03') },
  { name: '春节', dates: generateDateRange('2027-02-06', '2027-02-12') },
  { name: '清明节', dates: generateDateRange('2027-04-05', '2027-04-07') },
  { name: '劳动节', dates: generateDateRange('2027-05-01', '2027-05-05') },
  { name: '端午节', dates: generateDateRange('2027-06-09', '2027-06-11') },
  { name: '中秋节', dates: generateDateRange('2027-09-15', '2027-09-17') },
  { name: '国庆节', dates: generateDateRange('2027-10-01', '2027-10-07') },
]

/** 生成日期范围数组（含起止日） */
function generateDateRange(start, end) {
  const result = []
  const startDate = new Date(start)
  const endDate = new Date(end)
  const current = new Date(startDate)
  while (current <= endDate) {
    result.push(formatDate(current))
    current.setDate(current.getDate() + 1)
  }
  return result
}

/** 格式化日期为 YYYY-MM-DD */
function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 获取指定年份范围的节假日 Map（key: YYYY-MM-DD, value: 节假日名称） */
export function getHolidayMap(startYear, endYear) {
  const map = new Map()
  const startStr = String(startYear)
  const endStr = String(endYear)
  for (const holiday of HOLIDAYS) {
    for (const dateStr of holiday.dates) {
      const year = dateStr.substring(0, 4)
      if (year >= startStr && year <= endStr) {
        map.set(dateStr, holiday.name)
      }
    }
  }
  return map
}

/** 本地今天 YYYY-MM-DD（避免 toISOString 的 UTC 偏差） */
function formatLocalDate(date = new Date()) {
  return formatDate(date)
}

/**
 * 是否为 A 股工作日（非周末且非法定节假日）
 * @param {string} dateStr YYYY-MM-DD
 * @param {Map<string, string>} [holidayMap]
 */
export function isWorkingDay(dateStr, holidayMap) {
  const map = holidayMap || getHolidayMap(2025, 2027)
  const d = new Date(`${dateStr}T12:00:00`)
  const day = d.getDay()
  if (day === 0 || day === 6) return false
  if (map.has(dateStr)) return false
  return true
}

/**
 * 查找下一个工作日（从基准日的下一天起，跳过周末和节假日）
 * @param {string} [fromDate] 基准日 YYYY-MM-DD，默认今天
 * @param {Map<string, string>} [holidayMap]
 * @returns {string} YYYY-MM-DD
 */
export function getNextWorkingDay(fromDate, holidayMap) {
  const map = holidayMap || getHolidayMap(2025, 2027)
  const base = fromDate || formatLocalDate()
  const next = new Date(`${base}T12:00:00`)
  for (let i = 0; i < 30; i++) {
    next.setDate(next.getDate() + 1)
    const dateStr = formatDate(next)
    if (isWorkingDay(dateStr, map)) return dateStr
  }
  // 兜底：30 天内找不到则返回基准日次日
  const fallback = new Date(`${base}T12:00:00`)
  fallback.setDate(fallback.getDate() + 1)
  return formatDate(fallback)
}
