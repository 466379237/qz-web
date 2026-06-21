import { post, get } from './request'
import type { LoginDto, LoginResult, User } from '@/types'

/** 登录 - 后端返回 { token, user } */
export function login(data: LoginDto) {
  return post<LoginResult>('/auth/login', data)
}

/** 登出 */
export function logout() {
  return post<null>('/auth/logout')
}

/** 获取当前用户信息 */
export function getProfile() {
  return get<User>('/auth/profile')
}
