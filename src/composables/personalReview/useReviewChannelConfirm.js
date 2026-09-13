/**
 * 个人复盘 - 渠道商确认前置步骤 + 检查项 AI 自动启动链
 * 从 usePersonalReview.js 抽离（拆分计划步骤 4）：
 * 确认模式标记、退出确认、移除渠道商股票、自动启动链（等待个人复盘 AI 完成后顺序启动两类检查 AI）。
 */
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { deleteChannelStock } from '@/api/channel'

/**
 * @param {object} deps
 * @param {import('vue').RouteLocationNormalizedLoaded} deps.route 当前路由（读取 step 参数）
 * @param {import('vue').Router} deps.router 路由实例（退出确认时清 step 参数）
 * @param {import('vue').ComputedRef<boolean>} deps.canPersonalReview AI 总览是否完成
 * @param {import('vue').ComputedRef} deps.aiReviewResult AI 复盘结果（判断 failed 中止自动链）
 * @param {Function} deps.startCheckAiTask 启动单个检查项 AI（useReviewChecks 提供）
 * @param {Function} deps.refreshChannelHoldingCheck 刷新渠道商检查候选（useReviewChecks 提供）
 * @param {Function} deps.goToSectorStep 进入「板块38评分」环节的显式推进函数（清 pinned + 强制 activePhase=1 + 改路由 step=sector-ma38）
 */
export function useReviewChannelConfirm({
  route, router, canPersonalReview, aiReviewResult,
  startCheckAiTask, refreshChannelHoldingCheck,
  goToSectorStep,
}) {
  /** 渠道商确认模式：新建复盘跳转时带 step=channel-confirm，先展示渠道商股票确认环节 */
  const channelConfirmMode = ref(route.query.step === 'channel-confirm')

  /**
   * 退出渠道商确认模式并进入「板块38评分」步骤：
   * 由确认组件回调触发 → goToSectorStep 显式推进渲染环节（清 pinned + activePhase=1）并路由改 step=sector-ma38
   * → 启动检查项 AI 自动启动链。不再依赖 realPhase/watch 的脆弱传播，确保点击确认后立即进入板块分析环节
   */
  function exitChannelConfirmMode() {
    channelConfirmMode.value = false
    goToSectorStep()
    // 注：不再在退出确认时补触发多模式提醒——此时刚进入「板块分析」环节，远未到个股分析；
    // 该提醒改由 usePersonalReview 中 activePhase 真实推进到「个股分析」环节时触发（见 enterIndividualReview 观察）
    startPostPersonalAiAutoRun()
  }

  /** 确认环节移除渠道商股票（软删，复用渠道商管理接口），成功后刷新候选 */
  async function removeChannelStock(channelId, stockId) {
    try {
      await deleteChannelStock(channelId, stockId)
      ElMessage.success('已移除')
      await refreshChannelHoldingCheck()
    } catch {
      /* 错误已由 request 拦截器提示 */
    }
  }

  /** 自动链是否已启动（页面级幂等标记：防止重复触发；刷新丢失后由手动按钮兜底） */
  const autoRunStarted = ref(false)

  /**
   * 检查项 AI 自动启动链（新建复盘流程）：
   * 1. 等待个人复盘 AI 完成（确认环节期间已在后台跑，此处仅等待）
   * 2. 顺序启动：关注股 AI → 渠道商 AI（后端异步启动器，立即返回）
   * 全程后台执行，不阻塞用户逐股复盘
   */
  async function startPostPersonalAiAutoRun() {
    if (autoRunStarted.value) return
    autoRunStarted.value = true
    // 个人复盘 AI 未完成则等待完成；已失败则中止（用户手动重试成功后可手动启动检查 AI）
    if (!canPersonalReview.value) {
      if (aiReviewResult.value?.progress?.phase === 'failed') return
      await new Promise((resolve) => {
        const stop = watch(canPersonalReview, (ready) => {
          if (ready) {
            stop()
            resolve()
          }
        })
      })
    }
    // 严格顺序：先关注股、后渠道商（避免并发争抢 AI 配额；渠道商候选已在确认环节固定）
    await startCheckAiTask('watchlist')
    await startCheckAiTask('channel')
  }

  return {
    channelConfirmMode, exitChannelConfirmMode, removeChannelStock,
    autoRunStarted, startPostPersonalAiAutoRun,
  }
}
