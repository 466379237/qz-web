import { get, post, put, del, patch } from './request'
import type { ApiResponse, PaginatedData } from '@/types'

/** 查询数据字典列表（全量），按 dictKey 筛选 */
export function getDataDicts(dictKey: string): Promise<ApiResponse<any[]>>
/** 查询数据字典列表（分页），支持 dictKey 筛选 + keyword 模糊搜索 */
export function getDataDicts(params: { dictKey?: string; page?: number; pageSize?: number; keyword?: string }): Promise<ApiResponse<PaginatedData<any>>>
/** 查询数据字典列表 */
export function getDataDicts(params?: any): any {
  if (typeof params === 'string') {
    return get<any[]>('/data-dicts', { dictKey: params })
  }
  return get<PaginatedData<any>>('/data-dicts', params)
}

/** 获取所有字典 Key 列表 */
export function getDataDictKeys() {
  return get<string[]>('/data-dicts/keys')
}

/** 获取类型汇总（每个类型的名称、项数、启用数） */
export function getDataDictTypesSummary() {
  return get<any[]>('/data-dicts/types/summary')
}

/** 删除指定 Key 的所有字典项 */
export function deleteDataDictType(dictKey: string) {
  return del(`/data-dicts/types/${encodeURIComponent(dictKey)}`)
}

/** 切换指定 Key 下所有字典项的启用状态 */
export function toggleDataDictType(dictKey: string) {
  return patch(`/data-dicts/types/${encodeURIComponent(dictKey)}/toggle`, {})
}

/** 更新指定 Key 的字典名称 */
export function updateDataDictTypeName(dictKey: string, dictName: string) {
  return patch(`/data-dicts/types/${encodeURIComponent(dictKey)}/name`, { dictName })
}

/** 新增字典类目（dictRowType 由后端写死为 CATALOG） */
export function createDataDictType(dictName: string, dictKey: string) {
  return post('/data-dicts/types', { dictName, dictKey })
}

/** 创建字典项 */
export function createDataDict(data: any) {
  return post('/data-dicts', data)
}

/** 更新字典项 */
export function updateDataDict(id: number, data: any) {
  return put(`/data-dicts/${id}`, data)
}

/** 删除字典项 */
export function deleteDataDict(id: number) {
  return del(`/data-dicts/${id}`)
}

/** 切换字典项启用状态 */
export function toggleDataDict(id: number) {
  return patch(`/data-dicts/${id}/toggle`, {})
}
