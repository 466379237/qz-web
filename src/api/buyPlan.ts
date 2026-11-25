import { get, post, patch } from './request'
import type {
  BuyPlan,
  BuyPlanDetectResult,
  ConvertDoTToBaselineDto,
  ConvertDoTToBaselineResult,
  CreateBuyPlanDto,
  ResetBaselineDto,
  StockBaseline,
  StockShareQuantity,
} from '@/types'

/** 创建买入计划 / 条件单 */
export function createBuyPlan(data: CreateBuyPlanDto) {
  return post<BuyPlan>('/buy-plans', data)
}

/** 计划列表（可按标的/状态筛选） */
export function getBuyPlans(params?: { stockCode?: string; status?: string }) {
  return get<BuyPlan[]>('/buy-plans', params)
}

/** 撤销计划 / 改备注（P0 仅支持撤销） */
export function updateBuyPlan(id: number, data: { conditionStatus?: string; note?: string | null }) {
  return patch<BuyPlan>(`/buy-plans/${id}`, data)
}

/** 导入后的增量/违纪检测（幂等） */
export function detectBuyPlans(data: { tradeDate: string; reviewId?: number | null }) {
  return post<BuyPlanDetectResult>('/buy-plans/detect', data)
}

/** 查某标的当前基数 */
export function getStockBaseline(stockCode: string) {
  return get<StockBaseline | null>('/buy-plans/baseline', { stockCode })
}

/** 手动转基数（填数量/余额，或指定做T记录） */
export function resetStockBaseline(data: ResetBaselineDto) {
  return post<StockBaseline>('/buy-plans/baseline/reset', data)
}

/** 持股数量三类口径（基数 / 做T数 / 实际持仓 + 做T条目） */
export function getShareQuantity(stockCode: string) {
  return get<StockShareQuantity>('/buy-plans/share-quantity', { stockCode })
}

/** 做T数转基数（单条/批量，正T增加基数、反T减少基数） */
export function convertDoTToBaseline(data: ConvertDoTToBaselineDto) {
  return post<ConvertDoTToBaselineResult>('/buy-plans/baseline/convert', data)
}
