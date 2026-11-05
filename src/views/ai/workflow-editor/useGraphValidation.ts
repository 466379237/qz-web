import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import type { AiWorkflowEditorMeta } from '@/types'
import { BRANCH_CONDITION_ARG_MODES, BRANCH_CONDITION_KEYS, branchConditionArgKeys } from './graphMapping'

/**
 * 前端即时校验（保存前的第一道闸）
 *
 * 与后端 definition.ts 保持同一口径：start/end 唯一、非 branch 节点单出边、无环、无重复边、全可达、
 * 必填 handler、config 键必须在后端下发的白名单内，以及 branch 的多出边 / 默认边 / 条件 / priority 约束。
 * 前端这一层只为「立刻告诉用户哪里不对」，权威判定仍在后端（绕不过去）。
 */

/** 一条校验错误：带 nodeKey / edgeKey 以便点击定位到画布上的具体节点 */
export interface ValidationIssue {
  message: string
  nodeKey?: string
  edgeKey?: string
}

export interface GraphValidationResult {
  ok: boolean
  /** 结构化问题（点击定位用） */
  issues: ValidationIssue[]
  /** 纯文本问题（兼容旧展示/日志） */
  errors: string[]
}

export function nodeLabel(node: FlowNode): string {
  return `${node.id}（${node.data?.nodeType ?? '?'}）`
}

/** 某节点的出边数量（end 不许有出边；branch 允许多条，其余最多 1 条） */
function outgoingOf(nodeId: string, edges: FlowEdge[]): FlowEdge[] {
  return edges.filter((e) => e.source === nodeId)
}

/** 边在画布/trace 上用于定位的标识 */
function edgeKeyOf(edge: FlowEdge): string {
  return String(edge.data?.edgeKey ?? edge.id)
}

/** 边的展示文案（Vue Flow 的 label 与 data.label 任一有值即算已命名） */
function edgeLabelOf(edge: FlowEdge): string {
  const raw = edge.data?.label ?? (typeof edge.label === 'string' ? edge.label : '')
  return String(raw ?? '').trim()
}

/** 目标是否可达源（成环判定：加 source→target 后若 target 能回到 source 即成环） */
function canReach(from: string, target: string, edges: FlowEdge[]): boolean {
  const queue = [from]
  const seen = new Set<string>()
  while (queue.length) {
    const current = queue.shift() as string
    if (current === target) return true
    if (seen.has(current)) continue
    seen.add(current)
    for (const edge of edges) {
      if (edge.source === current) queue.push(edge.target)
    }
  }
  return false
}

/** 连线即时校验：不合法直接拒绝，不让用户先画上去再保存失败 */
export function checkConnection(
  source: string,
  target: string,
  nodes: FlowNode[],
  edges: FlowEdge[],
): { ok: boolean; reason?: string } {
  if (source === target) return { ok: false, reason: '不能连到自己' }
  const sourceNode = nodes.find((n) => n.id === source)
  const targetNode = nodes.find((n) => n.id === target)
  if (!sourceNode || !targetNode) return { ok: false, reason: '节点不存在' }
  if (sourceNode.data?.nodeType === 'end') return { ok: false, reason: 'end 节点不能再往外出边' }
  if (targetNode.data?.nodeType === 'start') return { ok: false, reason: 'start 节点不能有入边' }
  const outgoing = outgoingOf(source, edges)
  // branch 是唯一允许多出边的节点（条件分支需要 ≥2 条）；其它节点仍保持 P0 的单出边口径
  if (sourceNode.data?.nodeType !== 'branch' && outgoing.length >= 1) {
    return { ok: false, reason: `${source} 已有出边（→ ${outgoing[0].target}），只有 branch 节点允许多出边` }
  }
  if (edges.some((e) => e.source === source && e.target === target)) {
    return { ok: false, reason: '这条边已存在' }
  }
  if (canReach(target, source, edges)) {
    return { ok: false, reason: `会形成环：${target} 已能走回 ${source}` }
  }
  return { ok: true }
}

/** 保存前全量校验 */
export function validateGraph(
  nodes: FlowNode[],
  edges: FlowEdge[],
  meta: AiWorkflowEditorMeta | null,
): GraphValidationResult {
  const issues: ValidationIssue[] = []
  const push = (message: string, nodeKey?: string, edgeKey?: string) => {
    issues.push({ message, nodeKey, edgeKey })
  }

  const startNodes = nodes.filter((n) => n.data?.nodeType === 'start')
  const endNodes = nodes.filter((n) => n.data?.nodeType === 'end')

  if (nodes.length === 0) push('画布为空，至少需要 start 与 end')
  if (startNodes.length !== 1) {
    push(`必须且只能有 1 个 start 节点（当前 ${startNodes.length} 个）`, startNodes[0]?.id)
  }
  if (endNodes.length !== 1) {
    push(`必须且只能有 1 个 end 节点（当前 ${endNodes.length} 个）`, endNodes[0]?.id)
  }

  for (const node of nodes) {
    const type = node.data?.nodeType
    const outgoing = outgoingOf(node.id, edges)
    const incoming = edges.filter((e) => e.target === node.id)
    if (type === 'end' && outgoing.length > 0) push(`${node.id} 是 end，不能有出边`, node.id)
    if (type === 'start' && incoming.length > 0) push(`${node.id} 是 start，不能有入边`, node.id)
    if (type !== 'end' && outgoing.length === 0) push(`${node.id} 没有出边，执行会在此中断`, node.id)
    if (type !== 'branch' && outgoing.length > 1) {
      push(`${node.id} 有 ${outgoing.length} 条出边，只有 branch 节点允许多出边`, node.id)
    }
    if (type === 'rule' && !node.data?.handlerKey) push(`${node.id} 是规则节点，必须选择 handlerKey`, node.id)
    if (type === 'tool' && !node.data?.handlerKey) push(`${node.id} 是工具节点，必须选择 tool_key`, node.id)
    if (type === 'branch') checkBranchNode(node, outgoing, push)
    for (const message of checkConfigKeys(node, meta)) push(message, node.id)
  }

  const sigs = new Set<string>()
  for (const edge of edges) {
    const sig = `${edge.source}->${edge.target}`
    if (sigs.has(sig)) push(`重复的边：${edge.source} → ${edge.target}`, undefined, sig)
    sigs.add(sig)
  }

  // 可达性 + 环：从 start 走一遍，走过的节点数应等于总数；重访即为环
  if (startNodes.length === 1) {
    const visiting = new Set<string>()
    const visited = new Set<string>()
    let cyclePath = ''
    const walk = (id: string): void => {
      if (cyclePath) return
      if (visiting.has(id)) {
        cyclePath = id
        return
      }
      if (visited.has(id)) return
      visiting.add(id)
      for (const edge of edges.filter((e) => e.source === id)) walk(edge.target)
      visiting.delete(id)
      visited.add(id)
    }
    walk(startNodes[0].id)
    if (cyclePath) push(`检测到环（经过 ${cyclePath}）`, cyclePath)
    const unreachable = nodes.filter((n) => !visited.has(n.id)).map((n) => n.id)
    if (unreachable.length) push(`从 start 不可达：${unreachable.join('、')}`, unreachable[0])
  }

  return { ok: issues.length === 0, issues, errors: issues.map((issue) => issue.message) }
}

/**
 * branch 节点约束（与后端 assertBranchShape 同口径）
 * 多路分支必须「≥2 条出边 + 恰 1 条默认边 + 非默认边有 conditionKey/label + priority 唯一」，
 * 少一条都会让执行退化成「随机走一条」，所以保存前先拦住。
 */
function checkBranchNode(
  node: FlowNode,
  outgoing: FlowEdge[],
  push: (message: string, nodeKey?: string, edgeKey?: string) => void,
): void {
  if (outgoing.length < 2) {
    push(`branch 节点 ${node.id} 至少需要 2 条出边（当前 ${outgoing.length} 条）`, node.id)
  }
  if (node.data?.handlerKey) push(`branch 节点 ${node.id} 不能设置 handlerKey`, node.id)
  if (node.data?.config && Object.keys(node.data.config).length) {
    push(`branch 节点 ${node.id} 的 config 只允许空对象`, node.id)
  }

  const defaults = outgoing.filter((edge) => edge.data?.isDefault === true)
  if (defaults.length !== 1) {
    push(
      `branch 节点 ${node.id} 必须恰有 1 条默认边（当前 ${defaults.length} 条）`,
      node.id,
      defaults[0] ? edgeKeyOf(defaults[0]) : undefined,
    )
  }

  // 未设置 priority 的新边由保存时统一重编号（0,1,2…），这里只检查已设置值是否重复
  const priorityOwner = new Map<number, string>()
  for (const edge of outgoing) {
    const key = edgeKeyOf(edge)
    const isDefault = edge.data?.isDefault === true
    const conditionKey = String(edge.data?.conditionKey ?? '').trim()
    if (isDefault) {
      if (conditionKey) push(`branch 节点 ${node.id} 的默认边 ${key} 不能配置 conditionKey`, node.id, key)
      if (hasNonEmptyArgs(edge)) push(`branch 节点 ${node.id} 的默认边 ${key} 不能配置条件参数`, node.id, key)
    } else {
      if (!conditionKey) {
        push(`branch 节点 ${node.id} 的分支边 ${key} 缺少 conditionKey（非默认边必须指定边条件）`, node.id, key)
      } else if (!BRANCH_CONDITION_KEYS.includes(conditionKey)) {
        push(`branch 节点 ${node.id} 的分支边 ${key} 的 conditionKey 不在白名单内: ${conditionKey}`, node.id, key)
      } else {
        checkConditionArgs(node, edge, conditionKey, push)
      }
      if (!edgeLabelOf(edge)) push(`branch 节点 ${node.id} 的分支边 ${key} 缺少 label`, node.id, key)
    }
    if (edge.data?.priority === undefined || edge.data?.priority === null) continue
    const priority = Number(edge.data.priority)
    const prevKey = priorityOwner.get(priority)
    if (prevKey) {
      push(`branch 节点 ${node.id} 的出边 priority ${priority} 重复（${prevKey} 与 ${key}）`, node.id, key)
    } else {
      priorityOwner.set(priority, key)
    }
  }
}

/** 边上是否有非空条件参数对象 */
function hasNonEmptyArgs(edge: FlowEdge): boolean {
  const args = edge.data?.conditionArgs
  return Boolean(args && typeof args === 'object' && !Array.isArray(args) && Object.keys(args).length)
}

/**
 * C-B1 变量型条件参数校验（与后端 validateBranchConditionArgs 同口径）
 * 只校验白名单键与必需参数，路径是否真的存在留给运行时（BRANCH_INPUT_MISSING）。
 */
function checkConditionArgs(
  node: FlowNode,
  edge: FlowEdge,
  conditionKey: string,
  push: (message: string, nodeKey?: string, edgeKey?: string) => void,
): void {
  const key = edgeKeyOf(edge)
  const mode = BRANCH_CONDITION_ARG_MODES[conditionKey] ?? 'none'
  const rawArgs = edge.data?.conditionArgs
  const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
    ? rawArgs as Record<string, any>
    : {}
  const allowed = branchConditionArgKeys(conditionKey)

  if (mode === 'none') {
    if (Object.keys(args).length) {
      push(`branch 节点 ${node.id} 的边 ${key} 条件 ${conditionKey} 不接收条件参数（${Object.keys(args).join('、')}）`, node.id, key)
    }
    return
  }
  for (const argKey of Object.keys(args)) {
    if (!allowed.includes(argKey)) {
      push(`branch 节点 ${node.id} 的边 ${key} 含未知条件参数 ${argKey}（${conditionKey} 只允许 ${allowed.join('、')}）`, node.id, key)
    }
  }
  if (!String(args.source ?? '').trim()) {
    push(`branch 节点 ${node.id} 的边 ${key} 缺少必需参数 source（如 vars.xxx / input.xxx）`, node.id, key)
  }
  if (mode === 'sourceValue' && args.value === undefined) {
    push(`branch 节点 ${node.id} 的边 ${key} 缺少必需参数 value`, node.id, key)
  }
  if (mode === 'sourceValues' && !Array.isArray(args.values)) {
    push(`branch 节点 ${node.id} 的边 ${key} 的 values 必须是数组`, node.id, key)
  }
  if ((conditionKey === 'var.gte' || conditionKey === 'var.lte') && args.value !== undefined
    && !Number.isFinite(Number(args.value))) {
    push(`branch 节点 ${node.id} 的边 ${key} 的 value 必须是数值（${conditionKey}）`, node.id, key)
  }
}

/** config 键必须在后端下发的白名单内，且不能出现实现类字段 */
function checkConfigKeys(node: FlowNode, meta: AiWorkflowEditorMeta | null): string[] {
  const errors: string[] = []
  const config = node.data?.config
  if (!config || typeof config !== 'object') return errors
  const keys = Object.keys(config)
  const forbidden = meta?.forbiddenConfigKeys ?? []
  for (const key of keys) {
    if (forbidden.includes(key.toLowerCase())) {
      errors.push(`${node.id} 的 config 含禁用字段 ${key}（只能选 handler + 白名单参数）`)
    }
  }
  if (!meta) return errors
  const type = node.data?.nodeType
  const handlerKey = node.data?.handlerKey
  const allowed = type === 'rule'
    ? (meta.ruleHandlers.find((h) => h.key === handlerKey)?.configKeys ?? [])
    : (meta.configKeys[type] ?? [])
  for (const key of keys) {
    if (!allowed.includes(key) && !forbidden.includes(key.toLowerCase())) {
      errors.push(`${node.id} 的 config 字段 ${key} 不在 ${type === 'rule' ? `handler ${handlerKey}` : type} 的白名单内`)
    }
  }
  return errors
}
