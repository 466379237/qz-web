import type { DoTRecord } from '@/types/doT'
import { isActiveStatus } from '@/constants/doT'
import { formatPercent } from '@/utils/format'

/**
 * 日内做T 前端工具：业务错误文案映射 + 首页卡片分组/紧急度排序
 */

/** 业务错误码 → 用户可读提示（后端 message 已是中文，优先展示；兜底给出更泛化的说明） */
export function doTErrorMessage(code: number, message?: string): string {
  if (message && !isGenericMessage(message)) return message
  if (code === 1001) return '参数不完整或格式不对，请检查后重试'
  if (code === 1005) return '记录不存在或无权访问，请刷新列表后重试'
  if (code === 2001) return '当前操作不满足规则，请调整后重试'
  return message || '操作失败，请稍后重试'
}

/** 判断后端是否返回了框架级泛化文案（此时用本地兜底更友好） */
function isGenericMessage(message: string): boolean {
  return message === '服务器内部错误' || message === 'success' || message === '请求失败'
}

/**
 * A 股连续竞价时段（本地时区；周一~周五 09:30-11:30 / 13:00-15:00）
 *
 * 用于前端判断是否值得发起静默轮询：非交易时段后端虽返回 non_session，
 * 但前端先拦一层可以彻底避免无意义的列表/统计请求。
 * 不处理法定节假日（最多一次 non_session 请求，可接受）。
 */
export function isTradingSession(now: Date = new Date()): boolean {
  const day = now.getDay()
  if (day === 0 || day === 6) return false
  const minutes = now.getHours() * 60 + now.getMinutes()
  return (minutes >= 9 * 60 + 30 && minutes < 11 * 60 + 30)
    || (minutes >= 13 * 60 && minutes < 15 * 60)
}

/** 剩余未回补数量（兼容列表瘦投影缺字段的情况） */
export function remainingQty(record: DoTRecord): number {
  const remaining = Number(record.remainingQty)
  if (Number.isFinite(remaining)) return Math.max(0, remaining)
  return Math.max(0, Number(record.openQty || 0) - Number(record.closeQty || 0))
}

/** 已完成/已结束记录的收益样式（红涨绿跌，与 --rise/--fall 一致） */
export function profitClass(value: number | null | undefined): string {
  if (value == null || value === 0) return ''
  return value > 0 ? 'rise' : 'fall'
}

/**
 * 净收益率展示：后端返回小数（如 0.0085），统一 ×100 展示为 +0.85%。
 * 为什么集中：首页卡片、抽屉、列表页都要展示，避免各处乘 100 的口径漂移。
 */
export function formatProfitRate(rate: number | null | undefined): string {
  if (rate == null) return '-'
  return formatPercent(rate * 100)
}

export interface DoTRecordGroup {
  key: 'pendingBuy' | 'pendingSell' | 'filled' | 'abandoned'
  title: string
  items: DoTRecord[]
}

/**
 * 首页卡片分组：待回买（反T 未完成）→ 待回卖（正T 未完成）→ 已完成 → 已结束。
 * 组内紧急度：剩余未回补数量多的优先（敞口更大），再按首腿时间早的优先；
 * 已完成/已结束按最近成交时间倒序。
 */
export function groupDoTRecords(records: DoTRecord[]): DoTRecordGroup[] {
  const pendingBuy: DoTRecord[] = []
  const pendingSell: DoTRecord[] = []
  const filled: DoTRecord[] = []
  const abandoned: DoTRecord[] = []

  for (const record of records) {
    if (isActiveStatus(record.status)) {
      if (record.direction === 'BUY_FIRST') pendingSell.push(record)
      else pendingBuy.push(record)
    } else if (record.status === 'FILLED') {
      filled.push(record)
    } else {
      abandoned.push(record)
    }
  }

  const byUrgency = (a: DoTRecord, b: DoTRecord) =>
    remainingQty(b) - remainingQty(a) || String(a.openTime || '').localeCompare(String(b.openTime || ''))
  const byRecent = (a: DoTRecord, b: DoTRecord) =>
    String(b.closeTime || b.updatedAt || b.openTime || '').localeCompare(
      String(a.closeTime || a.updatedAt || a.openTime || ''),
    )

  return [
    { key: 'pendingBuy', title: '待回买（反T）', items: pendingBuy.sort(byUrgency) },
    { key: 'pendingSell', title: '待回卖（正T）', items: pendingSell.sort(byUrgency) },
    { key: 'filled', title: '已完成', items: filled.sort(byRecent) },
    { key: 'abandoned', title: '已结束', items: abandoned.sort(byRecent) },
  ].filter((group) => group.items.length > 0) as DoTRecordGroup[]
}
