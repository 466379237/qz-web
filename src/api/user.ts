import { get, post, put, del } from './request'
import type { User, CreateUserDto, UpdateUserDto, PaginatedData } from '@/types'

/** 分页查询用户列表（SUPER_ADMIN） */
export function getUserList(params?: { page?: number; pageSize?: number; keyword?: string }) {
  return get<PaginatedData<User>>('/users', params)
}

/** 创建用户（SUPER_ADMIN） */
export function createUser(data: CreateUserDto) {
  return post<User>('/users', data)
}

/** 更新用户（SUPER_ADMIN） */
export function updateUser(id: number, data: UpdateUserDto) {
  return put<User>(`/users/${id}`, data)
}

/** 重置用户密码（SUPER_ADMIN） */
export function resetUserPassword(id: number, password: string) {
  return put<null>(`/users/${id}/password`, { password })
}

/** 删除用户（SUPER_ADMIN） */
export function deleteUser(id: number) {
  return del<null>(`/users/${id}`)
}
