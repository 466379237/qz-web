import { get, post, patch, del } from './request'

/** 聊天会话 */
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
  status: 'streaming' | 'success' | 'error' | 'aborted'
  contextSummary: ChatContextSummary | null
  agentName: string | null
  modelName: string | null
  durationMs: number | null
  feedback: number
  createdAt: string
  /** 前端流式中标记（后端不返回） */
  pending?: boolean
}

/** 标的预览 */
export interface ChatStockPreview {
  found: boolean
  keyword?: string
  code?: string
  name?: string
  price?: number | null
  changePct?: number | null
  dataDate?: string | null
  dataTime?: string | null
  holding?: boolean
  quantity?: number
  costPrice?: number | null
  pnlRatio?: number | null
}

/** 会话列表 */
export function listConversations(page = 1, pageSize = 20) {
  return get<{ list: ChatConversation[]; page: number; pageSize: number }>('/chat/conversations', { page, pageSize })
}

/** 新建会话 */
export function createConversation(data: { title?: string; stockCode?: string; stockName?: string } = {}) {
  return post<ChatConversation>('/chat/conversations', data)
}

/** 会话详情 + 消息 */
export function getConversation(uuid: string, limit = 50) {
  return get<{ conversation: ChatConversation; messages: ChatMessage[] }>(`/chat/conversations/${uuid}`, { limit })
}

/** 修改会话（标题 / 绑定标的） */
export function updateConversation(uuid: string, data: { title?: string; stockCode?: string | null; stockName?: string | null }) {
  return patch<ChatConversation>(`/chat/conversations/${uuid}`, data)
}

/** 删除会话 */
export function deleteConversation(uuid: string) {
  return del<{ uuid: string }>(`/chat/conversations/${uuid}`)
}

/** 标的预览 */
export function previewStock(keyword: string) {
  return get<ChatStockPreview>(`/chat/stocks/${encodeURIComponent(keyword)}/preview`)
}

/** 消息反馈（赞/踩） */
export function feedbackMessage(uuid: string, value: number) {
  return post<{ uuid: string; feedback: number }>(`/chat/messages/${uuid}/feedback`, { value })
}

/** 流式回调 */
export interface ChatStreamHandlers {
  onMeta?: (meta: { conversationUuid: string; messageUuid: string; agentName?: string; modelName?: string }) => void
  onContext?: (ctx: ChatContextSummary) => void
  onDelta?: (text: string) => void
  onDone?: (result: any) => void
  onError?: (message: string) => void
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
): Promise<void> {
  const token = resolveToken()
  const resp = await fetch(`/api/v1/chat/conversations/${conversationUuid}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ question }),
    signal,
  })

  const contentType = resp.headers.get('content-type') || ''
  // 前置校验失败时后端返回普通 JSON（code!=0），这里要读出来给出人话提示
  if (!contentType.includes('text/event-stream')) {
    const json = await resp.json().catch(() => null)
    throw new Error(json?.message || `请求失败（HTTP ${resp.status}）`)
  }
  if (!resp.body) throw new Error('浏览器不支持流式读取')

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const handleBlock = (block: string) => {
    const lines = block.split('\n')
    let event = 'message'
    const dataLines: string[] = []
    for (const line of lines) {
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
      case 'delta':
        handlers.onDelta?.(String(payload?.text ?? ''))
        break
      case 'done':
        handlers.onDone?.(payload)
        break
      case 'error':
        handlers.onError?.(String(payload?.message ?? '生成失败'))
        break
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split('\n\n')
    buffer = blocks.pop() || ''
    for (const block of blocks) {
      if (block.trim()) handleBlock(block)
    }
  }
  if (buffer.trim()) handleBlock(buffer)
}
