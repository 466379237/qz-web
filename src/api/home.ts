import { get } from './request'
import type { HomeOverview } from '@/types'

/** 首页聚合数据（待办计划 + 持有中 + 来源占比 + 关注股票） */
export function getHomeOverview() {
  return get<HomeOverview>('/home/overview')
}
