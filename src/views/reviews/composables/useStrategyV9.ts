import { ref } from 'vue'
import { runStrategyV9, type StrategyV9ParamsInput, type StrategyV9RunResult } from '@/api/review'

/**
 * 三号战法 v9 信号（个人复盘个股页「交易与风控」卡片）
 *
 * 进入个股页 / 切股时自动按最新日K推进一次；后端同一信号日重复调用结果覆盖，所以反复打开没有副作用。
 * 约束与做T对账一致：超时、异常都静默成 error，不向页面抛错、不阻断复盘流程。
 */
export function useStrategyV9() {
  const resultRef = ref<StrategyV9RunResult | null>(null)
  const loadingRef = ref(false)
  /** 请求序号：切股后旧请求返回直接丢弃，避免把上一只股票的信号当成当前股票 */
  let seq = 0

  async function run(
    stockCode: string,
    options: { stockName?: string; params?: StrategyV9ParamsInput; reset?: boolean } = {},
  ): Promise<StrategyV9RunResult | null> {
    if (!/^\d{6}$/.test(stockCode)) return null
    const current = ++seq
    loadingRef.value = true
    try {
      const res = await runStrategyV9(
        { stockCode, stockName: options.stockName, params: options.params, reset: options.reset === true },
        { timeout: 15000 },
      )
      if (current !== seq) return null
      if (res.code !== 0 || !res.data) {
        resultRef.value = { error: res.message || '信号计算失败', strategy: 'GRID_TREND_V9', version: 9, stockCode }
        return resultRef.value
      }
      resultRef.value = res.data
      return res.data
    } catch (e: any) {
      if (current !== seq) return null
      resultRef.value = {
        error: e?.code === 'ECONNABORTED' ? '信号计算超时，请稍后重试' : '信号计算失败，请稍后重试',
        strategy: 'GRID_TREND_V9',
        version: 9,
        stockCode,
      }
      return resultRef.value
    } finally {
      if (current === seq) loadingRef.value = false
    }
  }

  return { resultRef, loadingRef, run }
}
