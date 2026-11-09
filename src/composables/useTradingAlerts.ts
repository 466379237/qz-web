/**
 * 做T 盘中提醒轮询组合式函数（P1）
 *
 * 为什么前端轮询而非推送：后端调度器每 15s 判定一次并把待弹窗提醒落库
 * （delivered_at IS NULL），前端登录态下 30s 轮询 unread 列表即可低成本触达，
 * 无需 WebSocket。后端每 tick 同用户只留最高级一条待弹，前端不会被刷屏。
 *
 * 队列式弹窗（用户口径：同一时刻只弹一条、排队显示）：
 *   轮询到的新提醒先入队，队首展示；关闭/操作后 300ms 再展示下一条，
 *   避免多条 ElNotification 同屏堆叠遮挡操作。
 *
 * 去重：sessionStorage 记录当天已入队的提醒 uuid，刷新不重弹、跨天自动失效。
 * 首轮只建立基线——登录前产生的未读提醒不补弹，避免一登录被历史提醒轰炸。
 */
import { h, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElNotification, ElButton, type NotificationHandle } from 'element-plus'
import { getDoTAlerts, muteDoTAlert, readDoTAlert } from '@/api/doT'
import type { DoTAlertItem } from '@/types/doT'
import {
  DOT_ALERT_CONDITION_META,
  DOT_ALERT_DEFAULT_MUTE_MIN,
  DOT_ALERT_FETCH_LIMIT,
  DOT_ALERT_LEVEL_META,
  DOT_ALERT_NOTIFIED_KEY,
  DOT_ALERT_POLL_INTERVAL_MS,
} from '@/constants/doT'

/** 本地日期 YYYY-MM-DD（与 usePlanReminder 同口径，禁止直接用 ISO 日期部分） */
function toLocalDateStr(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 今日 00:00（本地时区）的 ISO 字符串，作为 alerts?since= 入参 */
function todayStartIso(): string {
  return new Date(`${toLocalDateStr(new Date())}T00:00:00`).toISOString()
}

/** 读取当天已入队通知的提醒 uuid 集合（跨天自动清空） */
function readNotifiedIds(today: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(DOT_ALERT_NOTIFIED_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as { date: string; ids: string[] }
    if (parsed.date !== today) return new Set()
    return new Set(parsed.ids || [])
  } catch {
    return new Set()
  }
}

/** 持久化当天已入队集合（存储异常最多导致重弹，不影响主链路） */
function writeNotifiedIds(today: string, ids: Set<string>): void {
  try {
    sessionStorage.setItem(DOT_ALERT_NOTIFIED_KEY, JSON.stringify({ date: today, ids: [...ids] }))
  } catch { /* 忽略存储异常 */ }
}

export function useTradingAlerts() {
  const router = useRouter()
  /** 当前未读条数（留给后续铃铛角标，本轮宿主只用弹窗） */
  const unreadCountRef = ref(0)

  let pollTimer: ReturnType<typeof setInterval> | null = null
  let settleTimer: ReturnType<typeof setTimeout> | null = null
  /** tick 防重入：接口慢于轮询间隔时避免并发查询 */
  let running = false
  /** 首轮基线是否已建立（未建立前只静默记录 uuid） */
  let primed = false
  /** 宿主是否存活：卸载后不再排下一条，防止定时器越界 */
  let alive = false
  /** 待展示队列（同一时刻只展示队首） */
  const queue: DoTAlertItem[] = []
  let showing = false
  /** 已入队的提醒 uuid（内存 + sessionStorage 双份，热路径读内存） */
  const notifiedIds = new Set<string>()

  /** 标记已读（点击通知体或「已读」按钮）；失败静默，下一轮未读列表仍会兜底 */
  async function handleRead(alert: DoTAlertItem): Promise<void> {
    try {
      await readDoTAlert(alert.id)
      unreadCountRef.value = Math.max(0, unreadCountRef.value - 1)
    } catch {
      /* 请求封装已统一提示错误，这里不再弹消息 */
    }
  }

  /** 静音同归属同条件的当日提醒（默认 30 分钟，与后端默认值一致） */
  async function handleMute(alert: DoTAlertItem): Promise<void> {
    try {
      await muteDoTAlert(alert.id, { minutes: DOT_ALERT_DEFAULT_MUTE_MIN })
    } catch {
      /* 静默处理 */
    }
  }

  /** 「前往处理」：记录类带 recordId + 方向自动开抽屉；监听类按是否做T中分流到做T页 / 关注股票页 */
  function buildTarget(alert: DoTAlertItem): { path: string; query: Record<string, string> } {
    const query: Record<string, string> = { stockCode: alert.stockCode }
    if (alert.stockName) query.stockName = alert.stockName
    if (alert.recordId) {
      query.recordId = String(alert.recordId)
      if (alert.direction) query.direction = alert.direction
      return { path: '/records/do-t', query }
    }
    // 监听类：仍在做T中的留在做T页；非做T监听已并入关注股票页
    if (alert.watchId && alert.hasActiveRecord) {
      query.entryType = 'WATCH'
      return { path: '/records/do-t', query }
    }
    return { path: '/investment/stocks', query: { rowType: 'DOT_WATCH', stockCode: alert.stockCode } }
  }

  /** 展示队首；关闭后延迟 300ms 再展示下一条，避免动画重叠 */
  function showNext(): void {
    if (!alive || showing || queue.length === 0) return
    const alert = queue.shift() as DoTAlertItem
    showing = true

    const levelMeta = DOT_ALERT_LEVEL_META[alert.level] ?? DOT_ALERT_LEVEL_META.info
    const conditionLabel
      = DOT_ALERT_CONDITION_META[alert.condition]?.label ?? alert.condition
    let handle: NotificationHandle | null = null
    let acted = false
    const close = (): void => {
      handle?.close()
    }
    /** 同一个通知只执行一次动作，避免「按钮点击 + onClose」重复调接口 */
    const act = (fn: () => void): void => {
      if (acted) return
      acted = true
      fn()
    }

    handle = ElNotification({
      title: `做T${levelMeta.label} · ${conditionLabel}`,
      message: h('div', { class: 'trading-alert-notification' }, [
        h(
          'div',
          { class: 'trading-alert-notification__stock' },
          `${alert.stockName || alert.stockCode}（${alert.stockCode}）`,
        ),
        h('div', { class: 'trading-alert-notification__message' }, alert.message),
        h('div', { class: 'trading-alert-notification__actions' }, [
          h(
            ElButton,
            {
              type: 'primary',
              size: 'small',
              onClick: (event: Event) => {
                event.stopPropagation()
                act(() => {
                  void handleRead(alert)
                  close()
                  void router.push(buildTarget(alert))
                })
              },
            },
            () => '前往处理',
          ),
          h(
            ElButton,
            {
              size: 'small',
              onClick: (event: Event) => {
                event.stopPropagation()
                act(() => {
                  void handleMute(alert)
                  close()
                })
              },
            },
            () => `静音${DOT_ALERT_DEFAULT_MUTE_MIN}分钟`,
          ),
        ]),
      ]),
      type: levelMeta.notifyType,
      duration: alert.level === 'info' ? 10_000 : 0,
      position: 'top-right',
      showClose: true,
      onClose: () => {
        // 手动关闭未操作时视为已读，避免未读数长期挂起
        if (!acted) {
          acted = true
          void handleRead(alert)
        }
        showing = false
        if (alive) {
          settleTimer = setTimeout(() => { void showNext() }, 300)
        }
      },
    })
  }

  /** 新提醒入队并尝试展示（接口默认 triggered_at DESC，翻转保证先后顺序） */
  function enqueue(list: DoTAlertItem[]): void {
    const today = toLocalDateStr(new Date())
    list.slice().reverse().forEach((item) => {
      if (notifiedIds.has(item.id)) return
      notifiedIds.add(item.id)
      queue.push(item)
    })
    writeNotifiedIds(today, notifiedIds)
    showNext()
  }

  /** 单轮轮询：拉今日未读，首轮建基线，之后只入队新 uuid */
  async function pollAlerts(): Promise<void> {
    if (running) return
    running = true
    try {
      const res = await getDoTAlerts({
        unread: 1,
        since: todayStartIso(),
        limit: DOT_ALERT_FETCH_LIMIT,
      })
      if (res.code !== 0 || !Array.isArray(res.data)) return
      const list = res.data
      unreadCountRef.value = list.length

      const today = toLocalDateStr(new Date())
      if (!primed) {
        // 跨天/首次：以存储为准重建集合；登录前的存量未读只静默不弹
        const stored = readNotifiedIds(today)
        list.forEach((item) => {
          notifiedIds.add(item.id)
          stored.forEach((id) => notifiedIds.add(id))
        })
        writeNotifiedIds(today, notifiedIds)
        primed = true
        return
      }

      enqueue(list.filter((item) => !notifiedIds.has(item.id)))
    } catch {
      /* 网络异常静默，下一轮重试，避免轮询类噪音打扰用户 */
    } finally {
      running = false
    }
  }

  /** 启动轮询（AppLayout 内宿主挂载时调用，登录态下生效） */
  function startAlerts(): void {
    if (pollTimer) return
    alive = true
    const today = toLocalDateStr(new Date())
    readNotifiedIds(today).forEach((id) => notifiedIds.add(id))
    void pollAlerts()
    pollTimer = setInterval(() => {
      void pollAlerts()
    }, DOT_ALERT_POLL_INTERVAL_MS)
  }

  /** 停止轮询并清理定时器（宿主卸载/退出登录时调用，防止内存泄漏） */
  function stopAlerts(): void {
    alive = false
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (settleTimer) {
      clearTimeout(settleTimer)
      settleTimer = null
    }
    queue.length = 0
    showing = false
    running = false
    primed = false
  }

  return {
    unreadCountRef,
    startAlerts,
    stopAlerts,
  }
}
