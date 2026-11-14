/**
 * 个人复盘 - 复盘提醒收集器
 * 进入页面 / 切股时多个数据源（股池、行情、快照、AI 结果）异步就绪，
 * 各自触发的提醒弹窗（多模式提醒 / 冻结上涨 / 跌破价格线 / 市场状态确认）
 * 原先会在数百毫秒内叠加弹出、互不统一。本收集器将其统一入队，
 * 首项入队即打开「一个汇总弹窗」分区展示（后续项实时追加），各区块保留原操作语义；
 * 动作逻辑仍留在原 composable（经 registerReminderHandler 注册），收集器只做编排。
 *
 * 去重键生命周期：各域入队时带 dedupeSet/dedupeKey（与原来“入队即登记”一致），
 * 未真正处理（点确认/跳过）的提醒在「切走该股 / 页面卸载」时回滚去重键；
 * 直接关闭弹窗则先挂起（停在同一只股票不再重复弹，切走/刷新后仍可再提示）——
 * 否则提醒队列随页面卸载丢弃后只剩去重键，会导致“本次会话再也不弹、只有整页刷新才补弹”。
 */
import { ref, onUnmounted } from 'vue'

/**
 * @returns {{
 *   pendingReminders: import('vue').Ref<Array>,
 *   remindersDialogVisible: import('vue').Ref<boolean>,
 *   collectReminder: (item: object) => void,
 *   registerReminderHandler: (kind: string, handler: Function) => void,
 *   handleReminderAction: (reminder: object, action: string) => Promise<void>,
 *   closeRemindersDialog: () => void,
 *   discardRemindersForOtherStocks: (stockCode: string) => void,
 * }}
 */
export function useReviewReminders() {
  /** 待展示提醒项（汇总弹窗分区渲染；弹窗打开期间新入队项实时追加显示） */
  const pendingReminders = ref([])
  /** 汇总弹窗显隐（首项入队立即打开，不再等待收集窗口） */
  const remindersDialogVisible = ref(false)
  /** 自增 id（区块 :key） */
  let seq = 0
  /** 已关闭但未处理的提醒（保留去重键，切走该股 / 页面卸载时再回滚，用于“关闭后可再提示”） */
  const closedReminders = []
  /** 各 kind 的动作处理器（确认/跳过行为由原 composable 注册） */
  const handlers = new Map()

  /**
   * 提醒入队：{ kind, level, title, message, payload, dedupeSet?, dedupeKey? }
   * - kind：notice（纯提醒）/ frozenRisen / priceBroken / marketStatus
   * - level：error / warning / info（弹窗内 error 排前）
   * - dedupeSet + dedupeKey：该提醒已写入的会话级去重键，供“未处理就退场”时回滚
   */
  function collectReminder(item) {
    if (!item?.kind) return
    pendingReminders.value.push({ id: ++seq, handled: false, ...item })
    // 命中即弹：不再等 1500ms 收集窗口（等待期间页面重载会丢队列），
    // 后续提醒仍会实时追加到同一弹窗
    remindersDialogVisible.value = true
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

  /**
   * 回滚未处理提醒的会话去重键
   * @param {Array} list 待回滚的提醒项
   */
  function revokeUnhandledDedupe(list) {
    list.forEach((item) => {
      if (!item || item.handled) return
      if (item.dedupeSet && item.dedupeKey) item.dedupeSet.delete(item.dedupeKey)
    })
  }

  /**
   * 关闭汇总弹窗：清空已展示列表，下一轮收集重新开始。
   * 可操作项若未处理（直接关闭/点 X）先“挂起”而不是立即回滚去重键：
   * - 停在同一只股票时不再重复弹（避免 AI 进度轮询刷新后每 3s 重新弹一次）；
   * - 一旦切走该股 / 页面卸载，再回滚去重键，切回来仍能提示（关闭 ≠ 已处理）。
   * 纯提醒项视为已读，直接丢弃。
   */
  function closeRemindersDialog() {
    const parked = pendingReminders.value.filter(item => !item.handled && item.kind !== 'notice')
    if (parked.length) closedReminders.push(...parked)
    remindersDialogVisible.value = false
    pendingReminders.value = []
  }

  /**
   * 切股清场：移除属于其它股票的待展示/已关闭提醒并回滚去重键，
   * 避免上一只股票的提醒迟到弹在新股票上；切回原股票时可再次提示。
   * @param {string} stockCode 当前展示股票代码
   */
  function discardRemindersForOtherStocks(stockCode) {
    if (!stockCode) return
    const isOther = (item) => {
      const code = item?.payload?.stockCode
      return !!code && String(code) !== String(stockCode)
    }
    const keepPending = []
    const removed = []
    pendingReminders.value.forEach((item) => {
      if (isOther(item)) removed.push(item)
      else keepPending.push(item)
    })
    // 已关闭但未处理的提醒：切走该股后同样回滚去重键，下次切回来可再次提示
    const keepClosed = []
    closedReminders.forEach((item) => {
      if (isOther(item)) removed.push(item)
      else keepClosed.push(item)
    })
    closedReminders.length = 0
    closedReminders.push(...keepClosed)
    if (!removed.length) return
    revokeUnhandledDedupe(removed)
    pendingReminders.value = keepPending
    if (!keepPending.length) remindersDialogVisible.value = false
  }

  onUnmounted(() => {
    // 页面卸载（重载 / 切环节 / 关页签）时提醒还没被看到/处理：回滚去重键，
    // 保证下次进入能重新判定并提示，而不是“只剩去重键、永远不弹”
    revokeUnhandledDedupe([...pendingReminders.value, ...closedReminders])
    closedReminders.length = 0
  })

  return {
    pendingReminders,
    remindersDialogVisible,
    collectReminder,
    registerReminderHandler,
    handleReminderAction,
    closeRemindersDialog,
    discardRemindersForOtherStocks,
  }
}
