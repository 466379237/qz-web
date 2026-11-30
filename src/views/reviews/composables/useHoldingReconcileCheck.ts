import { ref } from 'vue'
import { runReconcileCheck, type ReconcileCheckResult } from '@/api/review'

/**
 * 持仓做T对账检查（进入个股页自动触发）
 *
 * 为什么单独抽 composable：
 *   页面只关心「当前这只股票要不要弹出聊天询问」，请求超时、异常静默、
 *   并发去重都收敛在这里，避免 IndividualReviewPage 继续变长。
 *
 * 效率约束：8s 超时 + 不阻塞页面交互；失败返回 null，由调用方回退旧提示逻辑。
 */
export function useHoldingReconcileCheck() {
  const resultRef = ref<ReconcileCheckResult | null>(null)
  const checkingRef = ref(false)
  /** 请求序号：切股后旧请求返回直接丢弃，避免把上一只股票的结果当成当前股票 */
  let seq = 0

  async function check(stockCode: string, tradeDate: string): Promise<ReconcileCheckResult | null> {
    if (!/^\d{6}$/.test(stockCode) || !/^\d{4}-\d{2}-\d{2}$/.test(tradeDate)) return null
    const current = ++seq
    checkingRef.value = true
    try {
      const res = await runReconcileCheck({ stockCode, tradeDate }, { timeout: 8000 })
      if (current !== seq) return null
      if (res.code !== 0 || !res.data) return null
      resultRef.value = res.data
      return res.data
    } catch {
      return null
    } finally {
      if (current === seq) checkingRef.value = false
    }
  }

  return { resultRef, checkingRef, check }
}
