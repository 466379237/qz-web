/**
 * 个人复盘 - 主动ETF（第5环节）数据域
 *
 * 后端在「完成个人复盘」后会异步触发 review_active_etf_v1；
 * 前端只负责：读取结果、RUNNING 时轮询、失败/未生成时手动触发重采。
 */
import { ref, watch, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getActiveEtfCheck, runActiveEtfCheck } from '@/api/review'

/** 轮询间隔（ms）：采集通常几十秒内完成 */
const POLL_INTERVAL = 3000
/** 轮询次数上限（约 10 分钟），与后端 RUNNING 超时口径一致 */
const POLL_MAX_COUNT = 200

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef} deps.reviewId 复盘 ID
 * @param {import('vue').ComputedRef<boolean>} deps.reviewCompleted 复盘是否已完成（COMPLETED）
 * @param {boolean} [deps.manualCleanup] Pinia store 等非组件上下文：不注册 onUnmounted
 */
export function useActiveEtfCheck({ reviewId, reviewCompleted, manualCleanup = false }) {
  /** @type {import('vue').Ref<import('@/types').ActiveEtfCheck | null>} */
  const activeEtfCheck = ref(null)
  const activeEtfLoading = ref(false)
  const activeEtfLoaded = ref(false)
  const activeEtfRunning = ref(false)

  let pollTimer = null
  let pollCount = 0

  function stopActiveEtfPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    pollCount = 0
  }

  function startActiveEtfPolling() {
    if (pollTimer) return
    pollTimer = setInterval(() => {
      pollCount += 1
      if (pollCount > POLL_MAX_COUNT) {
        stopActiveEtfPolling()
        ElMessage.warning('主动ETF采集时间过长，请稍后刷新或重新采集')
        return
      }
      loadActiveEtfCheck(true)
    }, POLL_INTERVAL)
  }

  /**
   * 加载主动ETF结果
   * @param {boolean} silent 静默模式（轮询用）：不显示 loading 与错误提示
   */
  async function loadActiveEtfCheck(silent = false) {
    if (!reviewId.value) return
    if (!silent) activeEtfLoading.value = true
    try {
      const res = await getActiveEtfCheck(reviewId.value)
      if (res.code === 0) {
        activeEtfCheck.value = res.data || null
        activeEtfLoaded.value = true
        activeEtfRunning.value = res.data?.status === 'RUNNING'
        if (activeEtfRunning.value) {
          startActiveEtfPolling()
        } else {
          stopActiveEtfPolling()
        }
        // 复盘已完成但尚未生成：自动触发一次（后端有 RUNNING 判重）
        if (!silent && reviewCompleted.value && !activeEtfRunning.value && !res.data) {
          await triggerActiveEtfCheck(true)
        }
      } else if (!silent) {
        ElMessage.error(res.message || '加载主动ETF结果失败')
      }
    } catch (e) {
      console.error('加载主动ETF结果失败:', e)
      if (!silent) ElMessage.error(e?.message || '加载主动ETF结果失败')
    } finally {
      if (!silent) activeEtfLoading.value = false
    }
  }

  /**
   * 触发采集
   * @param {boolean} silent 静默模式（自动触发用）：不弹成功提示
   */
  async function triggerActiveEtfCheck(silent = false) {
    if (!reviewId.value) return
    try {
      const res = await runActiveEtfCheck(reviewId.value)
      if (res.code === 0) {
        activeEtfRunning.value = true
        activeEtfLoaded.value = true
        startActiveEtfPolling()
        if (!silent) ElMessage.success('主动ETF采集已启动，结果将实时展示')
        // 立即拉一次，尽快把 RUNNING 状态展示出来
        loadActiveEtfCheck(true)
      } else if (res.code !== 1009 && !silent) {
        ElMessage.error(res.message || '主动ETF采集启动失败')
      } else if (res.code === 1009) {
        activeEtfRunning.value = true
        startActiveEtfPolling()
      }
    } catch (e) {
      console.error('主动ETF采集启动失败:', e)
      if (!silent) ElMessage.error(e?.message || '主动ETF采集启动失败')
    }
  }

  /** 手动重新采集 */
  function rerunActiveEtfCheck() {
    if (activeEtfRunning.value) {
      ElMessage.warning('主动ETF采集进行中，请稍后刷新')
      return
    }
    return triggerActiveEtfCheck(false)
  }

  /** 静默刷新（面板刷新按钮） */
  function refreshActiveEtfCheck() {
    return loadActiveEtfCheck(true)
  }

  /** 切换复盘时清空状态并停止轮询 */
  function resetActiveEtfState() {
    stopActiveEtfPolling()
    activeEtfCheck.value = null
    activeEtfLoaded.value = false
    activeEtfRunning.value = false
    activeEtfLoading.value = false
  }

  // 复盘完成状态变化时，若尚未生成则补一次加载/触发
  watch(reviewCompleted, (done) => {
    if (done && !activeEtfLoaded.value) loadActiveEtfCheck()
  })

  if (!manualCleanup) {
    onUnmounted(() => stopActiveEtfPolling())
  }

  return {
    activeEtfCheck,
    activeEtfLoading,
    activeEtfLoaded,
    activeEtfRunning,
    loadActiveEtfCheck,
    rerunActiveEtfCheck,
    refreshActiveEtfCheck,
    stopActiveEtfPolling,
    resetActiveEtfState,
  }
}
