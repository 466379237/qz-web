/**
 * 全局提示系统组合式函数
 * 覆盖三类提醒：
 * 1. 定时任务执行完成提示 — 60s 轮询规则列表，发现今日新执行完成的规则弹中央弹框
 * 2. 待办计划定时提醒 — 到配置时间点（默认 10:00 / 14:30）查询当日 PENDING 计划并弹框
 * 3. 今日盯盘 AI 分析结果通知 — 60s 轮询 scheduled_ai_runs，发现新生成的分析弹独立弹框
 *
 * 为什么用前端轮询而非后端推送：后端 scheduledPlanRunner 执行后仅更新
 * runStatus/statusDate / scheduled_ai_runs，前端轮询即可低成本检测，
 * 无需引入 WebSocket / 通知表。
 */
import { ref } from 'vue'
import { getScheduledPlans, getScheduledAiRuns, type ScheduledPlanListResult } from '@/api/scheduledPlan'
import { getWeeklyPlans } from '@/api/weeklyPlan'
import { getSysConfigByKey } from '@/api/sysConfig'
import { isAiEvaluationWindow } from '@/utils/marketSession'
import type { ScheduledPlan, WeeklyPlan, ScheduledAiRun } from '@/types'
import {
  DEFAULT_PLAN_REMIND_TIMES,
  PLAN_REMIND_TIMES_CONFIG_KEY,
  SCHEDULE_POLL_INTERVAL_MS,
  REMIND_TICK_INTERVAL_MS,
  REMIND_CONFIG_REFRESH_MS,
  SCHEDULE_EXEC_NOTIFIED_KEY,
  PLAN_REMIND_LAST_KEY,
  AI_ANALYSIS_NOTIFIED_KEY,
} from '@/constants/planReminder'

/** 本地日期 YYYY-MM-DD（与项目日期规范一致，禁止 ISO 字符串） */
function toLocalDateStr(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 本地时刻 HH:mm（零填充，保证字符串字典序比较等价于时间比较） */
function toHmStr(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

/** 读取当天已弹框提示过的定时任务规则 id 集合（跨天自动失效） */
function readNotifiedIds(today: string): Set<number> {
  try {
    const raw = sessionStorage.getItem(SCHEDULE_EXEC_NOTIFIED_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as { date: string; ids: number[] }
    if (parsed.date !== today) return new Set()
    return new Set(parsed.ids || [])
  } catch {
    return new Set()
  }
}

/** 持久化当天已提示的规则 id 集合（sessionStorage：刷新不重弹） */
function writeNotifiedIds(today: string, ids: Set<number>) {
  try {
    sessionStorage.setItem(
      SCHEDULE_EXEC_NOTIFIED_KEY,
      JSON.stringify({ date: today, ids: [...ids] }),
    )
  } catch { /* 存储异常时忽略，最多导致重复弹框，不影响主流程 */ }
}

/** 读取当天已触发的提醒时间点列表 */
function readTriggeredTimes(today: string): string[] {
  try {
    const raw = localStorage.getItem(PLAN_REMIND_LAST_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Record<string, string[]>
    return parsed[today] || []
  } catch {
    return []
  }
}

/** 持久化当天已触发的提醒时间点（localStorage：跨刷新去重） */
function writeTriggeredTimes(today: string, times: string[]) {
  try {
    const raw = localStorage.getItem(PLAN_REMIND_LAST_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
    // 只保留当天记录，避免历史数据无限累积
    parsed[today] = times
    localStorage.setItem(PLAN_REMIND_LAST_KEY, JSON.stringify(parsed))
  } catch { /* 忽略存储异常 */ }
}

/** 解析配置值为 HH:mm 列表；非法格式过滤，全非法返回空数组（调用方回退默认） */
function parseRemindTimes(value: unknown): string[] {
  if (typeof value !== 'string') return []
  return value
    .split(',')
    .map(s => s.trim())
    .filter(s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s))
}

/** 读取当天已通知过的 AI 分析 id 集合（跨天自动失效） */
function readNotifiedAiIds(today: string): Set<number> {
  try {
    const raw = localStorage.getItem(AI_ANALYSIS_NOTIFIED_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as { date: string; ids: number[] }
    if (parsed.date !== today) return new Set()
    return new Set(parsed.ids || [])
  } catch {
    return new Set()
  }
}

/** 持久化当天已通知过的 AI 分析 id 集合（localStorage：跨刷新去重） */
function writeNotifiedAiIds(today: string, ids: Set<number>) {
  try {
    localStorage.setItem(
      AI_ANALYSIS_NOTIFIED_KEY,
      JSON.stringify({ date: today, ids: [...ids] }),
    )
  } catch { /* 忽略存储异常，最多重复弹框一次 */ }
}

export function usePlanReminder() {
  /** 定时任务执行弹框：待展示的已执行规则列表 */
  const scheduleExecPlansRef = ref<ScheduledPlan[]>([])
  const scheduleExecVisibleRef = ref(false)

  /** 待办计划弹框：当日 PENDING 计划列表 */
  const pendingPlansRef = ref<WeeklyPlan[]>([])
  const pendingVisibleRef = ref(false)

  /** AI 分析通知弹框：今日新生成的 AI 分析结果列表 */
  const aiAnalysisItemsRef = ref<ScheduledAiRun[]>([])
  const aiAnalysisVisibleRef = ref(false)

  /** 当前生效的提醒时间点（从 sys_configs 读取，回退默认值） */
  const remindTimesRef = ref<string[]>([...DEFAULT_PLAN_REMIND_TIMES])

  let scheduleTimer: ReturnType<typeof setInterval> | null = null
  let remindTimer: ReturnType<typeof setInterval> | null = null
  let configTimer: ReturnType<typeof setInterval> | null = null
  let aiAnalysisTimer: ReturnType<typeof setInterval> | null = null
  /* tick 防重入标志：接口慢于轮询间隔时避免并发查询 */
  let remindRunning = false
  let aiRunning = false

  /**
   * 轮询①：检测今日新执行完成的定时任务
   * 首次轮询同样检测——用户登录前已执行完的任务也提示一次，
   * sessionStorage 按"日期+规则id"去重保证同会话只提示一次
   */
  async function pollScheduleExec() {
    try {
      const res = await getScheduledPlans()
      const data = res.data as ScheduledPlanListResult | undefined
      if (res.code !== 0 || !data?.list) return
      const today = toLocalDateStr(new Date())
      const notified = readNotifiedIds(today)
      // 排除 AI_ANALYSIS：其执行结果由「今日盯盘 AI 分析」独立通知弹框承载，
      // 不再触发通用的「定时任务执行完成」弹框，避免重复打扰
      const newlyDone = data.list.filter(
        r => r.taskType !== 'AI_ANALYSIS'
          && r.runStatus === 'DONE'
          && r.statusDate === today
          && !notified.has(r.id),
      )
      if (newlyDone.length === 0) return
      newlyDone.forEach(r => notified.add(r.id))
      writeNotifiedIds(today, notified)
      // 弹框已打开时追加新项，未打开时直接展示
      scheduleExecPlansRef.value = [...scheduleExecPlansRef.value, ...newlyDone]
      scheduleExecVisibleRef.value = true
    } catch {
      /* 轮询失败静默，下一轮重试，避免打扰用户 */
    }
  }

  /**
   * 轮询③：检测今日新生成的 AI 盯盘分析结果
   * 首次轮询同样检测——登录前已生成的分析也提示一次。
   * 去重依据 scheduled_ai_runs.id（自增主键，稳定可靠），localStorage 跨刷新去重。
   */
  async function pollAiAnalysis() {
    if (aiRunning) return
    // 收盘后/非交易日不再弹过时的盯盘通知：当日分析只在交易时段内有参考意义
    if (!isAiEvaluationWindow()) return
    aiRunning = true
    try {
      const res = await getScheduledAiRuns()
      if (res.code !== 0) return
      const list: ScheduledAiRun[] = res.data || []
      const today = toLocalDateStr(new Date())
      const notified = readNotifiedAiIds(today)
      const newlyDone = list.filter(
        r => r.status === 'DONE' && !notified.has(r.id),
      )
      if (newlyDone.length === 0) return
      newlyDone.forEach(r => notified.add(r.id))
      writeNotifiedAiIds(today, notified)
      aiAnalysisItemsRef.value = [...aiAnalysisItemsRef.value, ...newlyDone]
      aiAnalysisVisibleRef.value = true
    } catch {
      /* 轮询失败静默，下一轮重试 */
    } finally {
      aiRunning = false
    }
  }

  /** AI 分析弹框关闭/「知道了」后清空待读列表（父组件透传弹框 emit） */
  function markAiAnalysisSeen() {
    aiAnalysisItemsRef.value = []
  }

  /** 刷新提醒时间点配置（启动时 + 每 5 分钟） */
  async function refreshRemindTimes() {
    try {
      const res = await getSysConfigByKey(PLAN_REMIND_TIMES_CONFIG_KEY)
      // 配置不存在（code 1005）或停用时回退默认值
      if (res.code === 0 && res.data?.enabled) {
        const times = parseRemindTimes(res.data.configValue)
        if (times.length > 0) {
          remindTimesRef.value = times
          return
        }
      }
    } catch {
      /* 网络异常回退默认 */
    }
    remindTimesRef.value = [...DEFAULT_PLAN_REMIND_TIMES]
  }

  /** 查询当日 PENDING 计划，有则弹框 */
  async function checkPendingPlans() {
    try {
      const res = await getWeeklyPlans({
        planDate: toLocalDateStr(new Date()),
        status: 'PENDING',
        pageSize: 100,
      })
      if (res.code !== 0) return
      const list = res.data?.list || []
      if (list.length === 0) return
      pendingPlansRef.value = list
      pendingVisibleRef.value = true
    } catch {
      /* 查询失败静默 */
    }
  }

  /**
   * 轮询②：检查是否到达提醒时间点
   * 当前时刻 >= 提醒时间且该时段今天未触发 → 标记后查询待办计划
   * （错过的时段在下次 tick 补触发一次，localStorage 保证每天每时段最多一次）
   */
  async function tickRemind() {
    if (remindRunning) return
    remindRunning = true
    try {
      const today = toLocalDateStr(new Date())
      const now = toHmStr(new Date())
      const triggered = readTriggeredTimes(today)
      let changed = false
      for (const t of remindTimesRef.value) {
        if (now >= t && !triggered.includes(t)) {
          triggered.push(t)
          changed = true
          await checkPendingPlans()
        }
      }
      if (changed) writeTriggeredTimes(today, triggered)
    } finally {
      remindRunning = false
    }
  }

  /** 启动全部轮询（AppLayout 挂载时调用） */
  function startReminder() {
    if (scheduleTimer || remindTimer) return
    void pollScheduleExec()
    void refreshRemindTimes()
    void tickRemind()
    void pollAiAnalysis()
    scheduleTimer = setInterval(() => { void pollScheduleExec() }, SCHEDULE_POLL_INTERVAL_MS)
    remindTimer = setInterval(() => { void tickRemind() }, REMIND_TICK_INTERVAL_MS)
    configTimer = setInterval(() => { void refreshRemindTimes() }, REMIND_CONFIG_REFRESH_MS)
    aiAnalysisTimer = setInterval(() => { void pollAiAnalysis() }, SCHEDULE_POLL_INTERVAL_MS)
  }

  /** 停止全部轮询并清理定时器（AppLayout 卸载时调用，防止内存泄漏） */
  function stopReminder() {
    if (scheduleTimer) { clearInterval(scheduleTimer); scheduleTimer = null }
    if (remindTimer) { clearInterval(remindTimer); remindTimer = null }
    if (configTimer) { clearInterval(configTimer); configTimer = null }
    if (aiAnalysisTimer) { clearInterval(aiAnalysisTimer); aiAnalysisTimer = null }
  }

  /** 待办弹框内处理完一条计划后从列表移除（父组件透传弹框 emit） */
  function removePendingPlan(planId: number) {
    pendingPlansRef.value = pendingPlansRef.value.filter(p => p.id !== planId)
    if (pendingPlansRef.value.length === 0) {
      pendingVisibleRef.value = false
    }
  }

  return {
    scheduleExecPlansRef,
    scheduleExecVisibleRef,
    pendingPlansRef,
    pendingVisibleRef,
    aiAnalysisItemsRef,
    aiAnalysisVisibleRef,
    markAiAnalysisSeen,
    remindTimesRef,
    startReminder,
    stopReminder,
    removePendingPlan,
  }
}
