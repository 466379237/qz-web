/**
 * 个人复盘 - AI 总览与轮询域
 * 从 usePersonalReview.js 抽离（拆分计划步骤 4）：
 * AI 复盘结果、进度百分比/文案、运行态判定、续跑、轮询刷新与定时器管理。
 */
import { computed, watch, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getReviewDetail, completeReview } from '@/api/review'

/**
 * @param {object} deps
 * @param {import('vue').Ref<Object>} deps.review 复盘详情
 * @param {import('vue').Ref<Array>} deps.holdings 持股列表
 * @param {import('vue').ComputedRef} deps.reviewId 复盘 ID
 * @param {import('vue').Ref<boolean>} deps.aiRetryLoading 续跑 loading（core 声明，供按钮态共享）
 * @param {Function} deps.mergeHoldingsAiFields 合并服务端持股 AI 字段
 * @param {boolean} [deps.manualCleanup] 手动清理模式（Pinia store 等非组件上下文使用）：
 *   不注册 onUnmounted 自动停轮询，由调用方（父壳卸载时）自行调用 stopAiPolling
 */
export function useReviewAi({ review, holdings, reviewId, aiRetryLoading, mergeHoldingsAiFields, manualCleanup = false }) {
  /** AI 复盘结果（JSON 对象；创建时后端异步执行大模型 AI 复盘，失败时为 null） */
  const aiReviewResult = computed(() => review.value?.aiReviewResult || null)

  /** 总览已完成即可开始个人复盘（不必等全部个股 AI 跑完） */
  const canPersonalReview = computed(() => !!aiReviewResult.value?.summary)

  /** 后端串行进度 */
  const aiProgress = computed(() => aiReviewResult.value?.progress || null)

  /** AI 分析运行中（后端 progress 的 overall/stock 阶段） */
  const isAiRunning = computed(() => {
    const phase = aiProgress.value?.phase
    return phase === 'overall' || phase === 'stock'
  })

  /** AI 进度百分比：overall 显示 0%（总览阶段），stock 按 currentIndex/total 计算，收敛 0-100 */
  const aiProgressPercent = computed(() => {
    const p = aiProgress.value
    if (!p) return 0
    const totalCount = Number(p.total) || 0
    if (p.phase === 'stock' && totalCount > 0) {
      const idx = Number(p.currentIndex) || 0
      return Math.max(0, Math.min(100, Math.round((idx / totalCount) * 100)))
    }
    return 0
  })

  const aiProgressText = computed(() => {
    const p = aiProgress.value
    if (p?.message) return p.message
    if (!aiReviewResult.value) return '尚未完成 AI 总览，请先重新生成'
    if (p?.phase === 'done') return 'AI复盘全部完成'
    return ''
  })

  /** 逐股 AI 是否全部完成 */
  const aiFullyDone = computed(() => {
    if (aiProgress.value?.phase === 'done') return true
    if (!canPersonalReview.value || !holdings.value.length) return false
    return holdings.value.every((h) => h.aiAnalysis && String(h.aiAnalysis).trim())
  })

  /** 是否需要展示续跑按钮（无总览，或总览有但未全部完成且非进行中） */
  const needAiRetry = computed(() => {
    // AI 运行中不显示重试按钮：避免用户在后台任务执行期间并发触发
    if (isAiRunning.value) return false
    if (!canPersonalReview.value) return true
    if (aiFullyDone.value) return false
    const phase = aiProgress.value?.phase
    return phase === 'failed' || phase === 'stock' || phase === 'overall' || !phase
  })

  /**
   * 继续/重新生成 AI 复盘（对接 POST /reviews/:id/complete，后端默认续跑）
   * 后端异步执行：接口返回时仅同步"总览进行中"初始态，后续进度由轮询刷新
   */
  const retryAiAnalysis = async () => {
    if (!reviewId.value || aiRetryLoading.value) return
    aiRetryLoading.value = true
    try {
      const res = await completeReview(reviewId.value)
      if (res.code !== 0 || !res.data) {
        throw new Error(res.message || 'AI复盘启动失败')
      }
      review.value = {
        ...(review.value || {}),
        ...res.data,
        holdings: holdings.value,
        aiReviewResult: res.data.aiReviewResult,
      }
      mergeHoldingsAiFields(res.data.holdings)
      ElMessage.success('AI复盘已启动，进度将在上方实时展示')
    } catch (error) {
      try {
        const detail = await getReviewDetail(reviewId.value)
        if (detail.code === 0 && detail.data) {
          review.value = {
            ...(review.value || {}),
            ...detail.data,
            holdings: holdings.value,
            aiReviewResult: detail.data.aiReviewResult,
          }
          mergeHoldingsAiFields(detail.data.holdings)
        }
      } catch (_) { /* 忽略刷新失败 */ }
      const msg = error?.response?.data?.message || error?.message || 'AI复盘失败，请重试'
      if (!error?.response || error?.response?.status === 200) {
        ElMessage.error(msg)
      }
      console.error('重新生成AI复盘失败', error)
    } finally {
      aiRetryLoading.value = false
    }
  }

  // ---------- AI 复盘进度轮询（创建/续跑在后端异步执行，progress 实时落库） ----------
  /** 轮询间隔（毫秒） */
  const AI_POLL_INTERVAL = 3000
  /** 轮询次数上限（约 20 分钟）：防后端进程重启后进度停留中间态导致死轮询 */
  const AI_POLL_MAX_COUNT = 400
  let aiPollTimer = null
  let aiPollCount = 0

  /** 轻量刷新：仅更新 review（含 aiReviewResult）与持股 AI 字段，不重置用户编辑态（笔记/策略等） */
  async function refreshAiProgress() {
    if (!reviewId.value) return
    try {
      const res = await getReviewDetail(reviewId.value)
      if (res.code === 0 && res.data) {
        review.value = {
          ...(review.value || {}),
          ...res.data,
          holdings: holdings.value,
          aiReviewResult: res.data.aiReviewResult,
        }
        mergeHoldingsAiFields(res.data.holdings)
      }
    } catch { /* 轮询单次失败静默，等待下一轮 */ }
  }

  /** 停止轮询 */
  function stopAiPolling() {
    if (aiPollTimer) {
      clearInterval(aiPollTimer)
      aiPollTimer = null
    }
  }

  /** 启动轮询（已在轮询中则跳过）；超上限停止并提示（后端进程重启会留下中间态） */
  function startAiPolling() {
    if (aiPollTimer) return
    aiPollCount = 0
    aiPollTimer = setInterval(async () => {
      aiPollCount++
      if (aiPollCount > AI_POLL_MAX_COUNT) {
        stopAiPolling()
        ElMessage.warning('AI 分析时间过长，请稍后刷新页面或重新生成')
        return
      }
      if (!isAiRunning.value) {
        stopAiPolling()
        return
      }
      await refreshAiProgress()
    }, AI_POLL_INTERVAL)
  }

  // AI 运行态变化：进入运行→启动轮询；完成/失败→停止轮询
  // immediate：进入页面时若 AI 已在跑（从创建页跳转过来），立即开始轮询
  watch(isAiRunning, (running) => {
    if (running) startAiPolling()
    else stopAiPolling()
  }, { immediate: true })

  // 组件卸载清理轮询定时器，防止内存泄漏（store 等非组件上下文由调用方手动停）
  if (!manualCleanup) onUnmounted(stopAiPolling)

  return {
    aiReviewResult, canPersonalReview, aiProgress, isAiRunning,
    aiProgressPercent, aiProgressText, aiFullyDone, needAiRetry,
    retryAiAnalysis, refreshAiProgress, startAiPolling, stopAiPolling,
  }
}
