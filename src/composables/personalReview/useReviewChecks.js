/**
 * 个人复盘 - 关注股购入检查 / 渠道商持仓检查域
 * 从 usePersonalReview.js 抽离（拆分计划步骤 4）：
 * 两类检查的加载、AI 启动、人工决策更新、确认保存，及检查项 AI 进度轮询。
 */
import { ref, computed, watch, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getWatchlistPurchaseCheck,
  runWatchlistPurchaseCheckAi,
  saveWatchlistPurchaseCheck,
  getChannelHoldingCheck,
  runChannelHoldingCheckAi,
  saveChannelHoldingCheck,
} from '@/api/review'

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef} deps.reviewId 复盘 ID
 * @param {import('vue').ComputedRef<boolean>} deps.canPersonalReview AI 总览是否完成
 * @param {import('vue').ComputedRef<boolean>} deps.allDraft 是否所有持股都已编辑
 */
export function useReviewChecks({ reviewId, canPersonalReview, allDraft }) {
  /* ========== 关注股购入检查 ========== */

  const watchlistPurchaseCheck = ref(null)
  const purchaseCheckLoading = ref(false)
  const purchaseCheckAiLoading = ref(false)
  const purchaseCheckSaving = ref(false)
  const purchaseCheckLoaded = ref(false)

  /** 无候选或已确认 → 允许完成个人复盘 */
  const purchaseCheckReady = computed(() => {
    const check = watchlistPurchaseCheck.value
    if (!check) return false
    if (!Array.isArray(check.items) || check.items.length === 0) return true
    return check.status === 'CONFIRMED'
      && check.items.every((it) => Boolean(String(it.manualDecision || '').trim()))
  })

  /**
   * 加载关注股购入检查
   * @param {boolean} silent 静默模式（轮询用）：不触发 loading 状态与错误提示，避免轮询时面板闪烁
   */
  async function loadWatchlistPurchaseCheck(silent = false) {
    if (!reviewId.value) return
    if (!silent) purchaseCheckLoading.value = true
    try {
      const res = await getWatchlistPurchaseCheck(reviewId.value)
      if (res.code === 0) {
        watchlistPurchaseCheck.value = res.data
        purchaseCheckLoaded.value = true
      } else if (!silent) {
        ElMessage.error(res.message || '加载关注股购入检查失败')
      }
    } catch (e) {
      console.error('加载关注股购入检查失败:', e)
      if (!silent) ElMessage.error(e?.message || '加载关注股购入检查失败')
    } finally {
      if (!silent) purchaseCheckLoading.value = false
    }
  }

  /** 手动触发关注股 AI：后端为异步启动器（立即返回），进度通过轮询刷新 */
  async function runWatchlistPurchaseAi() {
    if (!reviewId.value) return
    purchaseCheckAiLoading.value = true
    try {
      const res = await runWatchlistPurchaseCheckAi(reviewId.value)
      if (res.code === 0) {
        watchlistPurchaseCheck.value = res.data
        maybeStartCheckPolling()
        ElMessage.success('AI 购入检查已在后台启动，结果将实时展示')
      } else {
        ElMessage.error(res.message || 'AI 购入检查启动失败')
      }
    } catch (e) {
      console.error('AI 购入检查失败:', e)
      ElMessage.error(e?.message || 'AI 购入检查失败')
      await loadWatchlistPurchaseCheck().catch(() => {})
    } finally {
      purchaseCheckAiLoading.value = false
    }
  }

  /** 本地更新单条人工决策 */
  function updatePurchaseCheckItem({ watchlistId, manualDecision, manualNote }) {
    const check = watchlistPurchaseCheck.value
    if (!check?.items) return
    const idx = check.items.findIndex((it) => Number(it.watchlistId) === Number(watchlistId))
    if (idx < 0) return
    check.items[idx] = {
      ...check.items[idx],
      manualDecision: manualDecision || '',
      manualNote: manualNote || '',
    }
    if (check.status === 'CONFIRMED') {
      check.status = 'AI_DONE'
    }
  }

  async function confirmWatchlistPurchaseCheck() {
    if (!reviewId.value || !watchlistPurchaseCheck.value) return
    const items = (watchlistPurchaseCheck.value.items || []).map((it) => ({
      watchlistId: it.watchlistId,
      stockCode: it.stockCode,
      manualDecision: it.manualDecision || '',
      manualNote: it.manualNote || '',
    }))
    purchaseCheckSaving.value = true
    try {
      const res = await saveWatchlistPurchaseCheck(reviewId.value, { items, confirm: true })
      if (res.code === 0) {
        watchlistPurchaseCheck.value = res.data
        ElMessage.success('关注股购入检查已确认')
      } else {
        ElMessage.error(res.message || '确认失败')
      }
    } catch (e) {
      console.error('确认关注股购入检查失败:', e)
      ElMessage.error(e?.message || '确认失败')
    } finally {
      purchaseCheckSaving.value = false
    }
  }

  // 全部持股草稿完成后加载购入检查
  watch(allDraft, (ready) => {
    if (ready && canPersonalReview.value && !purchaseCheckLoaded.value) {
      loadWatchlistPurchaseCheck()
    }
  })

  /* ========== 渠道商持仓检查 ========== */

  const channelHoldingCheck = ref(null)
  const channelHoldingCheckLoading = ref(false)
  const channelHoldingCheckAiLoading = ref(false)
  const channelHoldingCheckSaving = ref(false)
  const channelHoldingCheckLoaded = ref(false)

  /** 关注股购入检查已确认（无候选或 CONFIRMED）——渠道商持仓检查的前置条件 */
  const purchaseCheckConfirmed = computed(() => {
    const check = watchlistPurchaseCheck.value
    if (!check) return false
    if (!Array.isArray(check.items) || check.items.length === 0) return true
    return check.status === 'CONFIRMED'
      && check.items.every((it) => Boolean(String(it.manualDecision || '').trim()))
  })

  /** 无候选或已确认 → 允许完成个人复盘 */
  const channelHoldingCheckReady = computed(() => {
    const check = channelHoldingCheck.value
    if (!check) return false
    if (!Array.isArray(check.items) || check.items.length === 0) return true
    return check.status === 'CONFIRMED'
      && check.items.every((it) => Boolean(String(it.manualDecision || '').trim()))
  })

  /**
   * 加载渠道商持仓检查
   * @param {boolean} refresh 传给后端，强制重建候选并合并保留已有结果
   * @param {boolean} silent 静默模式（轮询/预加载用）：不触发 loading 状态与错误提示
   */
  async function loadChannelHoldingCheck(refresh = false, silent = false) {
    if (!reviewId.value) return
    if (!silent) channelHoldingCheckLoading.value = true
    try {
      const res = await getChannelHoldingCheck(reviewId.value, refresh)
      if (res.code === 0) {
        channelHoldingCheck.value = res.data
        channelHoldingCheckLoaded.value = true
      } else if (!silent) {
        ElMessage.error(res.message || '加载渠道商持仓检查失败')
      }
    } catch (e) {
      console.error('加载渠道商持仓检查失败:', e)
      if (!silent) ElMessage.error(e?.message || '加载渠道商持仓检查失败')
    } finally {
      if (!silent) channelHoldingCheckLoading.value = false
    }
  }

  /** 手动触发渠道商 AI：后端为异步启动器（立即返回），进度通过轮询刷新 */
  async function runChannelHoldingCheckAiMethod() {
    if (!reviewId.value) return
    channelHoldingCheckAiLoading.value = true
    try {
      const res = await runChannelHoldingCheckAi(reviewId.value)
      if (res.code === 0) {
        channelHoldingCheck.value = res.data
        maybeStartCheckPolling()
        ElMessage.success('渠道商 AI 分析已在后台启动，结果将实时展示')
      } else {
        ElMessage.error(res.message || '渠道商 AI 启动失败')
      }
    } catch (e) {
      console.error('渠道商持仓检查 AI 失败:', e)
      ElMessage.error(e?.message || '渠道商持仓检查 AI 失败')
      await loadChannelHoldingCheck().catch(() => {})
    } finally {
      channelHoldingCheckAiLoading.value = false
    }
  }

  /** 本地更新单条人工决策 */
  function updateChannelHoldingCheckItem({ stockId, manualDecision, manualNote }) {
    const check = channelHoldingCheck.value
    if (!check?.items) return
    const idx = check.items.findIndex((it) => Number(it.stockId) === Number(stockId))
    if (idx < 0) return
    check.items[idx] = {
      ...check.items[idx],
      manualDecision: manualDecision || '',
      manualNote: manualNote || '',
    }
    if (check.status === 'CONFIRMED') {
      check.status = 'AI_DONE'
    }
  }

  async function confirmChannelHoldingCheck() {
    if (!reviewId.value || !channelHoldingCheck.value) return
    const items = (channelHoldingCheck.value.items || []).map((it) => ({
      stockId: it.stockId,
      channelId: it.channelId,
      stockCode: it.stockCode,
      manualDecision: it.manualDecision || '',
      manualNote: it.manualNote || '',
    }))
    channelHoldingCheckSaving.value = true
    try {
      const res = await saveChannelHoldingCheck(reviewId.value, { items, confirm: true })
      if (res.code === 0) {
        channelHoldingCheck.value = res.data
        ElMessage.success('渠道商持仓检查已确认')
      } else {
        ElMessage.error(res.message || '确认失败')
      }
    } catch (e) {
      console.error('确认渠道商持仓检查失败:', e)
      ElMessage.error(e?.message || '确认失败')
    } finally {
      channelHoldingCheckSaving.value = false
    }
  }

  /** 渠道商新增股票后刷新检查候选（由页面组件调用 addChannelStock 落库后触发；强制重建合并，让新股票立即出现） */
  async function refreshChannelHoldingCheck() {
    if (!reviewId.value) return

    // 1. 保存当前已有的人工决策状态（stockId -> { manualDecision, manualNote }）
    //    防止刷新后用户之前选择但尚未保存的决策丢失
    const existingDecisions = {}
    if (channelHoldingCheck.value?.items) {
      for (const item of channelHoldingCheck.value.items) {
        if (item.stockId && (item.manualDecision || item.manualNote)) {
          existingDecisions[item.stockId] = {
            manualDecision: item.manualDecision || '',
            manualNote: item.manualNote || '',
          }
        }
      }
    }

    // 2. 加载新数据
    await loadChannelHoldingCheck(true)

    // 3. 将保存的决策状态合并回新数据（按 stockId 匹配）
    if (Object.keys(existingDecisions).length > 0 && channelHoldingCheck.value?.items) {
      for (const item of channelHoldingCheck.value.items) {
        const saved = existingDecisions[item.stockId]
        if (saved) {
          item.manualDecision = saved.manualDecision
          item.manualNote = saved.manualNote
        }
      }
    }
  }

  // 关注股购入检查确认后加载渠道商持仓检查
  watch(purchaseCheckConfirmed, (ready) => {
    if (ready && canPersonalReview.value && !channelHoldingCheckLoaded.value) {
      loadChannelHoldingCheck()
    }
  })

  /**
   * 启动单个检查项 AI 任务（幂等）：
   * 无候选/已完成 → 跳过；运行中 → 仅确保轮询；待处理 → 调异步启动器并进入轮询
   * 自动启动失败静默（不打扰用户），后续可手动点击按钮兜底
   */
  async function startCheckAiTask(type) {
    if (!reviewId.value) return
    const label = type === 'watchlist' ? '关注股购入检查' : '渠道商持仓检查'
    try {
      if (type === 'watchlist') {
        if (!watchlistPurchaseCheck.value) await loadWatchlistPurchaseCheck()
        const check = watchlistPurchaseCheck.value
        const items = check?.items || []
        if (!items.length) return
        if (check.status === 'CONFIRMED' || check.status === 'AI_DONE') return
        if (check.status === 'AI_RUNNING') {
          maybeStartCheckPolling()
          return
        }
        const res = await runWatchlistPurchaseCheckAi(reviewId.value)
        if (res.code === 0) {
          watchlistPurchaseCheck.value = res.data
          maybeStartCheckPolling()
        }
      } else {
        if (!channelHoldingCheck.value) await loadChannelHoldingCheck()
        const check = channelHoldingCheck.value
        const items = check?.items || []
        if (!items.length) return
        if (check.status === 'CONFIRMED' || check.status === 'AI_DONE') return
        if (check.status === 'AI_RUNNING') {
          maybeStartCheckPolling()
          return
        }
        const res = await runChannelHoldingCheckAi(reviewId.value)
        if (res.code === 0) {
          channelHoldingCheck.value = res.data
          maybeStartCheckPolling()
        }
      }
    } catch (e) {
      console.error(`自动启动${label} AI 失败:`, e)
    }
  }

  /* ---- 检查项 AI 进度轮询（run-ai 已异步化，进度边跑边写库，GET 可查中间态） ---- */
  /** 轮询间隔（毫秒） */
  const CHECK_POLL_INTERVAL = 5000
  /** 轮询次数上限（5s × 240 ≈ 20 分钟）：防后端进程重启后进度停留中间态导致死轮询 */
  const CHECK_POLL_MAX_COUNT = 240
  let checkPollTimer = null
  let checkPollCount = 0

  /** 任一检查项处于 AI 运行中 */
  function isAnyCheckRunning() {
    return watchlistPurchaseCheck.value?.status === 'AI_RUNNING'
      || channelHoldingCheck.value?.status === 'AI_RUNNING'
  }

  /** 停止检查项轮询 */
  function stopCheckPolling() {
    if (checkPollTimer) {
      clearInterval(checkPollTimer)
      checkPollTimer = null
    }
  }

  /** 启动检查项轮询（已在轮询中或无运行中任务则跳过） */
  function maybeStartCheckPolling() {
    if (checkPollTimer || !isAnyCheckRunning()) return
    checkPollCount = 0
    checkPollTimer = setInterval(async () => {
      checkPollCount++
      if (checkPollCount > CHECK_POLL_MAX_COUNT) {
        stopCheckPolling()
        ElMessage.warning('检查项 AI 分析时间过长，请稍后刷新页面查看结果')
        return
      }
      // 静默刷新两类检查（silent：不触发 loading 与错误提示，避免面板闪烁）
      await Promise.allSettled([
        loadWatchlistPurchaseCheck(true),
        loadChannelHoldingCheck(false, true),
      ])
      if (!isAnyCheckRunning()) stopCheckPolling()
    }, CHECK_POLL_INTERVAL)
  }

  /**
   * 页面加载后恢复：预载两类检查候选 + 运行中则恢复轮询
   * 覆盖场景：①渠道商 AI 运行中刷新页面；②确认环节需要渠道商候选数据
   */
  async function resumeCheckPollingIfNeeded() {
    if (!reviewId.value) return
    await Promise.allSettled([
      loadWatchlistPurchaseCheck(true),
      loadChannelHoldingCheck(false, true),
    ])
    maybeStartCheckPolling()
  }

  // 组件卸载清理轮询定时器，防止内存泄漏
  onUnmounted(stopCheckPolling)

  /** 切换复盘记录时重置两类检查状态并停止轮询（供 core 的 resetReviewState 调用） */
  function resetCheckState() {
    watchlistPurchaseCheck.value = null
    purchaseCheckLoaded.value = false
    channelHoldingCheck.value = null
    channelHoldingCheckLoaded.value = false
    stopCheckPolling()
  }

  return {
    watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading, purchaseCheckSaving,
    purchaseCheckLoaded, purchaseCheckReady, purchaseCheckConfirmed,
    loadWatchlistPurchaseCheck, runWatchlistPurchaseAi, updatePurchaseCheckItem, confirmWatchlistPurchaseCheck,
    channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading, channelHoldingCheckSaving,
    channelHoldingCheckLoaded, channelHoldingCheckReady,
    loadChannelHoldingCheck, runChannelHoldingCheckAiMethod, updateChannelHoldingCheckItem,
    confirmChannelHoldingCheck, refreshChannelHoldingCheck,
    startCheckAiTask, maybeStartCheckPolling, stopCheckPolling, resumeCheckPollingIfNeeded,
    resetCheckState,
  }
}
