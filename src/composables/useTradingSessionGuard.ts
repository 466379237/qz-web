import { onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { markForceLogout } from '@/utils/forceLogout'
import { usePreTradeReviewStore, type ReviewConfirmedMessage } from '@/stores/preTradeReview'

const CHANNEL_NAME = 'qz-pre-trade-review'
const CONFIRMED_STORAGE_KEY = 'qz-pre-trade-review-confirmed'
const FORCE_LOGOUT_STORAGE_KEY = 'qz-force-logout'
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
/** 北京时间时段边界（当日分钟数）：00:00 新交易日 / 11:30 午休 / 13:00 下午 / 15:00 收盘 */
const BOUNDARY_MINUTES = [0, 690, 780, 900]
const DAY_MINUTES = 1440
/** 11:30 自动退出；13:00 之后视为已错过窗口，不再补踢 */
const AUTO_LOGOUT_MINUTE = 690
const PM_START_MINUTE = 780
/** 预告节点：11:25 / 11:29（与方案一致） */
const REMINDER_MINUTES = [725, 729]

type TriggerSource = 'timer' | 'wake' | 'broadcast'

/**
 * 交易前复习的会话守卫
 *
 * 职责：
 * 1. 时段边界重查状态（12:00 停留到 13:00 要弹下午遮罩）；
 * 2. 11:30 一次性自动退出（只在进入系统时尚未过 11:30 才武装，午休新登录/刷新不武装）；
 * 3. 多标签同步（已读确认、强制退出）。
 * 时间统一用「服务端时钟 + 8 小时」，不依赖本机时区/时间；休眠唤醒后按真实时间补判。
 */
export function useTradingSessionGuard() {
  const store = usePreTradeReviewStore()
  const authStore = useAuthStore()

  let timer: ReturnType<typeof setTimeout> | null = null
  /** 下一次时段边界的本地时间戳（0 表示未武装），用于后台标签页恢复时判断是否需要补查 */
  let nextBoundaryAt = 0
  let channel: BroadcastChannel | null = null
  let disposed = false

  /** 11:30 退出是否已武装（进入系统时未过 11:30 且开关允许） */
  let armed = false
  let logoutDone = false
  let logoutTimer: ReturnType<typeof setTimeout> | null = null
  let reminderTimers: Array<ReturnType<typeof setTimeout>> = []

  /* ---------------- 北京时间工具 ---------------- */
  function beijingWallNow(): number {
    return Date.now() + store.serverOffsetMs + BEIJING_OFFSET_MS
  }

  function wallDayStart(wallMs: number): number {
    return Math.floor(wallMs / 86400000) * 86400000
  }

  function minutesOfDay(wallMs: number): number {
    return (wallMs - wallDayStart(wallMs)) / 60000
  }

  /** 当天某个分钟数对应的墙钟毫秒 */
  function wallAt(minute: number): number {
    return wallDayStart(beijingWallNow()) + minute * 60000
  }

  /* ---------------- 时段边界重查 ---------------- */
  function delayToNextBoundary(): number {
    const minuteOfDay = minutesOfDay(beijingWallNow())
    const next = BOUNDARY_MINUTES.find((m) => m > minuteOfDay)
    return (next === undefined ? DAY_MINUTES - minuteOfDay : next - minuteOfDay) * 60000
  }

  function clearTimer() {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  function scheduleNextCheck() {
    clearTimer()
    const delay = delayToNextBoundary()
    nextBoundaryAt = Date.now() + delay
    // 多等 1 秒：边界瞬间发请求时，服务端可能仍判为上一时段（如 11:29:59.9）
    timer = setTimeout(async () => {
      timer = null
      nextBoundaryAt = 0
      if (disposed || logoutDone) return
      await refreshStatus()
      if (!disposed && !logoutDone) scheduleNextCheck()
    }, delay + 1000)
  }

  /* ---------------- 11:30 自动退出 ---------------- */
  function clearAutoLogoutTimers() {
    armed = false
    if (logoutTimer) {
      clearTimeout(logoutTimer)
      logoutTimer = null
    }
    reminderTimers.forEach((item) => clearTimeout(item))
    reminderTimers = []
  }

  function notifyReminder(message: string) {
    if (!armed || logoutDone) return
    ElMessage({ type: 'warning', message, duration: 6000, showClose: true, grouping: true })
  }

  /**
   * 武装一次性退出定时器
   * 关键：只有当「当前北京时间 < 11:30」时才武装。午休或下午重新登录/刷新时直接返回，
   * 否则会在 11:30 已过的情况下立刻把人踢出去，形成「登录-退出」死循环。
   */
  function armAutoLogout() {
    clearAutoLogoutTimers()
    if (disposed || logoutDone) return
    const status = store.status
    if (!status?.forceLogoutEnabled) return

    const wallNow = beijingWallNow()
    const remainMs = wallAt(AUTO_LOGOUT_MINUTE) - wallNow
    if (remainMs <= 0) return

    armed = true
    logoutTimer = setTimeout(() => handleAutoLogoutTrigger('timer'), remainMs + 300)

    // 预告：>5 分钟走 11:25/11:29；≤5 分钟立即提示一次，11:29 仍然再提示
    if (remainMs <= 5 * 60000) {
      notifyReminder(remainMs <= 60000
        ? '1 分钟内将自动退出系统，请立即保存工作'
        : `11:30 将自动退出系统（约剩 ${Math.ceil(remainMs / 60000)} 分钟），请及时保存`)
    }
    for (const minute of REMINDER_MINUTES) {
      const delay = wallAt(minute) - wallNow
      if (delay <= 0) continue
      reminderTimers.push(setTimeout(() => {
        notifyReminder('11:30 将自动退出系统，请保存当前工作')
      }, delay))
    }
  }

  /** 触发判定：定时器、休眠唤醒、跨标签广播三种来源 */
  function handleAutoLogoutTrigger(source: TriggerSource) {
    if (logoutDone || (source !== 'broadcast' && !armed)) return
    const minute = minutesOfDay(beijingWallNow())
    if (source !== 'broadcast') {
      // 休眠/后台错过窗口（≥13:00）：不补踢，恢复正常会话并重查状态
      if (minute >= PM_START_MINUTE) {
        clearAutoLogoutTimers()
        void refreshStatus()
        return
      }
      // 时钟回拨或触发过早：继续等定时器
      if (minute < AUTO_LOGOUT_MINUTE) return
    }
    doForceLogout(source === 'timer')
  }

  function doForceLogout(broadcast: boolean) {
    if (logoutDone) return
    logoutDone = true
    clearAutoLogoutTimers()
    // 先打标记：未保存守卫据此放行，登录页据此提示原因
    markForceLogout()
    if (broadcast) broadcastForceLogout()
    authStore.forceLogout()
    window.location.replace('/login')
  }

  /* ---------------- 跨标签同步 ---------------- */
  function broadcastConfirmed() {
    const current = store.status
    if (!current?.session) return
    const message: ReviewConfirmedMessage = {
      type: 'confirmed',
      tradeDate: current.tradeDate,
      session: current.session,
      contentVersion: current.contentVersion,
    }
    if (channel) {
      channel.postMessage(message)
      return
    }
    // 降级：无 BroadcastChannel 时用 localStorage + storage 事件；写失败也不影响主流程（重复 POST 幂等）
    try {
      localStorage.setItem(CONFIRMED_STORAGE_KEY, JSON.stringify({ ...message, at: Date.now() }))
    } catch {
      /* 隐私模式可能不可写，忽略 */
    }
  }

  function broadcastForceLogout() {
    const message = { type: 'force-logout', at: Date.now() }
    if (channel) {
      channel.postMessage(message)
      return
    }
    try {
      localStorage.setItem(FORCE_LOGOUT_STORAGE_KEY, JSON.stringify(message))
    } catch {
      /* ignore */
    }
  }

  function applyRemoteConfirmed(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const message = raw as Partial<ReviewConfirmedMessage>
    if (message.type !== 'confirmed' || !message.tradeDate || !message.session) return
    if (typeof message.contentVersion !== 'number') return
    store.applyRemoteConfirmed(message as ReviewConfirmedMessage)
  }

  function handleChannelMessage(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const type = (raw as { type?: string }).type
    if (type === 'confirmed') {
      applyRemoteConfirmed(raw)
      return
    }
    // 只有本标签页也武装了（即登录时未过 11:30）才同步退出，避免午休新开的标签被误踢
    if (type === 'force-logout' && armed && !logoutDone) doForceLogout(false)
  }

  function handleStorage(event: StorageEvent) {
    if (!event.newValue) return
    if (event.key === CONFIRMED_STORAGE_KEY) {
      try {
        applyRemoteConfirmed(JSON.parse(event.newValue))
      } catch {
        /* 非法载荷忽略 */
      }
      return
    }
    if (event.key === FORCE_LOGOUT_STORAGE_KEY && armed && !logoutDone) {
      doForceLogout(false)
    }
  }

  /* ---------------- 状态刷新 ---------------- */
  async function refreshStatus() {
    await store.fetchStatus()
    if (disposed) return
    armAutoLogout()
  }

  /** 后台标签页定时器会被浏览器节流：恢复可见/聚焦时按真实时间补判，并补查越过的边界 */
  function handleWake() {
    if (disposed || logoutDone) return
    if (armed) handleAutoLogoutTrigger('wake')
    if (logoutDone) return
    if (!nextBoundaryAt || Date.now() < nextBoundaryAt) return
    nextBoundaryAt = 0
    clearTimer()
    void refreshStatus().then(() => {
      if (!disposed && !logoutDone) scheduleNextCheck()
    })
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') handleWake()
  }

  /** 遮罩确认入口：成功后广播，失败时保持遮罩（错误文案由 store 维护） */
  async function confirm() {
    const ok = await store.confirmRead()
    if (ok) broadcastConfirmed()
    return ok
  }

  onMounted(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME)
      channel.onmessage = (event) => handleChannelMessage(event.data)
    }
    window.addEventListener('storage', handleStorage)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleWake)
    void refreshStatus().then(() => {
      if (!disposed) scheduleNextCheck()
    })
  })

  onUnmounted(() => {
    disposed = true
    clearTimer()
    clearAutoLogoutTimers()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('focus', handleWake)
    window.removeEventListener('storage', handleStorage)
    channel?.close()
    channel = null
  })

  return { confirm }
}
