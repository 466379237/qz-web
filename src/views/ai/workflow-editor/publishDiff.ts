/**
 * 发布前定义对比（纯前端，不新增后端接口）
 *
 * 输入是两份 definition：
 *   - 当前草稿：编辑器画布实时 toDefinition 的结果（含未保存改动）
 *   - 已发布版本：GET /ai-workflows/workflows/:idOrKey 在 current_version_id 存在时的 nodes/edges
 * 输出节点/边的新增、删除、修改，以及 config 的字段级差异。
 *
 * 身份判定：节点用 nodeKey，边用 edgeKey（缺省回退 from->to）。
 * 因此「节点改名（nodeKey 变了）」展示为「删除 + 新增」，而不是重命名：
 * nodeKey 是引擎断点续跑、step_runs 历史与边引用的唯一身份，改了就是另一个节点；
 * 前端无法可靠判断「删除 A 同时新增 B」到底是改名还是替换，硬猜反而会掩盖真实的增删。
 */
import type { AiWorkflowDefinition, AiWorkflowDefinitionEdge, AiWorkflowDefinitionNode } from '@/types'
import { NODE_TYPE_LABELS } from './graphMapping'

export type DiffChangeKind = 'added' | 'removed' | 'modified'

export interface FieldDiff {
  field: string
  label: string
  before: string
  after: string
}

export interface NodeDiffRow {
  key: string
  title: string
  nodeType: string
  change: DiffChangeKind
  fields: FieldDiff[]
}

export interface EdgeDiffRow {
  key: string
  title: string
  change: DiffChangeKind
  fields: FieldDiff[]
}

export interface PublishDiffResult {
  nodes: NodeDiffRow[]
  edges: EdgeDiffRow[]
  addedNodeCount: number
  removedNodeCount: number
  modifiedNodeCount: number
  addedEdgeCount: number
  removedEdgeCount: number
  modifiedEdgeCount: number
  hasChanges: boolean
}

/** 节点级字段（config 单独展开，position 属于布局不参与发布对比） */
const NODE_FIELDS = [
  'nodeName',
  'nodeType',
  'handlerKey',
  'seq',
  'timeoutMs',
  'maxRetry',
  'outputs',
  'inputs',
  'onError',
  'maxAttempts',
  'fallbackOutput',
  'writeEffect',
  'parentBatchKey',
  'rewindTo',
  'maxRewindAttempts',
] as const

const NODE_FIELD_LABELS: Record<string, string> = {
  nodeName: '名称',
  nodeType: '类型',
  handlerKey: 'handler',
  seq: '执行顺序',
  timeoutMs: '超时(ms)',
  maxRetry: '重试次数',
  outputs: '输出变量',
  inputs: '输入映射',
  onError: '失败策略',
  maxAttempts: '最大尝试',
  fallbackOutput: '兜底输出',
  writeEffect: '写副作用',
  parentBatchKey: '所属容器',
  rewindTo: '失败回退到',
  maxRewindAttempts: '最大回退次数',
}

const EDGE_FIELDS = ['from', 'to', 'label', 'priority', 'conditionKey', 'conditionArgs', 'isDefault'] as const

const EDGE_FIELD_LABELS: Record<string, string> = {
  from: '起点',
  to: '终点',
  label: '标签',
  priority: '优先级',
  conditionKey: '条件',
  conditionArgs: '条件参数',
  isDefault: '默认边',
}

/** 统一可比较值：null/undefined/空串视为同一档，对象/数组走 JSON */
function stableValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

/** 展示值：对象压缩成 JSON，空值统一显示占位符（由模板渲染） */
function displayValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

/**
 * config 扁平化：嵌套对象展开成 config.a.b，数组整体作为一个值。
 * 这样温度、模式、sourceVar 等字段的变化能逐项落到「字段级」，
 * 而不是一行「config 变了」。
 */
function flattenConfig(config: unknown, prefix = 'config'): Record<string, unknown> {
  if (config === undefined || config === null) return {}
  if (typeof config !== 'object' || Array.isArray(config)) return { [prefix]: config }
  const flat: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(config as Record<string, unknown>)) {
    const path = `${prefix}.${key}`
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(flat, flattenConfig(value, path))
    } else {
      flat[path] = value
    }
  }
  return flat
}

function collectFieldDiffs(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  labels: Record<string, string>,
): FieldDiff[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  const diffs: FieldDiff[] = []
  for (const key of [...keys].sort()) {
    const beforeValue = before[key]
    const afterValue = after[key]
    if (stableValue(beforeValue) === stableValue(afterValue)) continue
    diffs.push({
      field: key,
      label: labels[key] ?? key,
      before: displayValue(beforeValue),
      after: displayValue(afterValue),
    })
  }
  return diffs
}

function nodeComparable(node: AiWorkflowDefinitionNode): Record<string, unknown> {
  const flat: Record<string, unknown> = {}
  for (const field of NODE_FIELDS) flat[field] = (node as unknown as Record<string, unknown>)[field]
  Object.assign(flat, flattenConfig(node.config))
  return flat
}

function edgeComparable(edge: AiWorkflowDefinitionEdge): Record<string, unknown> {
  const flat: Record<string, unknown> = {}
  for (const field of EDGE_FIELDS) flat[field] = (edge as unknown as Record<string, unknown>)[field]
  return flat
}

function edgeIdentity(edge: AiWorkflowDefinitionEdge): string {
  const explicit = (edge as unknown as Record<string, unknown>).edgeKey
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim()
  return `${edge.from ?? ''}->${edge.to ?? ''}`
}

function nodeTitle(node: AiWorkflowDefinitionNode): string {
  const typeLabel = NODE_TYPE_LABELS[node.nodeType] ?? node.nodeType
  return `${typeLabel} · ${node.nodeKey}`
}

function edgeTitle(edge: AiWorkflowDefinitionEdge): string {
  return `${edge.from ?? '?'} → ${edge.to ?? '?'}`
}

const CHANGE_ORDER: Record<DiffChangeKind, number> = { added: 0, removed: 1, modified: 2 }

/** 对比两份定义，返回可直接喂给表格的行数据 */
export function diffDefinitions(
  draft: AiWorkflowDefinition,
  published: AiWorkflowDefinition,
): PublishDiffResult {
  const draftNodes = new Map((draft.nodes ?? []).map((node) => [node.nodeKey, node]))
  const publishedNodes = new Map((published.nodes ?? []).map((node) => [node.nodeKey, node]))
  const draftEdges = new Map((draft.edges ?? []).map((edge) => [edgeIdentity(edge), edge]))
  const publishedEdges = new Map((published.edges ?? []).map((edge) => [edgeIdentity(edge), edge]))

  const nodeRows: NodeDiffRow[] = []
  for (const [key, node] of draftNodes) {
    const base = publishedNodes.get(key)
    if (!base) {
      nodeRows.push({ key, title: nodeTitle(node), nodeType: node.nodeType, change: 'added', fields: [] })
      continue
    }
    const fields = collectFieldDiffs(nodeComparable(base), nodeComparable(node), NODE_FIELD_LABELS)
    if (fields.length) {
      nodeRows.push({ key, title: nodeTitle(node), nodeType: node.nodeType, change: 'modified', fields })
    }
  }
  for (const [key, node] of publishedNodes) {
    if (draftNodes.has(key)) continue
    nodeRows.push({ key, title: nodeTitle(node), nodeType: node.nodeType, change: 'removed', fields: [] })
  }

  const edgeRows: EdgeDiffRow[] = []
  for (const [key, edge] of draftEdges) {
    const base = publishedEdges.get(key)
    if (!base) {
      edgeRows.push({ key, title: edgeTitle(edge), change: 'added', fields: [] })
      continue
    }
    const fields = collectFieldDiffs(edgeComparable(base), edgeComparable(edge), EDGE_FIELD_LABELS)
    if (fields.length) {
      edgeRows.push({ key, title: edgeTitle(edge), change: 'modified', fields })
    }
  }
  for (const [key, edge] of publishedEdges) {
    if (draftEdges.has(key)) continue
    edgeRows.push({ key, title: edgeTitle(edge), change: 'removed', fields: [] })
  }

  nodeRows.sort((a, b) => CHANGE_ORDER[a.change] - CHANGE_ORDER[b.change] || a.key.localeCompare(b.key))
  edgeRows.sort((a, b) => CHANGE_ORDER[a.change] - CHANGE_ORDER[b.change] || a.key.localeCompare(b.key))

  const count = (rows: Array<{ change: DiffChangeKind }>, kind: DiffChangeKind) =>
    rows.filter((row) => row.change === kind).length

  return {
    nodes: nodeRows,
    edges: edgeRows,
    addedNodeCount: count(nodeRows, 'added'),
    removedNodeCount: count(nodeRows, 'removed'),
    modifiedNodeCount: count(nodeRows, 'modified'),
    addedEdgeCount: count(edgeRows, 'added'),
    removedEdgeCount: count(edgeRows, 'removed'),
    modifiedEdgeCount: count(edgeRows, 'modified'),
    hasChanges: nodeRows.length > 0 || edgeRows.length > 0,
  }
}

/** 变更类型 → 中文与标签色（弹窗与表格共用一份口径） */
export const CHANGE_LABELS: Record<DiffChangeKind, string> = {
  added: '新增',
  removed: '删除',
  modified: '修改',
}

/** 模板里 row.change 来自表格 slot（any），用函数收口避免用 any 索引字面量对象 */
export function changeLabel(change: DiffChangeKind): string {
  return CHANGE_LABELS[change] ?? change
}

export function changeTagType(change: DiffChangeKind): 'success' | 'danger' | 'warning' {
  if (change === 'added') return 'success'
  if (change === 'removed') return 'danger'
  return 'warning'
}
