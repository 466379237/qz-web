/**
 * 个人复盘 - 复盘提醒收集器
 * 进入页面 / 切股时多个数据源（股池、行情、快照、AI 结果）异步就绪，
 * 各自触发的提醒弹窗（多模式提醒 / 冻结上涨 / 跌破价格线 / 市场状态确认）
 * 会在数百毫秒内叠加弹出、互不统一。本收集器将其统一入队，
 * 收集窗口结束后以「一个汇总弹窗」分区展示，各区块保留原操作语义；
 * 动作逻辑仍留在原 composable（经 registerReminderHandler 注册），收集器只做编排。
 */
import { ref, onUnmounted } from 'vue'

/** 收集窗口时长：首个提醒入队后等待该时长再打开汇总弹窗，窗口内入队的提醒合并展示 */
const COLLECT_WINDOW_MS = 1500

/**
 * @returns {{
 *   pendingReminders: import('vue').Ref<Array>,
 *   remindersDialogVisible: import('vue').Ref<boolean>,
 *   collectReminder: (item: object) => void,
 *   registerReminderHandler: (kind: string, handler: Function) => void,
 *   handleReminderAction: (reminder: object, action: string) => Promise<void>,
 *   closeRemindersDialog: () => void,
 * }}
 */
export function useReviewReminders() {
  /** 待展示提醒项（汇总弹窗分区渲染；弹窗打开期间新入队项实时追加显示） */
  const pendingReminders = ref([])
  /** 汇总弹窗显隐 */
  const remindersDialogVisible = ref(false)
  /** 收集窗口定时器 */
  let collectTimer = null
  /** 自增 id（区块 :key） */
  let seq = 0
  /** 各 kind 的动作处理器（确认/跳过行为由原 composable 注册） */
  const handlers = new Map()

  /**
   * 提醒入队：{ kind, level, title, message, payload }
   * - kind：notice（纯提醒）/ frozenRisen / priceBroken / marketStatus
   * - level：error / warning / info（弹窗内 error 排前）
   */
  function collectReminder(item) {
    if (!item?.kind) return
    pendingReminders.value.push({ id: ++seq, handled: false, ...item })
    // 弹窗已打开：追加项经响应式数组实时显示，无需重新计时
    if (remindersDialogVisible.value) return
    // 首个提醒启动收集窗口，窗口内后续提醒并入同一弹窗
    if (collectTimer == null) {
      collectTimer = setTimeout(() => {
        collectTimer = null
        if (pendingReminders.value.length > 0) remindersDialogVisible.value = true
      }, COLLECT_WINDOW_MS)
    }
  }

  /** 注册指定 kind 的动作处理器（handler(reminder, action)，action ∈ confirm | skip） */
  function registerReminderHandler(kind, handler) {
    handlers.set(kind, handler)
  }

  /** 执行区块动作：handler 执行完毕后标记 handled（区块置灰、按钮禁用）；skip 同样标记（用户已决策） */
  async function handleReminderAction(reminder, action) {
    if (!reminder || reminder.handled) return
    const handler = handlers.get(reminder.kind)
    try {
      await handler?.(reminder, action)
    } finally {
      reminder.handled = true
    }
  }

  /** 关闭汇总弹窗：清空已展示列表，下一轮收集重新开始 */
  function closeRemindersDialog() {
    remindersDialogVisible.value = false
    pendingReminders.value = []
  }

  onUnmounted(() => {
    if (collectTimer != null) {
      clearTimeout(collectTimer)
      collectTimer = null
    }
  })

  return {
    pendingReminders,
    remindersDialogVisible,
    collectReminder,
    registerReminderHandler,
    handleReminderAction,
    closeRemindersDialog,
  }
}
