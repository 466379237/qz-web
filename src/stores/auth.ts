import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login as loginApi, logout as logoutApi, getProfile, changePassword as changePasswordApi } from '@/api/auth'
import type { User, LoginDto, ChangePasswordDto } from '@/types'
import { useTabsStore } from '@/stores/tabs'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null)
  const user = ref<User | null>(null)

  const isAuthenticated = computed(() => !!token.value)
  /** 是否为超级管理员（可建号） */
  const isSuperAdmin = computed(() => user.value?.role === 'SUPER_ADMIN')

  /**
   * 清理 localStorage 与 sessionStorage 中的 token/user
   * 用于账号切换、登出以及无效 token 兜底，避免旧账号残留造成跨账号串号
   */
  function clearAuthStorage() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('user')
  }

  /** 初始化：从 localStorage/sessionStorage 恢复登录态 */
  function initAuth() {
    token.value = localStorage.getItem('token') || sessionStorage.getItem('token')
    const userStr = localStorage.getItem('user') || sessionStorage.getItem('user')
    if (userStr) {
      try { user.value = JSON.parse(userStr) } catch { user.value = null }
    }
  }

  /** 校验当前 token 是否有效（调用后端 /auth/profile） */
  async function verifyToken(): Promise<boolean> {
    if (!token.value) return false
    try {
      const res = await getProfile()
      user.value = res.data
      return true
    } catch {
      // token 无效或后端不可用，清除登录态
      token.value = null
      user.value = null
      clearAuthStorage()
      useTabsStore().clearTabs()
      return false
    }
  }

  /**
   * 登录
   * 关键：任何账号切换前必须先清空双端 storage，避免旧账号 token 残留（request 拦截器优先读 localStorage）。
   * 写入新 token 后再清空另一侧 storage，保证仅 remember 选择的那一端留有当前账号信息。
   */
  async function login(dto: LoginDto, remember: boolean = false) {
    // 1. 先清除双端旧数据，避免未登出直接登录时，旧账号 token 串号
    clearAuthStorage()
    const res = await loginApi(dto)
    token.value = res.data.token
    user.value = res.data.user
    const targetStorage = remember ? localStorage : sessionStorage
    const oppositeStorage = remember ? sessionStorage : localStorage
    // 2. 写入当前账号
    targetStorage.setItem('token', res.data.token)
    targetStorage.setItem('user', JSON.stringify(res.data.user))
    // 3. 清空另一侧 storage，避免同一次会话中再次误命中旧 storage
    // （因为 request 拦截器是 localStorage || sessionStorage 顺序读取，这一步可以彻底防止串号）
    oppositeStorage.removeItem('token')
    oppositeStorage.removeItem('user')
    return res
  }

  /** 登出 */
  async function logout() {
    try { await logoutApi() } catch { /* ignore */ }
    token.value = null
    user.value = null
    clearAuthStorage()
    // 清空多页签缓存，避免下次登录残留
    useTabsStore().clearTabs()
  }

  /** 修改自己的密码 */
  async function changePassword(dto: ChangePasswordDto) {
    return changePasswordApi(dto)
  }

  return { token, user, isAuthenticated, isSuperAdmin, initAuth, verifyToken, login, logout, changePassword }
})
