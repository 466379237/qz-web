import type {
  CreateInvestmentEventDto,
  InvestmentEventLevel,
  InvestmentEventStatus,
} from '@/types'

/** 批量导入格式范文（Markdown 列表） */
export const INVESTMENT_EVENT_IMPORT_SAMPLE = `- 事件: 美联储降息预期升温
  - 发生时间: 2026-08-10 09:30:00
  - 等级: 高
  - 状态: 关注
  - 详情: 市场预期美联储将在下次议息会议降息25bp，关注降息敏感板块。
  - 备注: 持续跟踪

- 事件: 新能源汽车补贴政策调整
  - 发生时间: 2026-08-11 15:00
  - 等级: 中
  - 状态: 紧急
  - 详情: 工信部发布新能源车购置税减免细则调整通知。`

/** 格式说明（弹窗展示） */
export const INVESTMENT_EVENT_IMPORT_FORMAT_HELP = `使用 Markdown 无序列表，每条事件以一个「- 事件:」开头，其余字段用子列表缩进。

必填：事件、发生时间
选填：等级（高/中/低，默认中）、状态（关注/紧急/忽略/押后，默认关注）、详情、备注

发生时间支持：2026-08-10 09:30:00、2026-08-10 09:30、2026-08-10`

export interface ParsedInvestmentEventImportItem extends CreateInvestmentEventDto {
  /** 原文块序号（从 1 开始） */
  blockIndex: number
}

export interface ParseInvestmentEventImportResult {
  items: ParsedInvestmentEventImportItem[]
  errors: Array<{ blockIndex: number; message: string }>
}

const FIELD_LINE_RE = /^([^:：]{1,20})[:：]\s*(.*)$/
const EVENT_START_LINE_RE = /^\s*(?:-\s*)+事件[:：]\s*/

const LEVEL_MAP: Record<string, InvestmentEventLevel> = {
  高: 'HIGH',
  HIGH: 'HIGH',
  中: 'MEDIUM',
  MEDIUM: 'MEDIUM',
  低: 'LOW',
  LOW: 'LOW',
}

const STATUS_MAP: Record<string, InvestmentEventStatus> = {
  关注: 'FOLLOWING',
  FOLLOWING: 'FOLLOWING',
  紧急: 'URGENT',
  URGENT: 'URGENT',
  忽略: 'IGNORED',
  IGNORED: 'IGNORED',
  押后: 'DEFERRED',
  DEFERRED: 'DEFERRED',
}

function normalizeFieldKey(raw: string): string {
  const key = raw.trim().toLowerCase()
  if (['事件', '标题', 'title'].includes(key)) return 'title'
  if (['发生时间', '时间', 'occurredat', 'occurred_at'].includes(key)) return 'occurredAt'
  if (['等级', 'level'].includes(key)) return 'level'
  if (['状态', 'status'].includes(key)) return 'status'
  if (['详情', '内容', 'content'].includes(key)) return 'content'
  if (['备注', 'note'].includes(key)) return 'note'
  return key
}

/** 去掉 Markdown 列表符与加粗等装饰 */
function stripMdLine(line: string): string {
  return line
    .replace(/^\s*(?:[-*+]\s*)+/, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .trim()
}

/** 按「- 事件:」拆分为多条事件块 */
function splitEventBlocks(text: string): string[] {
  const lines = text.split('\n')
  const blocks: string[] = []
  let current: string[] = []

  for (const line of lines) {
    if (EVENT_START_LINE_RE.test(line)) {
      if (current.length) blocks.push(current.join('\n'))
      current = [line]
      continue
    }
    if (current.length) current.push(line)
    else if (line.trim()) current.push(line)
  }

  if (current.length) blocks.push(current.join('\n'))
  return blocks.map((b) => b.trim()).filter(Boolean)
}

/** 归一化发生时间为 YYYY-MM-DD HH:mm:ss */
export function normalizeOccurredAt(value: string): string | null {
  const s = String(value || '').trim()
  if (!s) return null
  const full = s.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (full) {
    const hh = full[2].padStart(2, '0')
    const mm = full[3].padStart(2, '0')
    const ss = (full[4] || '00').padStart(2, '0')
    return `${full[1]} ${hh}:${mm}:${ss}`
  }
  const dateOnly = s.match(/^(\d{4}-\d{2}-\d{2})$/)
  if (dateOnly) return `${dateOnly[1]} 00:00:00`
  return null
}

function parseLevel(value: string): InvestmentEventLevel | undefined {
  const key = value.trim()
  return LEVEL_MAP[key] || LEVEL_MAP[key.toUpperCase()]
}

function parseStatus(value: string): InvestmentEventStatus | undefined {
  const key = value.trim()
  return STATUS_MAP[key] || STATUS_MAP[key.toUpperCase()]
}

function parseEventBlock(block: string, blockIndex: number) {
  const lines = block.split('\n')
  const draft: Partial<CreateInvestmentEventDto> = {}
  let currentMultilineField: 'content' | 'note' | null = null

  for (const rawLine of lines) {
    const trimmed = stripMdLine(rawLine)
    if (!trimmed) continue

    const match = trimmed.match(FIELD_LINE_RE)
    if (match) {
      const fieldKey = normalizeFieldKey(match[1])
      const fieldValue = match[2].trim()
      currentMultilineField = null

      if (fieldKey === 'title') draft.title = fieldValue
      else if (fieldKey === 'occurredAt') draft.occurredAt = normalizeOccurredAt(fieldValue) || undefined
      else if (fieldKey === 'level') draft.level = parseLevel(fieldValue)
      else if (fieldKey === 'status') draft.status = parseStatus(fieldValue)
      else if (fieldKey === 'content') {
        draft.content = fieldValue
        currentMultilineField = 'content'
      } else if (fieldKey === 'note') {
        draft.note = fieldValue
        currentMultilineField = 'note'
      }
      continue
    }

    if (currentMultilineField === 'content') {
      draft.content = draft.content ? `${draft.content}\n${trimmed}` : trimmed
    } else if (currentMultilineField === 'note') {
      draft.note = draft.note ? `${draft.note}\n${trimmed}` : trimmed
    }
  }

  return { draft, blockIndex }
}

/** 解析批量导入文本（Markdown 列表格式） */
export function parseInvestmentEventImportText(text: string): ParseInvestmentEventImportResult {
  const normalized = String(text || '').replace(/\r\n/g, '\n').trim()
  if (!normalized) {
    return { items: [], errors: [{ blockIndex: 0, message: '导入内容不能为空' }] }
  }

  const blocks = splitEventBlocks(normalized)
  const items: ParsedInvestmentEventImportItem[] = []
  const errors: Array<{ blockIndex: number; message: string }> = []

  blocks.forEach((block, idx) => {
    const blockIndex = idx + 1
    const { draft } = parseEventBlock(block, blockIndex)

    const title = String(draft.title || '').trim()
    const occurredAt = draft.occurredAt

    if (!title) {
      errors.push({ blockIndex, message: '缺少必填字段「事件」' })
      return
    }
    if (!occurredAt) {
      errors.push({ blockIndex, message: '缺少或无法识别「发生时间」' })
      return
    }

    items.push({
      blockIndex,
      title,
      occurredAt,
      level: draft.level || 'MEDIUM',
      status: draft.status || 'FOLLOWING',
      content: draft.content?.trim() || undefined,
      note: draft.note?.trim() || undefined,
    })
  })

  if (!items.length && !errors.length) {
    errors.push({ blockIndex: 0, message: '未解析到有效事件，请使用「- 事件:」开头的 Markdown 列表格式' })
  }

  return { items, errors }
}
