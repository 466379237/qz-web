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
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      sessionStorage.removeItem('token')
      sessionStorage.removeItem('user')
      useTabsStore().clearTabs()
      return false
    }
  }

  /** 登录 */
  async function login(dto: LoginDto, remember: boolean = false) {
    const res = await loginApi(dto)
    token.value = res.data.token
    user.value = res.data.user
    const storage = remember ? localStorage : sessionStorage
    storage.setItem('token', res.data.token)
    storage.setItem('user', JSON.stringify(res.data.user))
    return res
  }

  /** 登出 */
  async function logout() {
    try { await logoutApi() } catch { /* ignore */ }
    token.value = null
    user.value = null
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('user')
    // 清空多页签缓存，避免下次登录残留
    useTabsStore().clearTabs()
  }

  /** 修改自己的密码 */
  async function changePassword(dto: ChangePasswordDto) {
    return changePasswordApi(dto)
  }

  return { token, user, isAuthenticated, isSuperAdmin, initAuth, verifyToken, login, logout, changePassword }
})
