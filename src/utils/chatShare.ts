import { parseBeijingTime } from './dayjs'
import type { ChatMessage } from '@/api/chat'

/** 单个 JSON 字段最长输出字符数，避免分享文本失控 */
const JSON_FIELD_LIMIT = 4000

/** 序列化 JSON；超长时截断，保证剪贴板内容可控 */
function serialize(value: unknown): string {
  try {
    const text = JSON.stringify(value, null, 2)
    if (!text) return ''
    return text.length > JSON_FIELD_LIMIT ? `${text.slice(0, JSON_FIELD_LIMIT)}\n…（已截断）` : text
  } catch {
    return String(value)
  }
}

/** 对象/数组转成 fenced JSON 代码块；字符串原样输出 */
function toBlock(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  const text = serialize(value)
  return text ? `\`\`\`json\n${text}\n\`\`\`` : ''
}

function routeTypeLabel(type?: string): string {
  if (type === 'workflow') return '工作流'
  if (type === 'tool') return '工具'
  if (type === 'chat') return '闲聊'
  return type || '—'
}

function executionStatusLabel(status?: string): string {
  if (status === 'SUCCESS') return '成功'
  if (status === 'FAILED') return '失败'
  return status || '—'
}

/** 本次注入的数据摘要（口径与聊天窗口折叠区保持一致） */
function buildContextLines(message: ChatMessage): string[] {
  const ctx = message.contextSummary
  if (!ctx) return []
  const lines: string[] = []
  if (ctx.stock?.name) lines.push(`- 标的：${ctx.stock.name}（${ctx.stock.code || '—'}）`)
  if (ctx.quote) {
    lines.push(`- 行情：${ctx.quote.price} 元，${ctx.quote.changePct}%，量 ${ctx.quote.volume}`)
    if (ctx.quote.dataDate) lines.push(`- 行情时间：${ctx.quote.dataDate} ${ctx.quote.dataTime || ''}`)
  } else if (ctx.stock) {
    lines.push('- 行情：本次未取到')
  }
  if (ctx.holding) {
    lines.push(`- 持仓：${ctx.holding.quantity} 股，成本 ${ctx.holding.costPrice} 元`)
    if (ctx.holding.pnlRatio != null) lines.push(`- 浮动盈亏：${ctx.holding.pnlRatio}%`)
  } else if (ctx.stock) {
    lines.push('- 持仓：当前未持有')
  }
  if (ctx.dimensions) lines.push(`- 增强维度：${ctx.dimensions}`)
  return lines
}

/**
 * 拼装「分享」文本：提问 + 回答 + 路由决策 + 方法入参 + 执行出参 + 数据摘要 + 错误。
 * 纯函数，方便复制到剪贴板或后续导出复用。
 */
export function buildChatShareText(message: ChatMessage, question?: string): string {
  const orchestration = message.orchestration
  const route = orchestration?.route
  const sections: string[] = []

  const meta: string[] = []
  if (message.createdAt) meta.push(`- 时间：${parseBeijingTime(message.createdAt).format('YYYY-MM-DD HH:mm:ss')}`)
  if (message.agentName) meta.push(`- 智能体：${message.agentName}`)
  if (message.modelName) meta.push(`- 模型：${message.modelName}`)
  if (message.durationMs) meta.push(`- 耗时：${(message.durationMs / 1000).toFixed(1)}s`)
  if (route) {
    meta.push(`- 路由：${routeTypeLabel(route.type)}${route.targetKey ? ` · ${route.targetKey}` : ''}`)
    if (route.reason) meta.push(`- 理由：${route.reason}`)
    if (route.confidence != null) meta.push(`- 置信度：${route.confidence}`)
  }
  if (meta.length) sections.push(['## AI 回答分享', ...meta].join('\n'))

  if (question) sections.push(`### 提问\n${question}`)
  if (message.content) sections.push(`### 回答\n${message.content}`)

  const callParts: string[] = []
  const argsBlock = toBlock(route?.args)
  if (argsBlock) callParts.push(`#### 决策参数\n${argsBlock}`)
  if (route?.calls?.length) {
    route.calls.forEach((call, index) => {
      const lines = [`#### 方法调用 ${index + 1}：${call.toolKey}`]
      const callArgs = toBlock(call.args)
      if (callArgs) lines.push(`入参：\n${callArgs}`)
      callParts.push(lines.join('\n'))
    })
  }
  if (callParts.length) sections.push(`### 调用信息\n${callParts.join('\n\n')}`)

  if (orchestration?.executions?.length) {
    const execParts = orchestration.executions.map((step, index) => {
      const extra = [
        step.runId ? `run ${step.runId}` : '',
        executionStatusLabel(step.status),
        step.durationMs ? `${step.durationMs}ms` : '',
      ].filter(Boolean).join('，')
      const lines = [`#### ${index + 1}. ${step.targetKey}（${extra}）`]
      const output = toBlock(step.output)
      if (output) lines.push(`出参：\n${output}`)
      if (step.error) lines.push(`错误：${step.error}`)
      return lines.join('\n')
    })
    sections.push(`### 执行结果\n${execParts.join('\n\n')}`)
  }

  const confirmation = orchestration?.confirmation
  if (confirmation?.summary != null) {
    sections.push(`### 待确认摘要\n${toBlock(confirmation.summary)}`)
  }

  const ctxLines = buildContextLines(message)
  if (ctxLines.length) sections.push(`### 数据摘要\n${ctxLines.join('\n')}`)

  if (orchestration?.error) sections.push(`### 错误\n${orchestration.error}`)

  return sections.join('\n\n')
}
