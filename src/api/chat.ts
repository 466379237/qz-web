import { get, post, patch, del } from './request'

/** 聊天会话（stockCode/stockName 为历史遗留只读字段：旧会话可能存过绑定标的，仅追溯展示，不再写入也不参与推理） */
export interface ChatConversation {
  id: number
  uuid: string
  title: string
  stockCode: string | null
  stockName: string | null
  messageCount: number
  lastMessageAt: string | null
  createdAt: string
  updatedAt: string
}

/** 本次注入的数据摘要（前端折叠展示，证明数据来源） */
export interface ChatContextSummary {
  stock?: { code?: string; name?: string; keyword?: string; resolved?: boolean }
  quote?: { price: number; changePct: number; volume: string; dataDate: string; dataTime: string } | null
  holding?: { quantity: number; costPrice: number; unrealizedPnl: number | null; pnlRatio: number | null } | null
  dimensions?: string
  [key: string]: any
}

/** 聊天消息 */
export interface ChatMessage {
  id: number
  uuid: string
  role: 'user' | 'assistant' | 'system'
  content: string
  status: 'streaming' | 'success' | 'error' | 'aborted' | 'waiting_approval' | 'cancelled'
  contextSummary: ChatContextSummary | null
  /** 工作流编排信息：路由决策 / 执行摘要 / 待补全状态 */
  orchestration?: ChatOrchestration | null
  routeType?: string | null
  routeKey?: string | null
  agentName: string | null
  modelName: string | null
  durationMs: number | null
  feedback: number
  createdAt: string
  /** 前端流式中标记（后端不返回） */
  pending?: boolean
  /** 正文与错误分离，避免把错误文案重复渲染进 Markdown */
  errorMessage?: string | null
  /** 失败重试复用同一幂等键，后端不重复落用户消息 */
  clientRequestId?: string | null
  /** 助手消息对应的用户消息，重试时精确复用 */
  userMessageUuid?: string | null
  /** 业务错误（参数/权限/确认单已处理等）不展示无意义重试 */
  retryable?: boolean
}

/** 编排信息 */
export interface ChatOrchestration {
  route?: ChatRouteDecision
  executions?: ChatExecutionStep[]
  confirmation?: ChatConfirmation
  pending?: any
  error?: string
  /** 是否走了工作流（false=聊天直连工具/写接口） */
  usedWorkflow?: boolean
  /** 总工作流的 key 与 run（usedWorkflow=true 时有值） */
  workflow?: { workflowKey: string; runId?: number; status?: string }
  /** 给人看的执行链路：识别 → 能力 → 确认 → 结果 */
  pipeline?: ChatPipelineItem[]
  [key: string]: any
}

/** 执行链路摘要项 */
export interface ChatPipelineItem {
  stage: 'route' | 'execute' | 'confirm' | 'result' | string
  label: string
  detail?: string
  runId?: number
}

/** 路由决策 */
export interface ChatRouteDecision {
  type: 'chat' | 'action' | 'tool'
  targetKey: string | null
  /** 能力中文名（写接口标题 / 工具名） */
  targetName?: string
  args?: Record<string, any>
  calls?: Array<{ toolKey: string; args: Record<string, any> }>
  reason?: string
  confidence?: number
}

/** 执行步骤 */
export interface ChatExecutionStep {
  targetKey: string
  /** 能力中文名 */
  targetName?: string
  runId?: number
  status: string
  output?: any
  error?: string
  /** 流式事件附带的阶段与耗时（历史消息可能没有） */
  phase?: string
  durationMs?: number
}

/** 待确认信息（写接口确认单挂起 / 总工作流子流程 approval 挂起） */
export interface ChatConfirmation {
  approvalId: number | null
  runId?: number
  workflowKey?: string
  summary?: any
  expiresAt?: string | null
  messageUuid?: string
  /** 关注事件等工作流下发的初始草稿（可编辑卡片用） */
  draft?: Record<string, any>
  /** 写接口 key（聊天动态化 action 路由：对应 ai_tools.tool_key） */
  toolKey?: string
  /** 确认表单 UI 配置（{ title, payloadShape, fields: FieldConfig[] }），通用动态表单用 */
  formSchema?: any
  /** 确认来源：workflow=总工作流子流程 approval（无表单，只做确认/取消） */
  kind?: 'chat' | 'workflow'
  /** 工作流确认卡的提示语与上游摘要 */
  prompt?: string
  summaryPreview?: string | null
  /** 前端本地状态：approved / cancelled */
  status?: string
}

/** 会话列表；total 为可选，兼容后端短暂未上线 */
export function listConversations(page = 1, pageSize = 20) {
  return get<{ list: ChatConversation[]; page: number; pageSize: number; total?: number }>('/chat/conversations', { page, pageSize })
}

/** 新建会话；股票入口可显式绑定标的，普通综合会话不传 */
export function createConversation(data: { title?: string; stockCode?: string; stockName?: string } = {}) {
  return post<ChatConversation>('/chat/conversations', data)
}

/** 获取或创建某只股票的最近会话 */
export function ensureStockConversation(data: { stockCode: string; stockName?: string }) {
  return post<ChatConversation>('/chat/conversations/ensure-stock', data)
}

/** 只查询某只股票的最近会话，不创建空会话 */
export function getLatestStockConversation(stockCode: string) {
  return get<ChatConversation | null>(`/chat/conversations/by-stock/${stockCode}`)
}

/** 会话详情 + 消息 */
export function getConversation(uuid: string, limit = 50) {
  return get<{ conversation: ChatConversation; messages: ChatMessage[] }>(`/chat/conversations/${uuid}`, { limit })
}

/** 修改会话（标题） */
export function updateConversation(uuid: string, data: { title?: string }) {
  return patch<ChatConversation>(`/chat/conversations/${uuid}`, data)
}

/** 删除会话 */
export function deleteConversation(uuid: string) {
  return del<{ uuid: string }>(`/chat/conversations/${uuid}`)
}

/** 持股变动主动提示结果（个人复盘：多=正T / 少=反T） */
export interface HoldingChangePromptResult {
  triggered: boolean
  /** true=聊天侧已处理（前端不要再回退卖出弹窗） */
  handled: boolean
  reason?: string
  conversationUuid?: string
  messageUuid?: string
  content?: string
  confirmation?: ChatConfirmation
}

/**
 * 主动推送「持股数量较上一交易日变动」提示
 * 后端会跑 chat_holding_change_v1 工作流，并在当前会话落一条带确认卡的 assistant 消息。
 */
export function promptHoldingChange(data: {
  /** 兼容旧链路；股票会话由后端按 stockCode 定位 */
  conversationUuid?: string
  tradeDate: string
  stockCode: string
  stockName?: string
  reviewUuid?: string
}) {
  return post<HoldingChangePromptResult>('/chat/proactive/holding-change', data)
}

/** 切股时作废上一只股票遗留的待确认做T卡（避免串单，切回时重新询问） */
export function invalidatePendingCards(data: {
  conversationUuid?: string
  stockCode: string
}) {
  return post<{ cancelled: number; inquiryInvalidated: number }>('/chat/proactive/invalidate-pending', data)
}

/** 消息反馈（赞/踩） */
export function feedbackMessage(uuid: string, value: number) {
  return post<{ uuid: string; feedback: number }>(`/chat/messages/${uuid}/feedback`, { value })
}

/** 流式 meta：后端返回权威消息 UUID 与幂等键 */
export interface ChatStreamMeta {
  conversationUuid: string
  messageUuid: string
  userMessageUuid?: string
  clientRequestId?: string
  agentName?: string
  modelName?: string
}

/** 流式回调 */
export interface ChatStreamHandlers {
  onMeta?: (meta: ChatStreamMeta) => void
  onContext?: (ctx: ChatContextSummary) => void
  onRoute?: (route: ChatRouteDecision) => void
  onStep?: (step: ChatExecutionStep & { phase?: string; durationMs?: number }) => void
  onConfirm?: (payload: ChatConfirmation) => void
  onDelta?: (text: string) => void
  onDone?: (result: any) => void
  onError?: (message: string, payload?: any) => void
}

/** 确认/取消挂起的工作流（聊天写确认单与总工作流 approval 共用） */
export function confirmChat(
  conversationUuid: string,
  approvalId: number,
  data: {
    action: 'approve' | 'reject'
    messageUuid: string
    comment?: string
    payload?: any
    /** 确认来源：workflow=总工作流子流程 approval */
    kind?: 'chat' | 'workflow'
  },
) {
  return post<{ status: string; content: string; output?: any; confirmation?: ChatConfirmation }>(
    `/chat/conversations/${conversationUuid}/confirmations/${approvalId}`,
    data,
  )
}

/** 取登录 token（与 request.ts 保持一致的 storage 兜底逻辑） */
function resolveToken(): string | null {
  try {
    return localStorage.getItem('token') || sessionStorage.getItem('token')
  } catch {
    return null
  }
}

/**
 * 流式提问（SSE）
 * 注意：不能用 axios 封装 —— 它 15s 超时会把长回答掐断
 */
export async function askStream(
  conversationUuid: string,
  question: string,
  handlers: ChatStreamHandlers,
  signal?: AbortSignal,
  clientRequestId?: string,
): Promise<void> {
  const token = resolveToken()
  // 内部 controller 同时承接外部取消和空闲超时，避免超时只能等 reader 自行返回
  const controller = new AbortController()
  const forwardAbort = () => controller.abort(signal?.reason)
  if (signal?.aborted) forwardAbort()
  else signal?.addEventListener('abort', forwardAbort, { once: true })

  try {
    const resp = await fetch(`/api/v1/chat/conversations/${conversationUuid}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ question, clientRequestId }),
      signal: controller.signal,
    })

    const contentType = resp.headers.get('content-type') || ''
    // 前置校验失败时后端返回普通 JSON（code!=0），这里要读出来给出人话提示
    if (!contentType.includes('text/event-stream')) {
      const json = await resp.json().catch(() => null)
      const error = new Error(json?.message || `请求失败（HTTP ${resp.status}）`) as Error & {
        businessCode?: number
        businessData?: any
      }
      error.businessCode = json?.code
      error.businessData = json?.data
      throw error
    }
    if (!resp.body) throw new Error('浏览器不支持流式读取')

    const reader = resp.body.getReader()
    const decoder = new TextDecoder()
    const IDLE_TIMEOUT_MS = 60_000
    let buffer = ''
    let streamDone = false
    let terminal = false
    let idleTimedOut = false
    let idleTimer: ReturnType<typeof setTimeout> | null = null

    const clearIdleTimer = () => {
      if (idleTimer !== null) {
        clearTimeout(idleTimer)
        idleTimer = null
      }
    }

    // 注释心跳也会经过 read，因此按收到的字节重置计时即可覆盖 `: ping`
    const armIdleTimer = () => {
      clearIdleTimer()
      idleTimer = setTimeout(() => {
        idleTimedOut = true
        controller.abort()
        void reader.cancel().catch(() => {})
      }, IDLE_TIMEOUT_MS)
    }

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
      const raw = dataLines.join('\n')
      let payload: any = null
      try {
        payload = JSON.parse(raw)
      } catch {
        return
      }
      switch (event) {
        case 'meta':
          handlers.onMeta?.(payload)
          break
        case 'context':
          handlers.onContext?.(payload)
          break
        case 'route':
          handlers.onRoute?.(payload)
          break
        case 'step':
          handlers.onStep?.(payload)
          break
        case 'confirm':
          handlers.onConfirm?.(payload)
          break
        case 'delta':
          handlers.onDelta?.(String(payload?.text ?? ''))
          break
        case 'done':
          handlers.onDone?.(payload)
          terminal = true
          break
        case 'error':
          handlers.onError?.(String(payload?.message ?? '生成失败'), payload)
          terminal = true
          break
      }
    }

    try {
      armIdleTimer()
      while (!terminal) {
        const { done, value } = await reader.read()
        if (done) {
          streamDone = true
          break
        }
        armIdleTimer()
        buffer += decoder.decode(value, { stream: true })
        // 同时兼容 LF/CRLF，并允许代理把两种换行混用
        const blocks = buffer.split(/\r?\n\r?\n/)
        buffer = blocks.pop() || ''
        for (const block of blocks) {
          if (block.trim()) handleBlock(block)
          if (terminal) break
        }
      }
      buffer += decoder.decode()
      // 流末没有空行结束时，仍尝试消费最后一个完整 data block
      if (!terminal && !idleTimedOut && buffer.trim()) handleBlock(buffer)
      if (idleTimedOut) throw new Error('响应超时，请重试')
    } catch (error) {
      if (idleTimedOut) throw new Error('响应超时，请重试')
      throw error
    } finally {
      clearIdleTimer()
      if (!streamDone) {
        try {
          await reader.cancel()
        } catch {
          /* 已取消/已断流的 reader 不需要再次清理 */
        }
      }
      try {
        reader.releaseLock()
      } catch {
        /* 释放失败不影响上层错误语义 */
      }
    }
  } finally {
    signal?.removeEventListener('abort', forwardAbort)
  }
}
