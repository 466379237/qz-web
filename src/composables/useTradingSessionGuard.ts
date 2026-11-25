import { onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { markForceLogout } from '@/utils/forceLogout'
import { usePreTradeReviewStore, type ReviewConfirmedMessage } from '@/stores/preTradeReview'

const CHANNEL_NAME = 'qz-pre-trade-review'
const CONFIRMED_STORAGE_KEY = 'qz-pre-trade-review-confirmed'
const FORCE_LOGOUT_STORAGE_KEY = 'qz-force-logout'
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
/** 09:00 上午复习窗口开始（与服务端 resolveReviewSession 同一口径） */
const AM_START_MINUTE = 540
/** 11:30 自动退出；13:00 之后视为已错过窗口，不再补踢 */
const AUTO_LOGOUT_MINUTE = 690
/** 13:00 下午时段开始 */
const PM_START_MINUTE = 780
/** 15:00 收盘，下午时段结束 */
const CLOSE_MINUTE = 900
/** 北京时间时段边界（当日分钟数）：00:00 换交易日 / 09:00 上午 / 11:30 午休 / 13:00 下午 / 15:00 收盘 */
const BOUNDARY_MINUTES = [0, AM_START_MINUTE, AUTO_LOGOUT_MINUTE, PM_START_MINUTE, CLOSE_MINUTE]
const DAY_MINUTES = 1440
/** 预告节点：11:25 / 11:29（与方案一致） */
const REMINDER_MINUTES = [725, 729]
/** 兜底回检间隔：边界请求失败/定时器被节流时的自愈窗口 */
const WATCHDOG_INTERVAL_MS = 60000


type TriggerSource = 'timer' | 'wake' | 'broadcast'

/**
 * 交易前复习的会话守卫
 *
 * 职责：
 * 1. 时段边界重查状态（12:00 停留到 13:00 要弹下午遮罩）；换页/回到页面时按「期望时段」补查，
 *    保证下午打开任意页面都会重新弹一次未读的复习遮罩；
 * 2. 11:30 一次性自动退出（只在进入系统时尚未过 11:30 才武装，午休新登录/刷新不武装）；
 * 3. 多标签同步（已读确认、强制退出）。
 * 时间统一用「服务端时钟 + 8 小时」，不依赖本机时区/时间；休眠唤醒后按真实时间补判。
 */
export function useTradingSessionGuard() {
  const store = usePreTradeReviewStore()
  const authStore = useAuthStore()
  const route = useRoute()

  let timer: ReturnType<typeof setTimeout> | null = null
  /** 下一次时段边界的本地时间戳（0 表示未武装），用于后台标签页恢复时判断是否需要补查 */
  let nextBoundaryAt = 0
  let channel: BroadcastChannel | null = null
  let disposed = false
  /** 兜底回检定时器：边界请求失败时也能在一个周期内自动恢复 */
  let watchdogTimer: ReturnType<typeof setInterval> | null = null
  /** 防止路由切换/看门狗与边界定时器同时发起状态请求 */
  let syncing = false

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

  /** 本地按服务端校正后的时钟推算「当前应处于的时段」，与服务端 resolveReviewSession 同一口径 */
  function expectedSession(wallMs: number): 'AM' | 'PM' | null {
    const minute = minutesOfDay(wallMs)
    if (minute >= AM_START_MINUTE && minute < AUTO_LOGOUT_MINUTE) return 'AM'
    if (minute >= PM_START_MINUTE && minute < CLOSE_MINUTE) return 'PM'
    return null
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
   * 注意：状态查询失败（status=null）时不清除已武装的定时器，避免一次网络抖动把 11:30 退出取消。
   */
  function armAutoLogout() {
    if (disposed || logoutDone) return
    const status = store.status
    if (!status) return
    if (!status.forceLogoutEnabled) {
      clearAutoLogoutTimers()
      return
    }

    const wallNow = beijingWallNow()
    const remainMs = wallAt(AUTO_LOGOUT_MINUTE) - wallNow
    if (remainMs <= 0) {
      clearAutoLogoutTimers()
      return
    }
    // 已武装则不重建，避免边界重查把提醒/退出时间重复排一遍
    if (armed) return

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

  /** 定时器提前触发（休眠唤醒/时钟校正）时按剩余时间重新武装，不能直接丢弃 */
  function rearmAutoLogoutTimer() {
    if (logoutTimer) {
      clearTimeout(logoutTimer)
      logoutTimer = null
    }
    const remainMs = Math.max(0, wallAt(AUTO_LOGOUT_MINUTE) - beijingWallNow())
    logoutTimer = setTimeout(() => handleAutoLogoutTrigger('timer'), remainMs + 300)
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
      // 时钟回拨或定时器提前触发：重新武装剩余时间，避免退出被丢弃
      if (minute < AUTO_LOGOUT_MINUTE) {
        rearmAutoLogoutTimer()
        return
      }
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

  /**
   * 回页/换页/看门狗回检
   * 只有「上次查询失败（status 为空）」或「时段已切换」才真正请求：
   * 既保证下午打开任意页面会重新弹未读遮罩，也避免每次路由跳转都打接口。
   */
  async function syncSession(force = false) {
    if (disposed || logoutDone || syncing) return
    const expected = expectedSession(beijingWallNow())
    const current = store.status
    if (!force) {
      if (current) {
        if (current.session === expected) return
      } else if (expected === null) {
        // 上次失败且当前不在任何时段：不做无意义的重试，等下一个边界/页面活动再补查
        return
      }
    }
    syncing = true
    try {
      await refreshStatus()
    } finally {
      syncing = false
    }
  }

  /** 后台标签页定时器会被浏览器节流：恢复可见/聚焦时按真实时间补判，并补查越过的边界 */
  function handleWake() {
    if (disposed || logoutDone) return
    if (armed) handleAutoLogoutTrigger('wake')
    if (logoutDone) return
    // 越过边界、上次查询失败或时段不一致时补查，避免"下午回到页面却不弹"
    const sessionChanged = !store.status || store.status.session !== expectedSession(beijingWallNow())
    if (!sessionChanged && (!nextBoundaryAt || Date.now() < nextBoundaryAt)) return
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

  // 换页（SPA 路由切换）也回检：下午打开任意页面时，未读的 PM 复习必须重新弹一次
  const stopRouteWatch = watch(() => route.fullPath, () => { void syncSession() })

  onMounted(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME)
      channel.onmessage = (event) => handleChannelMessage(event.data)
    }
    window.addEventListener('storage', handleStorage)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleWake)
    // 兜底：边界请求失败或后台定时器被节流时，一个周期内自动补查（时段一致时不发请求）
    watchdogTimer = setInterval(() => { void syncSession() }, WATCHDOG_INTERVAL_MS)
    void refreshStatus().then(() => {
      if (!disposed) scheduleNextCheck()
    })
  })

  onUnmounted(() => {
    disposed = true
    clearTimer()
    clearAutoLogoutTimers()
    stopRouteWatch()
    if (watchdogTimer) {
      clearInterval(watchdogTimer)
      watchdogTimer = null
    }
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('focus', handleWake)
    window.removeEventListener('storage', handleStorage)
    channel?.close()
    channel = null
  })

  return { confirm, recheck: syncSession }
}
