import { get, post, del } from './request'
import type {
  CreateTrainingOrderDto,
  CreateTrainingSessionDto,
  TrainingMarket,
  TrainingMinuteSeries,
  TrainingSessionSummary,
  TrainingSessionView,
} from '@/types'

/** 开始页行情准备：可选起始交易日 + 最新收盘价（不下发历史K线明细） */
export function getTrainingMarket(stockCode: string) {
  return get<TrainingMarket>('/training/market', { code: stockCode })
}

/** 创建训练会话 */
export function createTrainingSession(dto: CreateTrainingSessionDto) {
  return post<TrainingSessionView>('/training/sessions', dto)
}

/** 历史训练列表 */
export function getTrainingSessions(page = 1, pageSize = 10) {
  return get<{ list: TrainingSessionSummary[]; total: number; page: number; pageSize: number }>(
    '/training/sessions',
    { page, pageSize },
  )
}

/** 训练详情（只返回 ≤ 游标日的 K 线） */
export function getTrainingSession(uuid: string) {
  return get<TrainingSessionView>(`/training/sessions/${uuid}`)
}

/** 推进交易日：days=1 或 5 */
export function advanceTrainingSession(uuid: string, days: 1 | 5) {
  return post<TrainingSessionView>(`/training/sessions/${uuid}/advance`, { days })
}

/**
 * 单日 5 分钟分时（服务端校验 date <= 游标日）
 * 训练回放只需按日懒加载，不能一次性取整段，避免暴露未来行情
 */
export function getTrainingMinutes(uuid: string, date: string) {
  return get<TrainingMinuteSeries>(`/training/sessions/${uuid}/minutes`, { date })
}

/** 手动买卖（按当前交易日收盘价成交） */
export function submitManualTrade(uuid: string, body: { side: 'buy' | 'sell'; qty: number }) {
  return post<TrainingSessionView>(`/training/sessions/${uuid}/trades`, body)
}

/** 创建条件单 */
export function createTrainingOrder(uuid: string, dto: CreateTrainingOrderDto) {
  return post<TrainingSessionView>(`/training/sessions/${uuid}/orders`, dto)
}

/** 撤单 */
export function cancelTrainingOrder(uuid: string, orderId: number) {
  return del<TrainingSessionView>(`/training/sessions/${uuid}/orders/${orderId}`)
}

/** 条件单延期：追加若干交易日，已过期单会重新激活 */
export function extendTrainingOrder(uuid: string, orderId: number, days: number) {
  return post<TrainingSessionView>(`/training/sessions/${uuid}/orders/${orderId}/extend`, { days })
}

/** 网格因可用资金不足暂停买入后，用户手动恢复买入 */
export function resumeTrainingOrderBuy(uuid: string, orderId: number) {
  return post<TrainingSessionView>(`/training/sessions/${uuid}/orders/${orderId}/resume-buy`)
}

/** 放弃当前训练 */
export function abandonTrainingSession(uuid: string) {
  return del<{ ok: boolean }>(`/training/sessions/${uuid}`)
}
