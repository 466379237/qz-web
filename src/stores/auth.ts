import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login as loginApi, logout as logoutApi, getProfile, changePassword as changePasswordApi } from '@/api/auth'
import { warmupSectorMa38 } from '@/api/monthlySector'
import type { User, LoginDto, ChangePasswordDto } from '@/types'
import { useTabsStore } from '@/stores/tabs'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null)
  const user = ref<User | null>(null)

  const isAuthenticated = computed(() => !!token.value)
  /** 是否为超级管理员（可建号） */
  const isSuperAdmin = computed(() => user.value?.role === 'SUPER_ADMIN')
  /**
   * 是否可查看「使用分析」隐藏页（/settings/analytics）
   * 只看后端下发的能力位，不在前端硬编码用户名/角色——白名单统一在 qz-backend/.env
   */
  const canViewAnalytics = computed(() => (user.value?.permissions ?? []).includes('analytics:view'))
  /** 是否可分享带调用详情的 AI 回答（能力位 chat:share，白名单见后端 .env） */
  const canShareChat = computed(() => (user.value?.permissions ?? []).includes('chat:share'))

  /**
   * 登录态校验结果的有效期
   * 路由守卫每次导航都会调 verifyToken()，原先等于「每点一次菜单就请求一次 /auth/profile」，
   * 弱网下页面会明显卡一下。这里加 5 分钟缓存：真正过期/失效时 401 拦截器仍会兜底清理。
   */
  const VERIFY_TTL = 5 * 60 * 1000
  /** 上次校验成功的时间戳（0 = 未校验） */
  let verifiedAt = 0

  /** 板块38自动分析起始小时（与后端 MA38_AUTO_START_HOUR 对齐）：15:00 前只登记定时器，到点再触发 */
  const MA38_WARMUP_HOUR = 15
  /** 预热定时器 + 「当日已触发」标记（页面会话级，刷新后重置；后端为幂等，重复触发不会重复分析） */
  let ma38WarmupTimer: ReturnType<typeof setTimeout> | null = null
  let ma38WarmupFiredDay = ''

  /** 本地日期键 YYYY-MM-DD（用于「当日只触发一次」判定，避免时区偏移） */
  function localDayKey(d: Date = new Date()): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  /** 清除预热定时器（登出 / 登录态失效时调用，停止「登录状态中」的自动分析） */
  function clearMa38WarmupTimer() {
    if (ma38WarmupTimer) {
      clearTimeout(ma38WarmupTimer)
      ma38WarmupTimer = null
    }
  }

  /** 触发一次预热（当日仅一次；后端按开关与时间门禁决定是否真正启动后台分析） */
  function fireMa38Warmup() {
    ma38WarmupTimer = null
    const day = localDayKey()
    if (!token.value || ma38WarmupFiredDay === day) return
    ma38WarmupFiredDay = day
    void warmupSectorMa38().catch(() => {})
  }

  /**
   * 登记板块38自动分析（仅登录态下生效，幂等）：
   * 15:00 前 → 设「今天 15:00」定时器，保持登录在线到点自动触发；
   * 15:00 后 → 立即触发（后端读库优先，已成功板块当日不会重复分析）
   */
  function scheduleSectorMa38Warmup() {
    clearMa38WarmupTimer()
    const day = localDayKey()
    if (!token.value || ma38WarmupFiredDay === day) return
    const now = new Date()
    const target = new Date(now)
    target.setHours(MA38_WARMUP_HOUR, 0, 0, 0)
    const delay = target.getTime() - now.getTime()
    if (delay <= 0) fireMa38Warmup()
    else ma38WarmupTimer = setTimeout(fireMa38Warmup, delay)
  }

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

  /** 校验当前 token 是否有效（调用后端 /auth/profile；5 分钟内复用上次结果） */
  async function verifyToken(force = false): Promise<boolean> {
    if (!token.value) return false
    // 命中缓存直接放行，避免每次路由跳转都打一次 profile
    if (!force && verifiedAt > 0 && Date.now() - verifiedAt < VERIFY_TTL) return true
    try {
      const res = await getProfile()
      user.value = res.data
      verifiedAt = Date.now()
      // 已登录进入系统（含刷新页面）：登记板块38自动分析（幂等，15:00 前只登记定时器）
      // 只在真正校验成功时登记，不再随着每次导航重复重建定时器
      scheduleSectorMa38Warmup()
      return true
    } catch {
      // token 无效或后端不可用，清除登录态
      verifiedAt = 0
      token.value = null
      user.value = null
      clearAuthStorage()
      clearMa38WarmupTimer()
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
    // 后端业务失败（如账号密码错误 code=1101）仍返回 HTTP 200，需在此拦截并抛出后端文案，
    // 否则 res.data 为 null 会抛 TypeError，登录页只能显示兜底提示
    if (res.code !== 0 || !res.data) {
      throw new Error(res.message || '登录失败，请重试')
    }
    token.value = res.data.token
    user.value = res.data.user
    // 新登录态：清空上一次的校验缓存，下次导航重新校验
    verifiedAt = 0
    const targetStorage = remember ? localStorage : sessionStorage
    const oppositeStorage = remember ? sessionStorage : localStorage
    // 2. 写入当前账号
    targetStorage.setItem('token', res.data.token)
    targetStorage.setItem('user', JSON.stringify(res.data.user))
    // 3. 清空另一侧 storage，避免同一次会话中再次误命中旧 storage
    // （因为 request 拦截器是 localStorage || sessionStorage 顺序读取，这一步可以彻底防止串号）
    oppositeStorage.removeItem('token')
    oppositeStorage.removeItem('user')
    // 4. 板块38自动分析：15:00 前只登记定时器（保持登录在线到点触发），15:00 后登录立即触发；
    //    不 await、失败静默（后端另有开关与时间门禁，仅预热加速，不影响业务跳转）
    scheduleSectorMa38Warmup()
    return res
  }

  /** 登出 */
  async function logout() {
    try { await logoutApi() } catch { /* ignore */ }
    verifiedAt = 0
    token.value = null
    user.value = null
    clearAuthStorage()
    // 停止「登录状态中」的板块38自动分析（15:00 定时器随之作废）
    clearMa38WarmupTimer()
    // 清空多页签缓存，避免下次登录残留
    useTabsStore().clearTabs()
  }

  /**
   * 11:30 强制退出
   * JWT 无状态，服务端不做硬失效（已定稿），因此本地必须立刻清干净；
   * 登出接口只做审计兜底，不能 await，否则弱网会把退出时间拖后。
   */
  function forceLogout() {
    void logoutApi().catch(() => { /* 审计失败不影响本地退出 */ })
    verifiedAt = 0
    token.value = null
    user.value = null
    clearAuthStorage()
    clearMa38WarmupTimer()
    useTabsStore().clearTabs()
  }

  /** 修改自己的密码 */
  async function changePassword(dto: ChangePasswordDto) {
    return changePasswordApi(dto)
  }

  return { token, user, isAuthenticated, isSuperAdmin, canViewAnalytics, canShareChat, initAuth, verifyToken, login, logout, forceLogout, changePassword }
})
