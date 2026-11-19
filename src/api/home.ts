import { get } from './request'
import type { HomeOverview, OverseasMarketSnapshot } from '@/types'

/** 首页聚合数据（待办计划 + 持有中 + 来源占比 + 关注股票） */
export function getHomeOverview() {
  return get<HomeOverview>('/home/overview')
}

/** 外盘指数行情（韩/日/美/港，工作流取数；服务端 60s 缓存） */
export function getOverseasMarket() {
  return get<OverseasMarketSnapshot>('/home/overseas-market')
}
