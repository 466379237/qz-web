/**
 * 全局提示系统常量
 * 覆盖两类提醒：定时任务执行完成提示 + 待办计划定时弹框提醒
 */

/** 默认待办提醒时间点（配置缺失/停用/非法时回退） */
export const DEFAULT_PLAN_REMIND_TIMES = ['10:00', '14:30']

/** 提醒时间配置键（sys_configs.config_key） */
export const PLAN_REMIND_TIMES_CONFIG_KEY = 'plan_remind_times'

/** 定时任务执行状态轮询间隔（毫秒） */
export const SCHEDULE_POLL_INTERVAL_MS = 60_000

/** 待办提醒时间点检查间隔（毫秒） */
export const REMIND_TICK_INTERVAL_MS = 30_000

/** 提醒时间配置刷新间隔（毫秒），保证设置页修改后能在合理时间内生效 */
export const REMIND_CONFIG_REFRESH_MS = 5 * 60_000

/** sessionStorage：当天已弹框提示过的定时任务规则 id 集合 */
export const SCHEDULE_EXEC_NOTIFIED_KEY = 'schedule_exec_notified'

/** localStorage：每天每个提醒时间点是否已触发（格式 { "YYYY-MM-DD": ["HH:mm"] }） */
export const PLAN_REMIND_LAST_KEY = 'plan_remind_last'

/** localStorage：当天已弹框通知过的 AI 分析 id（格式 { date, ids: number[] }），跨天失效 */
export const AI_ANALYSIS_NOTIFIED_KEY = 'ai_analysis_notified'
