import { get, put } from './request'
import type { StopLossConfig, SaveStopLossDto } from '@/types'

/** 获取止损配置（含警戒线/撤离线） */
export function getStopLossConfig(stockCode: string) {
  return get<StopLossConfig | null>(`/stop-loss-config/${stockCode}`)
}

/** 保存止损配置（含警戒线/撤离线） */
export function saveStopLossConfig(stockCode: string, data: SaveStopLossDto) {
  return put<StopLossConfig>(`/stop-loss-config/${stockCode}`, { ...data, stockCode })
}
