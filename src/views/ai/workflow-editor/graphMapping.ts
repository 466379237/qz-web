import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import type { AiWorkflowDefinition, AiWorkflowDefinitionNode, AiWorkflowNodeType } from '@/types'

/**
 * 定义 ⇄ 画布转换
 *
 * 说明：
 *   - 后端 definition 只有业务语义（节点 + 单出边），没有画布坐标；坐标只存在于前端会话内，
 *     重新打开按「链路顺序」自动纵向排布，避免把 UI 布局写进执行定义；
 *   - 节点 id 即 nodeKey（引擎靠它定位断点/续跑），因此 nodeKey 生成后不允许改名。
 */

export const NODE_TYPE_LABELS: Record<AiWorkflowNodeType, string> = {
  start: '开始',
  llm: 'LLM',
  rule: '规则',
  tool: '工具',
  validate: '校验',
  end: '结束',
}

/** 工具栏可拖拽新增的节点类型（顺序与后端闭集一致） */
export const NODE_PALETTE: Array<{ type: AiWorkflowNodeType; label: string; hint: string }> = [
  { type: 'start', label: '开始', hint: '唯一入口' },
  { type: 'llm', label: 'LLM', hint: '调用 AI 模式' },
  { type: 'rule', label: '规则', hint: '选 handler' },
  { type: 'tool', label: '工具', hint: 'tool_key + 参数' },
  { type: 'validate', label: '校验', hint: '输出契约' },
  { type: 'end', label: '结束', hint: '唯一出口' },
]

const COLUMN_X = 320
const ROW_GAP = 110
const TOP_Y = 40

/** 链路顺序：优先 seq，其次沿 edges 从 start 走一遍，孤立节点按坐标兜底 */
export function orderNodeKeys(def: AiWorkflowDefinition): string[] {
  const nodes = def.nodes ?? []
  const byKey = new Map(nodes.map((n) => [n.nodeKey, n]))
  const nextMap = new Map<string, string>()
  for (const edge of def.edges ?? []) {
    if (!nextMap.has(edge.from)) nextMap.set(edge.from, edge.to)
  }
  const ordered: string[] = []
  const start = nodes.find((n) => n.nodeType === 'start')
  let cursor = start?.nodeKey
  const guard = new Set<string>()
  while (cursor && byKey.has(cursor) && !guard.has(cursor)) {
    ordered.push(cursor)
    guard.add(cursor)
    cursor = nextMap.get(cursor)
  }
  const rest = nodes
    .filter((n) => !guard.has(n.nodeKey))
    .sort((a, b) => Number(a.seq ?? 0) - Number(b.seq ?? 0))
  return [...ordered, ...rest.map((n) => n.nodeKey)]
}

/** definition → 画布（坐标按链路顺序自动排布） */
export function toFlowGraph(def: AiWorkflowDefinition): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const ordered = orderNodeKeys(def)
  const byKey = new Map((def.nodes ?? []).map((n) => [n.nodeKey, n]))
  const nodes: FlowNode[] = ordered.map((key, index) => {
    const node = byKey.get(key) as AiWorkflowDefinitionNode
    return {
      id: key,
      label: `${NODE_TYPE_LABELS[node.nodeType] ?? node.nodeType} · ${key}`,
      position: { x: COLUMN_X, y: TOP_Y + index * ROW_GAP },
      class: `wf-node wf-node--${node.nodeType}`,
      data: {
        nodeType: node.nodeType,
        nodeName: node.nodeName ?? key,
        handlerKey: node.handlerKey ?? '',
        config: node.config ?? {},
        timeoutMs: node.timeoutMs ?? null,
        maxRetry: node.maxRetry ?? null,
      },
    }
  })
  const edges: FlowEdge[] = (def.edges ?? [])
    .filter((e) => byKey.has(e.from) && byKey.has(e.to))
    .map((e) => ({
      id: `${e.from}->${e.to}`,
      source: e.from,
      target: e.to,
      type: 'smoothstep',
      animated: false,
    }))
  return { nodes, edges }
}

/** 画布 → definition（seq 按链路顺序重排，excluded 用于剔除悬空边） */
export function toDefinition(nodes: FlowNode[], edges: FlowEdge[]): AiWorkflowDefinition {
  const keys = new Set(nodes.map((n) => n.id))
  const keptEdges = edges
    .filter((e) => keys.has(e.source) && keys.has(e.target))
    .map((e) => ({ from: e.source, to: e.target }))

  const draft: AiWorkflowDefinition = {
    nodes: nodes.map((n) => ({
      nodeKey: n.id,
      nodeType: n.data?.nodeType,
      nodeName: n.data?.nodeName ?? n.id,
      handlerKey: n.data?.handlerKey || null,
      seq: 0,
      config: Object.keys(n.data?.config ?? {}).length ? n.data.config : null,
      timeoutMs: n.data?.timeoutMs ?? null,
      maxRetry: n.data?.maxRetry ?? null,
    })),
    edges: keptEdges,
  }

  // seq 只用于展示与日志排序，按链路顺序回填，保证引擎执行顺序稳定
  const order = orderNodeKeys(draft)
  order.forEach((key, index) => {
    const node = draft.nodes.find((n) => n.nodeKey === key)
    if (node) node.seq = index + 1
  })

  return draft
}

/** 生成不与现有节点冲突的 nodeKey（如 tool_1、rule_2） */
export function nextNodeKey(nodes: FlowNode[], type: AiWorkflowNodeType): string {
  const used = new Set(nodes.map((n) => n.id))
  let index = 1
  while (used.has(`${type}_${index}`)) index++
  return `${type}_${index}`
}
