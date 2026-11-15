/**
 * 备忘录规则常量
 * 规则类型为固定分类，月份固定 1-12，影响方向固定三态，供列表筛选与表单共用
 */
import type { MemoAction, MemoImpactDirection, MemoRuleType, MemoTarget } from '@/types'

/** 规则类型选项（「多潜规则类型」固定分类） */
export const MEMO_RULE_TYPE_OPTIONS: Array<{ label: string; value: MemoRuleType }> = [
  { label: '季节性潜伏', value: 'SEASONAL' },
  { label: '事件驱动', value: 'EVENT' },
  { label: '政策驱动', value: 'POLICY' },
  { label: '资金面', value: 'CAPITAL' },
  { label: '风险提醒', value: 'RISK' },
  { label: '其他', value: 'OTHER' },
]

/** 动作选项 */
export const MEMO_ACTION_OPTIONS: Array<{ label: string; value: MemoAction }> = [
  { label: '买入', value: 'BUY' },
  { label: '关注', value: 'WATCH' },
  { label: '卖出', value: 'SELL' },
]

/** 影响方向选项：利好 / 利空 / 中性 */
export const MEMO_IMPACT_DIRECTION_OPTIONS: Array<{ label: string; value: MemoImpactDirection }> = [
  { label: '利好', value: 'POSITIVE' },
  { label: '利空', value: 'NEGATIVE' },
  { label: '中性', value: 'NEUTRAL' },
]

/** 月份选项：1-12 月 */
export const MEMO_MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({
  label: `${index + 1}月`,
  value: index + 1,
}))

/** 规则类型 → 文案 */
export function memoRuleTypeLabel(ruleType?: string): string {
  return MEMO_RULE_TYPE_OPTIONS.find((item) => item.value === ruleType)?.label || '-'
}

/** 规则类型 → el-tag 颜色 */
export function memoRuleTypeTagType(ruleType?: string): 'primary' | 'success' | 'warning' | 'info' | 'danger' {
  if (ruleType === 'SEASONAL') return 'warning'
  if (ruleType === 'EVENT') return 'primary'
  if (ruleType === 'POLICY') return 'success'
  if (ruleType === 'CAPITAL') return 'info'
  if (ruleType === 'RISK') return 'danger'
  return 'info'
}

/** 动作 → 文案 */
export function memoActionLabel(action?: string): string {
  return MEMO_ACTION_OPTIONS.find((item) => item.value === action)?.label || '-'
}

/** 影响方向 → 文案 */
export function memoImpactLabel(direction?: string): string {
  return MEMO_IMPACT_DIRECTION_OPTIONS.find((item) => item.value === direction)?.label || '-'
}

/** 影响方向 → el-tag 颜色（A 股惯例：利好红、利空绿） */
export function memoImpactTagType(direction?: string): 'danger' | 'success' | 'info' {
  if (direction === 'POSITIVE') return 'danger'
  if (direction === 'NEGATIVE') return 'success'
  return 'info'
}

/** 影响标的 → 「贵州茅台(600519)、板块：白酒」；空返回 '-' */
export function formatMemoTargets(targets?: MemoTarget[]): string {
  const text = (targets || [])
    .map((target) => {
      if (target.targetType === 'STOCK') {
        if (!target.targetCode) return ''
        return target.targetName ? `${target.targetName}（${target.targetCode}）` : target.targetCode
      }
      const name = target.targetName || target.targetCode
      return name ? `板块：${name}` : ''
    })
    .filter(Boolean)
    .join('、')
  return text || '-'
}

/** 事件生效期 → 「2026-11-10 ~ 2026-11-20」；单端/空值给出可读文案 */
export function formatMemoEventPeriod(start?: string | null, end?: string | null): string {
  if (start && end) return `${start} ~ ${end}`
  if (start) return `${start} 起`
  if (end) return `至 ${end}`
  return '-'
}

/** months 字符串 → 月份数字数组（过滤非法值） */
export function parseMemoMonths(months?: string): number[] {
  return String(months || '')
    .split(',')
    .map((item) => parseInt(item.trim(), 10))
    .filter((month) => month >= 1 && month <= 12)
}

/** months 字符串 → 「3月、9月」展示 */
export function formatMemoMonths(months?: string): string {
  const list = parseMemoMonths(months)
  return list.length ? list.map((month) => `${month}月`).join('、') : '-'
}
