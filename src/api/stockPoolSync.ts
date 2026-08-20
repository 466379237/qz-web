/**
 * 股池跨账户同步 API 封装
 */
import { post } from './request'

export type ConflictStrategy = 'SKIP' | 'OVERWRITE' | 'NEWER'
export type SecurityType = 'STOCK' | 'CB' | 'ETF'

export interface SyncStockPoolPayload {
  /** 源账户 userId */
  sourceUserId: number
  /** 目标账户 userId 列表（不能包含源账户） */
  targetUserIds: number[]
  /** 按证券类型过滤（仅未指定 stockCodes 时生效） */
  securityTypes?: SecurityType[]
  /** 指定要同步的股票代码列表；若指定则忽略 securityTypes */
  stockCodes?: string[]
  /** 冲突策略 */
  conflictStrategy: ConflictStrategy
}

export interface SyncResultItem {
  userId: number
  username: string
  created: number
  overwritten: number
  skipped: number
  failed: number
  errors: string[]
}

export interface SyncStockPoolResult {
  totals: {
    sourceCount: number
    created: number
    overwritten: number
    skipped: number
    failed: number
  }
  perTarget: SyncResultItem[]
}

/**
 * 执行股池跨账户同步（仅 SUPER_ADMIN）
 * 股池数据可能较多，放宽超时到 120s
 */
export function syncStockPool(data: SyncStockPoolPayload) {
  return post<SyncStockPoolResult>('/stock-pool-sync/sync', data, { timeout: 120_000 })
}
