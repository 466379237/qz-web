/**
 * 11:30 强制退出的本地标记
 *
 * 退出原因是「跨页面」信息：触发退出的可能是后台标签页定时器，
 * 而用户看到的是登录页，所以用 sessionStorage 标记 + 一次性消费。
 * 用 sessionStorage 而不是 localStorage：原因只需当前标签页看到一次，
 * 且不影响同浏览器其他账号/标签。
 */
const REASON_KEY = 'qz_force_logout_reason'
const IN_PROGRESS_KEY = 'qz_force_logout_in_progress'
/** 原因提示的有效期：超过 2 分钟不再提示，避免用户第二天打开登录页看到旧提示 */
const REASON_TTL = 2 * 60 * 1000
/** 进行中标记的有效期：覆盖跳转链路即可 */
const IN_PROGRESS_TTL = 60 * 1000

export const FORCE_LOGOUT_REASON = '已到午间休市时间（11:30），系统已自动退出'

interface TimedPayload {
  at: number
  message?: string
}

function write(key: string, payload: TimedPayload) {
  try {
    sessionStorage.setItem(key, JSON.stringify(payload))
  } catch {
    /* 隐私模式下不可写，退化为不提示原因，不影响退出本身 */
  }
}

function read(key: string): TimedPayload | null {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as TimedPayload
  } catch {
    return null
  }
}

function remove(key: string) {
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

/**
 * 标记即将强制退出
 * 同时派发事件，让页面内的未保存守卫放行（否则 location.replace 会弹 beforeunload）。
 */
export function markForceLogout(message: string = FORCE_LOGOUT_REASON) {
  write(REASON_KEY, { at: Date.now(), message })
  write(IN_PROGRESS_KEY, { at: Date.now() })
  window.dispatchEvent(new CustomEvent('qz:before-force-logout'))
}

/** 是否正在强制退出（未保存守卫据此直接放行，不打断跳转） */
export function isForceLogoutInProgress(): boolean {
  const payload = read(IN_PROGRESS_KEY)
  if (!payload) return false
  return Date.now() - payload.at < IN_PROGRESS_TTL
}

/** 登录页消费一次退出原因（读取后立即删除，避免重复提示） */
export function consumeForceLogoutReason(): string | null {
  const payload = read(REASON_KEY)
  remove(REASON_KEY)
  remove(IN_PROGRESS_KEY)
  if (!payload || Date.now() - payload.at > REASON_TTL) return null
  return payload.message || FORCE_LOGOUT_REASON
}
