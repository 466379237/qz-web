import { get, post, put, patch, del } from './request'

/** 查询系统配置列表 */
export function getSysConfigs(group?: string) {
  const params = group ? { group } : {}
  return get<any[]>('/sys-configs', params)
}

/** 按 key 查询单个配置 */
export function getSysConfigByKey(key: string) {
  return get<any>(`/sys-configs/key/${key}`)
}

/** 创建系统配置 */
export function createSysConfig(data: any) {
  return post('/sys-configs', data)
}

/** 更新系统配置 */
export function updateSysConfig(id: number, data: any) {
  return put(`/sys-configs/${id}`, data)
}

/** 切换系统配置启用状态 */
export function toggleSysConfig(id: number) {
  return patch(`/sys-configs/${id}/toggle`, {})
}

/** 删除系统配置（软删除） */
export function deleteSysConfig(id: number) {
  return del(`/sys-configs/${id}`)
}
