import { computed, onUnmounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { getSysConfigByKey } from '@/api/sysConfig'
import { getTrainingMinutes } from '@/api/training'
import {
  TRAINING_HALF_DURATION_DEFAULT,
  TRAINING_HALF_DURATION_OPTIONS,
  TRAINING_HALF_DURATION_STORAGE_KEY,
  TRAINING_MINUTE_BARS_PER_HALF,
  TRAINING_MINUTE_FLAG_KEY,
  TRAINING_PLAY_BASE_MS,
  TRAINING_TRADE_PAUSE_SEC,
} from '@/constants/training'
import type { TrainingMinuteSeries, TrainingMinuteTrigger, TrainingSessionView } from '@/types'

/** 播放阶段：waitingConfirm / tradePause 由 B2/B3 接入，B1 先占位保证状态机完整 */
export type TrainingPlayPhase =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'tradePause'
  | 'waitingConfirm'
  | 'settling'

/** 场次：上午 09:30–11:30 / 下午 13:00–15:00 */
export type TrainingSessionHalf = 'AM' | 'PM'

interface PlaybackOptions {
  view: Ref<TrainingSessionView | null>
  loading: Ref<boolean>
  /** 推进一个交易日（沿用 useTrainingSession.advance，服务端撮合） */
  advance: (days: 1 | 5) => Promise<void>
}

/** 读取本地偏好的半场时长（只影响播放手感） */
function readStoredDuration(): number {
  try {
    const raw = Number(localStorage.getItem(TRAINING_HALF_DURATION_STORAGE_KEY))
    if (TRAINING_HALF_DURATION_OPTIONS.includes(raw)) return raw
  } catch {
    /* 隐私模式等场景忽略 */
  }
  return TRAINING_HALF_DURATION_DEFAULT
}

/**
 * 训练分时播放引擎（纯前端节拍器）
 *
 * 职责边界：
 *   - 只负责「把服务端已返回的当日 5 分钟档按时间揭示」，不产生任何成交；
 *   - 两场播完才调一次 advance(1)，撮合与账户变更仍完全由服务端负责；
 *   - 分时不可用（开关关闭/该日无数据）时自动降级为原「日K一天一跳」，不阻塞训练。
 *
 * 为什么用时间驱动而不是每档 setTimeout：
 *   请求/渲染抖动会让固定间隔累计漂移，2 分钟半场可能变成 2 分半；
 *   这里用「已过时间 ÷ 每档时长」算目标档位，暂停恢复也不会累积误差。
 */
export function useTrainingPlayback(options: PlaybackOptions) {
  const enabled = ref(false)
  const flagLoaded = ref(false)
  const mode = ref<'minute' | 'daily'>('minute')
  const phase = ref<TrainingPlayPhase>('idle')
  const half = ref<TrainingSessionHalf>('AM')
  /** 当前半场内已揭示到第几档（-1 = 尚无） */
  const index = ref(-1)
  const series = ref<TrainingMinuteSeries | null>(null)
  const minuteLoading = ref(false)
  const minuteError = ref('')
  const halfDurationSec = ref(readStoredDuration())

  let tickTimer: ReturnType<typeof setInterval> | null = null
  let dailyTimer: ReturnType<typeof setInterval> | null = null
  let tradeTimer: ReturnType<typeof setInterval> | null = null
  let loopStartAt = 0
  let dailyBusy = false
  /** 交易暂停剩余秒数（0 = 未在交易暂停） */
  const tradePauseRemain = ref(0)
  /** 当前待用户确认的触价提示（同一档多条合并展示） */
  const activeTriggers = ref<TrainingMinuteTrigger[]>([])
  /** 当日待触发的提示（后端预计算，按时间升序） */
  let pendingTriggers: TrainingMinuteTrigger[] = []
  const firedTriggerKeys = new Set<string>()

  const sessionUuid = computed(() => options.view.value?.session.uuid || '')
  const cursorDate = computed(() => options.view.value?.session.cursorDate || '')
  const ended = computed(() => options.view.value?.session.status === 'ENDED')
  const isPlaying = computed(() => phase.value === 'playing')
  const isBusy = computed(() => phase.value === 'settling' || minuteLoading.value)
  const canPlay = computed(() => !!options.view.value && !ended.value && !isBusy.value)
  const canAdvance = computed(() => !isPlaying.value && phase.value !== 'settling')

  /** 每档实际停留毫秒 */
  const perBucketMs = computed(() => (halfDurationSec.value * 1000) / TRAINING_MINUTE_BARS_PER_HALF)
  /** 已揭示档数（全天 0–48） */
  const revealedCount = computed(() => {
    if (!series.value || index.value < 0) return 0
    const withinHalf = Math.min(index.value + 1, TRAINING_MINUTE_BARS_PER_HALF)
    return half.value === 'AM' ? withinHalf : TRAINING_MINUTE_BARS_PER_HALF + withinHalf
  })
  const revealedPoints = computed(() => (series.value ? series.value.points.slice(0, revealedCount.value) : []))
  const currentPoint = computed(() => revealedPoints.value[revealedPoints.value.length - 1] || null)
  const currentPrice = computed(() => currentPoint.value?.close ?? null)
  const synthetic = computed(() => !!series.value?.synthetic)
  const clockText = computed(() => {
    if (!series.value) return '09:30'
    if (half.value === 'AM') return currentPoint.value?.time || '09:30'
    return currentPoint.value?.time || '13:00'
  })
  const halfLabel = computed(() => (half.value === 'AM' ? '上半场 09:30–11:30' : '下半场 13:00–15:00'))
  /** 全天进度（0–1），用于进度条 */
  const dayProgress = computed(() => revealedCount.value / 48)
  const canUseMinute = computed(() => enabled.value)

  function stopTick(): void {
    if (tickTimer) {
      clearInterval(tickTimer)
      tickTimer = null
    }
  }

  function stopDaily(): void {
    if (dailyTimer) {
      clearInterval(dailyTimer)
      dailyTimer = null
    }
  }

  function stopTradeTimer(): void {
    if (tradeTimer) {
      clearInterval(tradeTimer)
      tradeTimer = null
    }
    tradePauseRemain.value = 0
  }

  function stopAll(): void {
    stopTick()
    stopDaily()
  }

  /** 读取分时开关；接口失败按关闭处理（安全降级，不影响既有训练） */
  async function loadFlag(): Promise<void> {
    if (flagLoaded.value) return
    try {
      const res = await getSysConfigByKey(TRAINING_MINUTE_FLAG_KEY)
      const value = String(res?.data?.configValue ?? res?.data?.config_value ?? '').toLowerCase()
      enabled.value = value === 'true' || value === '1'
    } catch {
      enabled.value = false
    } finally {
      flagLoaded.value = true
    }
  }

  async function ensureSeries(date: string): Promise<boolean> {
    if (!date || !sessionUuid.value) return false
    if (series.value && series.value.date === date) return true
    minuteLoading.value = true
    minuteError.value = ''
    try {
      const res = await getTrainingMinutes(sessionUuid.value, date)
      if (res.code !== 0 || !res.data || !res.data.points?.length) {
        minuteError.value = res.message || '该日暂无分时数据'
        series.value = null
        return false
      }
      series.value = res.data
      pendingTriggers = res.data.triggers || []
      firedTriggerKeys.clear()
      activeTriggers.value = []
      return true
    } catch (error: any) {
      minuteError.value = error?.message || '分时加载失败'
      series.value = null
      return false
    } finally {
      minuteLoading.value = false
    }
  }

  /** 分钟节拍：按已过时间推算应揭示到第几档 */
  function startTick(): void {
    stopTick()
    tickTimer = setInterval(() => {
      if (phase.value !== 'playing' || mode.value !== 'minute') return
      const target = Math.floor((performance.now() - loopStartAt) / perBucketMs.value)
      if (target >= TRAINING_MINUTE_BARS_PER_HALF) {
        index.value = TRAINING_MINUTE_BARS_PER_HALF - 1
        finishHalf()
        return
      }
      if (target > index.value) {
        index.value = target
        // 揭示到新档位后立即检查是否触价；命中则暂停并等待用户关闭提示
        checkTriggers()
      }
    }, 80)
  }

  /**
   * 检查当前已揭示档位是否命中后端预计算的触价点
   * 同一档多条合并成一个弹窗，避免连续打断；每单每档只提示一次
   */
  function checkTriggers(): void {
    if (phase.value !== 'playing' || !pendingTriggers.length) return
    const lastTime = currentPoint.value?.time
    if (!lastTime) return
    const due = pendingTriggers.filter((item) => {
      const key = `${item.orderId}:${item.time}`
      return !firedTriggerKeys.has(key) && item.time <= lastTime
    })
    if (!due.length) return
    for (const item of due) firedTriggerKeys.add(`${item.orderId}:${item.time}`)
    activeTriggers.value = due
    stopAll()
    phase.value = 'waitingConfirm'
  }

  /** 关闭触价提示后从下一档继续播放（当前档已展示过，不重复停留） */
  function acknowledgeTriggers(): void {
    if (phase.value !== 'waitingConfirm') return
    activeTriggers.value = []
    phase.value = 'playing'
    loopStartAt = performance.now() - (index.value + 1) * perBucketMs.value
    startTick()
  }

  /** 日K兜底：分时不可用时保持原有「一天一跳」的体验 */
  function startDaily(): void {
    mode.value = 'daily'
    phase.value = 'playing'
    stopTick()
    stopDaily()
    dailyTimer = setInterval(async () => {
      if (phase.value !== 'playing' || mode.value !== 'daily' || dailyBusy) return
      dailyBusy = true
      try {
        await options.advance(1)
        if (ended.value) {
          phase.value = 'idle'
          stopDaily()
        }
      } finally {
        dailyBusy = false
      }
    }, TRAINING_PLAY_BASE_MS)
  }

  /** 半场结束：上午→下午无缝切换；下午→结算一次（唯一一次 advance） */
  async function finishHalf(): Promise<void> {
    stopTick()
    if (half.value === 'AM') {
      half.value = 'PM'
      index.value = -1
      loopStartAt = performance.now()
      startTick()
      return
    }
    phase.value = 'settling'
    try {
      await options.advance(1)
    } finally {
      half.value = 'AM'
      index.value = -1
      series.value = null
      phase.value = 'idle'
    }
  }

  /** 打开交易弹窗：播放中则暂停，10 秒倒计时结束自动恢复（需求） */
  function pauseForTrade(): void {
    if (phase.value === 'tradePause') {
      // 重复打开只重置倒计时，避免「越点越快」
      tradePauseRemain.value = TRAINING_TRADE_PAUSE_SEC
      return
    }
    if (phase.value !== 'playing') return
    stopAll()
    phase.value = 'tradePause'
    tradePauseRemain.value = TRAINING_TRADE_PAUSE_SEC
    tradeTimer = setInterval(() => {
      tradePauseRemain.value -= 1
      if (tradePauseRemain.value <= 0) resumeFromTrade()
    }, 1000)
  }

  /** 关闭交易弹窗或倒计时结束：恢复到暂停前的播放状态 */
  function resumeFromTrade(): void {
    if (phase.value !== 'tradePause') return
    stopTradeTimer()
    phase.value = 'playing'
    if (mode.value === 'minute') {
      loopStartAt = performance.now() - index.value * perBucketMs.value
      startTick()
    } else {
      startDaily()
    }
  }

  /** 播/暂停切换 */
  async function toggle(): Promise<void> {
    if (phase.value === 'playing') {
      stopAll()
      phase.value = 'paused'
      return
    }
    if (phase.value === 'settling' || phase.value === 'waitingConfirm') return
    if (!canPlay.value) return

    // 交易暂停态再次点击视为提前恢复
    if (phase.value === 'tradePause') {
      resumeFromTrade()
      return
    }

    // 开关关闭时不发任何分时请求，直接走原日K播放（零新链路）
    if (!enabled.value) {
      startDaily()
      return
    }

    mode.value = 'minute'
    phase.value = 'playing'
    const ok = await ensureSeries(cursorDate.value)
    if (!ok) {
      // 分时不可用：降级日K播放，并在 UI 上提示原因
      startDaily()
      return
    }
    if (phase.value !== 'playing') return // 等待期间被暂停
    // index=-1（尚未揭示）时不能让起点落到未来，否则首档会晚一个节拍
    loopStartAt = performance.now() - Math.max(0, index.value) * perBucketMs.value
    startTick()
  }

  /** 修改半场时长（播放中按当前档位重新对齐，不跳档） */
  function setHalfDuration(seconds: number): void {
    if (!TRAINING_HALF_DURATION_OPTIONS.includes(seconds)) return
    halfDurationSec.value = seconds
    try {
      localStorage.setItem(TRAINING_HALF_DURATION_STORAGE_KEY, String(seconds))
    } catch {
      /* 忽略存储失败 */
    }
    if (phase.value === 'playing' && mode.value === 'minute') {
      loopStartAt = performance.now() - index.value * perBucketMs.value
    }
  }

  /**
   * 手动推进（下一日 / 快进 5 日）
   * 播放中禁止推进；推进后清空当前日分时，等待下一次播放重新加载
   */
  async function handleAdvance(days: 1 | 5): Promise<void> {
    if (!canAdvance.value) return
    stopAll()
    phase.value = 'settling'
    try {
      await options.advance(days)
    } finally {
      series.value = null
      half.value = 'AM'
      index.value = -1
      phase.value = 'idle'
    }
  }

  /** 停止并清空（新训练/离开会话） */
  function reset(): void {
    stopAll()
    stopTradeTimer()
    phase.value = 'idle'
    half.value = 'AM'
    index.value = -1
    series.value = null
    minuteError.value = ''
    activeTriggers.value = []
    pendingTriggers = []
    firedTriggerKeys.clear()
  }

  // 游标日变化（结算/手动推进/切换会话）→ 旧日分时立即作废，避免下一日误用旧曲线
  watch(cursorDate, (next, prev) => {
    if (next === prev) return
    stopAll()
    series.value = null
    half.value = 'AM'
    index.value = -1
    activeTriggers.value = []
    pendingTriggers = []
    firedTriggerKeys.clear()
    if (phase.value !== 'settling') phase.value = 'idle'
  })

  onUnmounted(() => {
    stopAll()
    stopTradeTimer()
  })

  return {
    enabled,
    flagLoaded,
    mode,
    phase,
    half,
    index,
    series,
    minuteLoading,
    minuteError,
    halfDurationSec,
    perBucketMs,
    tradePauseRemain,
    activeTriggers,
    revealedCount,
    revealedPoints,
    currentPoint,
    currentPrice,
    synthetic,
    clockText,
    halfLabel,
    dayProgress,
    isPlaying,
    isBusy,
    canPlay,
    canAdvance,
    canUseMinute,
    loadFlag,
    toggle,
    pauseForTrade,
    resumeFromTrade,
    acknowledgeTriggers,
    setHalfDuration,
    handleAdvance,
    reset,
  }
}
