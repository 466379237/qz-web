import { ref } from 'vue'
import { runStrategyV9, type StrategyV9ParamsInput, type StrategyV9RunResult } from '@/api/review'

/** 技术栈错误特征：后端 SQL/驱动异常不应展示给用户 */
const TECHNICAL_ERROR_PATTERN = /Failed query|insert into|params:|Drizzle|ER_[A-Z0-9_]+/i

/** 把后端返回的错误文案收敛成可读提示；业务文案（如「股池中没有该股票」）保持原样 */
function toFriendlyError(message?: string): string {
  const text = String(message || '').trim()
  if (!text) return '信号计算失败，请稍后重试'
  return TECHNICAL_ERROR_PATTERN.test(text) ? '信号计算失败，请稍后重试' : text
}

/** 卡片一次运行的可选参数 */
interface StrategyV9RunOptions {
  stockName?: string
  params?: StrategyV9ParamsInput
  reset?: boolean
}

/**
 * 三号战法 v9 信号（个人复盘个股页「交易与风控」卡片）
 *
 * 进入个股页 / 切股时自动按最新日K推进一次；后端同一信号日幂等覆盖，所以反复打开没有副作用。
 * 约束与做T对账一致：超时、异常都静默成 error，不向页面抛错、不阻断复盘流程。
 */
export function useStrategyV9() {
  const resultRef = ref<StrategyV9RunResult | null>(null)
  const loadingRef = ref(false)
  /** 请求序号：切股后旧请求返回直接丢弃，避免把上一只股票的信号当成当前股票 */
  let seq = 0
  /**
   * 在途请求去重：同股票 + 同 reset + 同参数只保留一条请求。
   * 背景：页面重渲染/切股瞬间可能重复触发 watch，后端会并发写同一信号日并撞唯一键；
   * 这里从源头收敛，业务上同一份计算结果重复请求没有意义。
   */
  let inflight: { key: string; promise: Promise<StrategyV9RunResult | null> } | null = null

  function buildKey(stockCode: string, options: StrategyV9RunOptions): string {
    let paramsKey = ''
    try {
      paramsKey = JSON.stringify(options.params || {})
    } catch {
      paramsKey = ''
    }
    return [stockCode, options.reset === true ? 1 : 0, paramsKey].join('|')
  }

  async function doRun(
    stockCode: string,
    options: StrategyV9RunOptions = {},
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
        resultRef.value = {
          error: toFriendlyError(res.message),
          strategy: 'GRID_TREND_V9',
          version: 9,
          stockCode,
        }
        return resultRef.value
      }
      resultRef.value = res.data
      return res.data
    } catch (e: any) {
      if (current !== seq) return null
      resultRef.value = {
        error: e?.code === 'ECONNABORTED' ? '信号计算超时，请稍后重试' : toFriendlyError(e?.message),
        strategy: 'GRID_TREND_V9',
        version: 9,
        stockCode,
      }
      return resultRef.value
    } finally {
      if (current === seq) loadingRef.value = false
    }
  }

  async function run(
    stockCode: string,
    options: StrategyV9RunOptions = {},
  ): Promise<StrategyV9RunResult | null> {
    if (!/^\d{6}$/.test(stockCode)) return null
    const key = buildKey(stockCode, options)
    if (inflight && inflight.key === key) return inflight.promise
    const promise = doRun(stockCode, options).finally(() => {
      if (inflight?.promise === promise) inflight = null
    })
    inflight = { key, promise }
    return promise
  }

  return { resultRef, loadingRef, run }
}
