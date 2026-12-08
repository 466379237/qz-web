/**
 * 战法管理 API
 * 对应后端 /api/v1/strategies 路由（CRUD + 启停 + 绩效统计 + 轮次归因）
 */
import { get, post, put, del, patch } from './request'
import type {
  StrategyItem,
  StrategyPerformanceItem,
  StrategyDto,
  StrategyTestTemplate,
  StrategyTestTemplateDto,
  StrategyTestResult,
  StrategyTestCompareResult,
  StrategyTestRuleType,
  StrategyTestStreamMeta,
  StrategyTestStreamStart,
  StrategyTestStreamError,
  StrategyTestStreamDone,
} from '@/types/strategy'

/** 查询战法列表（enabled 不传=全部） */
export function getStrategies(params?: { enabled?: boolean }) {
  return get<StrategyItem[]>('/strategies', params)
}

/** 新增战法 */
export function createStrategy(data: StrategyDto) {
  return post<StrategyItem>('/strategies', data)
}

/** 编辑战法（内置战法 strategyKey 不可改） */
export function updateStrategy(id: number, data: StrategyDto) {
  return put<StrategyItem>(`/strategies/${id}`, data)
}

/** 删除战法（软删；内置战法不可删） */
export function deleteStrategy(id: number) {
  return del<{ id: number; deletedAt: string }>(`/strategies/${id}`)
}

/** 启用/停用战法（38战法停用 = AI 维度整体下线） */
export function toggleStrategyStatus(id: number, enabled: boolean) {
  return patch<StrategyItem>(`/strategies/${id}/status`, { enabled })
}

/** 查询战法绩效统计（strategyId 不传=全部战法） */
export function getStrategyPerformance(params?: { strategyId?: number }) {
  return get<StrategyPerformanceItem[]>('/strategies/performance', params)
}

/** 轮次归因：设置/清空轮次关联战法 */
export function assignRoundStrategy(roundId: number, strategyId: number | null) {
  return put<{ id: number; strategyId: number | null }>(`/strategies/rounds/${roundId}/strategy`, { strategyId })
}

/* ==================== 战法测试 ==================== */

/** 查询某战法的测试模版 */
export function getStrategyTestTemplates(strategyId: number) {
  return get<StrategyTestTemplate[]>(`/strategies/${strategyId}/test-templates`)
}

/** 新增测试模版 */
export function createStrategyTestTemplate(strategyId: number, data: StrategyTestTemplateDto) {
  return post<StrategyTestTemplate>(`/strategies/${strategyId}/test-templates`, data)
}

/** 编辑测试模版 */
export function updateStrategyTestTemplate(strategyId: number, templateId: number, data: Partial<StrategyTestTemplateDto>) {
  return put<StrategyTestTemplate>(`/strategies/${strategyId}/test-templates/${templateId}`, data)
}

/** 删除测试模版 */
export function deleteStrategyTestTemplate(strategyId: number, templateId: number) {
  return del<{ id: number; deletedAt: string }>(`/strategies/${strategyId}/test-templates/${templateId}`)
}

/** 单战法测试 */
export function runStrategyTest(strategyId: number, data: {
  templateId?: number
  template?: StrategyTestTemplateDto
  ruleType?: StrategyTestRuleType | null
  ruleParams?: Record<string, any>
  saveTemplate?: boolean
}) {
  return post<StrategyTestResult>(`/strategies/${strategyId}/test`, data)
}

/** 多战法批量对比 */
export function runStrategyTestCompare(data: {
  strategyIds: number[]
  template: StrategyTestTemplateDto
  rules?: Record<string, { ruleType?: StrategyTestRuleType | null; ruleParams?: Record<string, any> }>
}) {
  return post<StrategyTestCompareResult>('/strategies/test-compare', data)
}

export interface StrategyTestStreamHandlers {
  onMeta?: (meta: StrategyTestStreamMeta) => void
  onStrategyStart?: (event: StrategyTestStreamStart) => void
  onStrategyDone?: (result: StrategyTestResult) => void
  onStrategyError?: (event: StrategyTestStreamError) => void
  onDone?: (done: StrategyTestStreamDone) => void
  onError?: (message: string) => void
}

/**
 * 多战法逐个执行（SSE）。
 * 计算完全由后端代码完成；这里只消费进度与结果事件。
 */
export async function runStrategyTestCompareStream(
  data: { strategyIds: number[]; template: StrategyTestTemplateDto },
  handlers: StrategyTestStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')
  const resp = await fetch('/api/v1/strategies/test-compare-stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(data),
    signal,
  })

  const contentType = resp.headers.get('content-type') || ''
  if (!contentType.includes('text/event-stream')) {
    const json = await resp.json().catch(() => null)
    throw new Error(json?.message || `请求失败（HTTP ${resp.status}）`)
  }
  if (!resp.body) throw new Error('浏览器不支持流式读取')

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let terminal = false

  const handleBlock = (block: string) => {
    const lines = block.split(/\r?\n/)
    let event = 'message'
    const dataLines: string[] = []
    for (const line of lines) {
      if (line.startsWith(':')) continue
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
    }
    if (!dataLines.length) return
    let payload: any
    try {
      payload = JSON.parse(dataLines.join('\n'))
    } catch {
      return
    }
    switch (event) {
      case 'meta':
        handlers.onMeta?.(payload)
        break
      case 'strategy_start':
        handlers.onStrategyStart?.(payload)
        break
      case 'strategy_done':
        handlers.onStrategyDone?.(payload.result)
        break
      case 'strategy_error':
        handlers.onStrategyError?.(payload)
        break
      case 'done':
        handlers.onDone?.(payload)
        terminal = true
        break
      case 'error':
        handlers.onError?.(String(payload?.message || '批量对比失败'))
        terminal = true
        break
      default:
        break
    }
  }

  try {
    while (!terminal) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() || ''
      for (const block of blocks) {
        if (block.trim()) handleBlock(block)
        if (terminal) break
      }
    }
    buffer += decoder.decode()
    if (!terminal && buffer.trim()) handleBlock(buffer)
  } finally {
    try {
      await reader.cancel()
    } catch {
      /* 已结束的流不需要再次取消 */
    }
  }
}
