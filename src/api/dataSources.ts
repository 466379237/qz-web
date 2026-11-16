/**
 * 行情数据源管理 API 封装
 *
 * 职责边界：页面只负责「源是否存在 / 是否启用 / 超时 / 重试」，
 * 源顺序由工作流（market_*_v1）决定，本模块不提供排序接口。
 */
import { get, post, put, patch, del } from './request'

export type DataSourceCategory = 'QUOTE' | 'KLINE' | 'SECTOR'

export interface DataSourceItem {
  id: number
  uuid: string
  sourceKey: string
  sourceName: string
  category: DataSourceCategory
  level: string
  host: string | null
  timeoutMs: number
  retryCount: number
  enabled: boolean
  description: string | null
  updatedAt: string | null
}

export interface DataSourceCatalogItem {
  sourceKey: string
  sourceName: string
  category: DataSourceCategory
  level: string
  host: string
  description: string
  registered: boolean
}

export interface DataSourceTestResult {
  ok: boolean
  source: string
  costMs: number
  error: string | null
}

export interface DataSourceQuery {
  category?: DataSourceCategory | ''
  enabled?: '' | 'true' | 'false'
  keyword?: string
}

/** 列表 */
export function getDataSources(params: DataSourceQuery = {}) {
  const query: Record<string, any> = {}
  if (params.category) query.category = params.category
  if (params.enabled) query.enabled = params.enabled
  if (params.keyword) query.keyword = params.keyword
  return get<DataSourceItem[]>('/data-sources', query)
}

/** 可用 adapter 目录（新增下拉） */
export function getDataSourceCatalog() {
  return get<DataSourceCatalogItem[]>('/data-sources/catalog')
}

/** 从目录注册新源 */
export function createDataSource(data: Partial<DataSourceItem> & { sourceKey: string }) {
  return post<DataSourceItem>('/data-sources', data)
}

/** 编辑源级参数 */
export function updateDataSource(id: number, data: Partial<DataSourceItem>) {
  return put<DataSourceItem>(`/data-sources/${id}`, data)
}

/** 启用 / 停用 */
export function toggleDataSource(id: number) {
  return patch<{ enabled: boolean }>(`/data-sources/${id}/toggle`)
}

/** 软删除 */
export function deleteDataSource(id: number) {
  return del<void>(`/data-sources/${id}`)
}

/** 连通性测试（只打 adapter 硬编码地址） */
export function testDataSource(id: number) {
  return post<DataSourceTestResult>(`/data-sources/${id}/test`)
}
