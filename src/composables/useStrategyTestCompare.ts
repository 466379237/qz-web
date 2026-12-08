// 战法批量测试：消费 SSE 进度与结果（计算由后端代码完成）
import { ref } from 'vue'
import { runStrategyTestCompareStream } from '@/api/strategy'
import type {
  StrategyItem,
  StrategyTestCompareResult,
  StrategyTestResult,
  StrategyTestTemplateDto,
} from '@/types/strategy'

export interface TestProgressItem {
  strategyId: number
  strategyName: string
  status: 'waiting' | 'running' | 'done' | 'error'
  message?: string
  result?: StrategyTestResult
}

export function useStrategyTestCompare() {
  const progressRef = ref<TestProgressItem[]>([])
  const compareRef = ref<StrategyTestCompareResult | null>(null)
  const priceCurveRef = ref<Array<{ date: string; close: number }>>([])
  const warningsRef = ref<string[]>([])
  const runningRef = ref(false)
  const abortRef = ref<AbortController | null>(null)

  async function run(strategies: StrategyItem[], template: StrategyTestTemplateDto) {
    progressRef.value = strategies.map((s) => ({
      strategyId: s.id,
      strategyName: s.strategyName,
      status: 'waiting',
    }))
    compareRef.value = null
    priceCurveRef.value = []
    warningsRef.value = []
    runningRef.value = true
    abortRef.value = new AbortController()

    let streamError = ''
    let results: StrategyTestResult[] = []
    let failed: Array<{ strategyId: number; strategyName: string; message: string }> = []
    let performanceMs = 0

    const findItem = (strategyId: number) =>
      progressRef.value.find((item) => item.strategyId === strategyId)

    try {
      await runStrategyTestCompareStream(
        { strategyIds: strategies.map((s) => s.id), template },
        {
          onMeta: (meta) => {
            priceCurveRef.value = meta.priceCurve || []
            warningsRef.value = meta.warnings || []
          },
          onStrategyStart: (event) => {
            const item = findItem(event.strategyId)
            if (item) item.status = 'running'
          },
          onStrategyDone: (result) => {
            const item = findItem(result.strategyId)
            if (item) {
              item.status = 'done'
              item.result = result
            }
          },
          onStrategyError: (event) => {
            const item = findItem(event.strategyId)
            if (item) {
              item.status = 'error'
              item.message = event.message
            }
          },
          onDone: (done) => {
            results = done.results || []
            failed = done.failed || []
            performanceMs = done.performanceMs || 0
            if (done.warnings?.length) warningsRef.value = done.warnings
          },
          onError: (message) => {
            streamError = message
          },
        },
        abortRef.value.signal,
      )

      if (streamError) throw new Error(streamError)

      compareRef.value = {
        template,
        performanceMs,
        results,
        priceCurve: priceCurveRef.value,
        failed,
        warnings: warningsRef.value,
      }
      return compareRef.value
    } finally {
      runningRef.value = false
      abortRef.value = null
    }
  }

  function abort() {
    abortRef.value?.abort()
  }

  function reset() {
    progressRef.value = []
    compareRef.value = null
    priceCurveRef.value = []
    warningsRef.value = []
  }

  return { progressRef, compareRef, priceCurveRef, warningsRef, runningRef, run, abort, reset }
}
