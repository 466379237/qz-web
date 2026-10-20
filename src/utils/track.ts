import type { App } from 'vue'

/**
 * 轻量埋点 SDK
 *
 * 设计要点（踩过的坑都写在注释里）：
 *   1. 上报走 fetch(keepalive)，不走 sendBeacon：
 *      后端鉴权是 Bearer JWT，而 sendBeacon 加不了自定义请求头，离场补发会全 401。
 *   2. 停留时长只统计「页面可见」的时间：切后台/锁屏不计，
 *      否则开着页面去吃饭，一条 page_leave 能算出 3 小时，报表直接废掉。
 *   3. 批量 + 幂等：一次最多 20 条，8 秒冲一次；eventId 由后端唯一键去重，
 *      重复上报不会重复计数。
 *   4. 失败不丢：网络异常时把这一批塞回队列并落 localStorage，下次接着发（上限 100 条）。
 *   5. 开发环境默认也上报（你日常就跑 dev），要临时关掉设 VITE_TRACK_DISABLE=1。
 */

type Props = Record<string, string | number | boolean | null | undefined>

interface TrackItem {
  eventId: string
  event: string
  page?: string
  pageTitle?: string
  target?: string
  durationMs?: number
  clientTs: number
  props: Props
}

const ENDPOINT = '/api/v1/track/batch'
const CONFIG_ENDPOINT = '/api/v1/track/config'
const MAX_BATCH = 20
const FLUSH_INTERVAL = 8000
const QUEUE_KEY = 'qz_track_queue'
const SESSION_KEY = 'qz_track_session'
/** 总开关的本地缓存（真正的权威值在 sys_configs.analytics_enabled） */
const ENABLED_KEY = 'qz_track_enabled'
/** 30 分钟无操作算新会话 */
const SESSION_IDLE = 30 * 60 * 1000
/** 小于 1 秒的停留不记，避免狂点菜单把均值拉低 */
const MIN_DWELL = 1000

let queue: TrackItem[] = []
let sessionId = ''
let flushing = false
/** 是否采集（常用设置里可关） */
let enabled = true

/* ---------- 页面可见时长 ---------- */
let currentPage = ''
let currentTitle = ''
let visibleSince = 0
let totalVisible = 0
/** 上一次离开的页面与时间，用于「3 秒内重回同页」去抖 */
let lastLeave: { page: string; at: number } = { page: '', at: 0 }

function uuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function getToken(): string | null {
  try {
    return localStorage.getItem('token') || sessionStorage.getItem('token')
  } catch {
    return null
  }
}

function persist() {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-100)))
  } catch {
    /* 隐私模式/超配额，忽略 */
  }
}

function restore() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) queue = arr
    }
    localStorage.removeItem(QUEUE_KEY)
  } catch {
    /* ignore */
  }
}

/** 会话：30 分钟内有操作就复用，否则新建。返回是否新会话 */
function ensureSession(): boolean {
  const now = Date.now()
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (raw) {
      const s = JSON.parse(raw) as { id: string; at: number }
      if (s?.id && now - s.at < SESSION_IDLE) {
        sessionId = s.id
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: s.id, at: now }))
        return false
      }
    }
  } catch {
    /* ignore */
  }
  sessionId = uuid()
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: sessionId, at: now }))
  } catch {
    /* ignore */
  }
  return true
}

/** 上报一批。leave=true 表示页面即将卸载，用 keepalive 抢发 */
export async function flush(leave = false): Promise<void> {
  if (!enabled) {
    queue = []
    return
  }
  if (flushing || queue.length === 0) return
  flushing = true
  const items = queue.splice(0, MAX_BATCH)
  const token = getToken()

  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      keepalive: leave,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ sessionId, items }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    // 还有剩余就继续冲，不等下一个 8 秒
    if (queue.length > 0) {
      flushing = false
      void flush(false)
      return
    }
  } catch {
    // 失败塞回队首，落盘，下次再发
    queue.unshift(...items)
    persist()
  } finally {
    flushing = false
  }
}

/** 当前是否在采集（常用设置开关 + 后端配置共同决定） */
export function isTrackEnabled(): boolean {
  return enabled
}

/**
 * 设置采集开关（常用设置保存后立即调用，不用刷新页面）
 * 关闭时清空待发队列，避免"关了还在后台偷偷发"。
 */
export function setTrackEnabled(value: boolean): void {
  enabled = value
  try {
    localStorage.setItem(ENABLED_KEY, value ? '1' : '0')
  } catch {
    /* ignore */
  }
  if (!value) {
    queue = []
    try {
      localStorage.removeItem(QUEUE_KEY)
    } catch {
      /* ignore */
    }
  }
}

/** 启动时按本地缓存先判断（避免配置请求回来之前白打几条） */
function restoreEnabled() {
  try {
    const raw = localStorage.getItem(ENABLED_KEY)
    if (raw === '0') enabled = false
  } catch {
    /* ignore */
  }
}

/** 从后端拉总开关（匿名接口，登录页也能用）；失败保留本地缓存 */
export async function loadTrackConfig(): Promise<void> {
  try {
    const res = await fetch(CONFIG_ENDPOINT, { headers: { Accept: 'application/json' } })
    if (!res.ok) return
    const payload = await res.json()
    if (typeof payload?.data?.enabled === 'boolean') {
      setTrackEnabled(payload.data.enabled)
    }
  } catch {
    /* 网络异常时沿用本地缓存 */
  }
}

/** 打一个事件 */
export function track(
  event: string,
  props: Props = {},
  extra: Partial<Pick<TrackItem, 'page' | 'pageTitle' | 'target' | 'durationMs'>> = {},
): void {
  if (!enabled) return
  if (import.meta.env.VITE_TRACK_DISABLE === '1') return

  const isNew = ensureSession()
  if (isNew) {
    queue.push({
      eventId: uuid(),
      event: 'session_start',
      clientTs: Date.now(),
      page: location.pathname,
      props: { screen: `${window.screen.width}x${window.screen.height}` },
    })
  }

  queue.push({
    eventId: uuid(),
    event,
    clientTs: Date.now(),
    page: extra.page ?? location.pathname,
    pageTitle: extra.pageTitle,
    target: extra.target,
    durationMs: extra.durationMs,
    props,
  })

  if (queue.length >= MAX_BATCH) void flush(false)
}

/* ---------- 页面级 PV / 停留 ---------- */

/** 进入页面：结算上一页 → 记 page_view（3 秒内重回同页视为刷新/HMR，不重复计数） */
export function markPageEnter(page: string, title?: string): void {
  if (currentPage) markPageLeave()

  const now = Date.now()
  const quickReenter = page === lastLeave.page && now - lastLeave.at < 3000
  currentPage = page
  currentTitle = title ?? ''
  visibleSince = now
  totalVisible = 0
  if (!quickReenter) {
    track('page_view', { referrer: document.referrer || '' }, { page, pageTitle: currentTitle })
  }
}

/** 离开页面：只上报可见时长，< 1 秒的闪现丢弃 */
export function markPageLeave(): void {
  if (!currentPage) return
  const active = totalVisible + (visibleSince > 0 ? Date.now() - visibleSince : 0)
  const page = currentPage
  const pageTitle = currentTitle
  currentPage = ''
  currentTitle = ''
  visibleSince = 0
  totalVisible = 0
  lastLeave = { page, at: Date.now() }
  if (active >= MIN_DWELL) {
    // pageTitle 一起带上：报表的「页面 Top」要显示中文页面名，
    // 只存路径的话只能等前端路由表才能翻译，导出数据就没名字了
    track('page_leave', {}, { page, pageTitle, durationMs: active })
  }
}

/** 后台停表、回前台继续计时 */
function onVisibilityChange() {
  if (document.hidden) {
    if (visibleSince > 0) {
      totalVisible += Date.now() - visibleSince
      visibleSince = 0
    }
    // 切后台时顺手把队列发掉，减少用户直接关标签导致的丢失
    void flush(true)
  } else if (currentPage && visibleSince === 0) {
    visibleSince = Date.now()
  }
}

/** 全局初始化（幂等，只生效一次） */
export function initTrack(app?: App): void {
  if (import.meta.env.VITE_TRACK_DISABLE === '1') return
  if ((window as any).__qzTrackInited) return
  ;(window as any).__qzTrackInited = true

  restoreEnabled()
  // 异步拉后端总开关：失败就沿用本地缓存，不阻塞应用启动
  void loadTrackConfig()

  restore()

  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pagehide', () => {
    markPageLeave()
    void flush(true)
  })
  setInterval(() => {
    if (queue.length > 0) void flush(false)
  }, FLUSH_INTERVAL)

  // 前端报错：Vue 组件内异常 + 未捕获异常 + 未处理的 Promise
  window.addEventListener('error', (e) => {
    const message = (e as ErrorEvent).message || (e as any)?.target?.src || 'unknown'
    track('js_error', { message: String(message).slice(0, 200), kind: 'error' })
  })
  window.addEventListener('unhandledrejection', (e) => {
    const reason = (e as PromiseRejectionEvent).reason
    const message = reason?.message ?? String(reason)
    track('js_error', { message: String(message).slice(0, 200), kind: 'promise' })
  })
  if (app) {
    app.config.errorHandler = (err, _instance, info) => {
      const message = (err as Error)?.message ?? String(err)
      track('js_error', { message: String(message).slice(0, 200), kind: 'vue', info })
      // 保留默认行为，便于开发时在控制台看到完整堆栈
      console.error(err, info)
    }
  }
}
