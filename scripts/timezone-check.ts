import { nowBeijing, parseBeijingTime } from '../src/utils/dayjs'

function assertEqual(actual: string, expected: string, label: string) {
  if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`)
  console.log(`PASS ${label}: ${actual}`)
}

assertEqual(parseBeijingTime('2026-12-14T14:57:58Z').format('YYYY-MM-DD HH:mm:ss'), '2026-12-14 22:57:58', 'UTC instant -> Beijing')
assertEqual(parseBeijingTime('2026-12-14 22:57:58').format('YYYY-MM-DD HH:mm:ss'), '2026-12-14 22:57:58', 'naive Beijing kept')
assertEqual(parseBeijingTime('2026-12-14').format('YYYY-MM-DD'), '2026-12-14', 'date-only kept')
assertEqual(parseBeijingTime('2026-12-14T22:57:50+08:00').format('YYYY-MM-DD HH:mm:ss'), '2026-12-14 22:57:50', 'offset ISO kept')

const now = nowBeijing()
if (!now.isValid()) throw new Error('nowBeijing is invalid')
console.log(`PASS nowBeijing: ${now.format('YYYY-MM-DD HH:mm:ss')} (host TZ=${process.env.TZ || 'unset'})`)
