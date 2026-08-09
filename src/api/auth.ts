import { post, get, put } from './request'
import type { LoginDto, LoginResult, User, ChangePasswordDto } from '@/types'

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

/** 修改自己的密码 */
export function changePassword(data: ChangePasswordDto) {
  return put<null>('/auth/password', data)
}
