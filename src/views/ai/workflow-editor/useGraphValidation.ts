import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import type { AiWorkflowEditorMeta } from '@/types'
import { BRANCH_CONDITION_ARG_MODES, BRANCH_CONDITION_KEYS, branchConditionArgKeys } from './graphMapping'
import { collectBatchHints, parentBatchKeyOf } from './batchConstraints'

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

/**
 * 边的展示文案只认 data.label
 * 不能读 Vue Flow 顶层 label：画布会给扇出/聚合边派生展示文案，读它会让校验误以为用户已命名。
 */
function edgeLabelOf(edge: FlowEdge): string {
  return String(edge.data?.label ?? '').trim()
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
  const sourceType = sourceNode.data?.nodeType
  const targetType = targetNode.data?.nodeType
  if (sourceType === 'end') return { ok: false, reason: 'end 节点不能再往外出边' }
  if (targetType === 'start') return { ok: false, reason: 'start 节点不能有入边' }

  const sourceParent = parentBatchKeyOf(sourceNode)
  const targetParent = parentBatchKeyOf(targetNode)

  // 批量容器：出边必须指向自己的成员（入口），这是后端 batch 的硬约束
  if (sourceType === 'batch' && targetParent !== source) {
    return {
      ok: false,
      reason: `批量容器 ${source} 的唯一出边必须指向容器内节点（${target} 的所属容器是 ${targetParent || '无'}）`,
    }
  }
  // 容器内节点：只能由容器 batch 节点或同容器成员连入（单入口）
  if (targetParent && targetParent !== source && targetParent !== sourceParent) {
    return {
      ok: false,
      reason: `${target} 属于批量容器 ${targetParent}；容器只能由 batch 节点或同容器成员连入（单入口）`,
    }
  }
  // 出容器：branch 不能出容器；单出口约束下先拦住第二条出容器的边
  if (sourceParent && sourceParent !== targetParent) {
    if (sourceType === 'branch') {
      return { ok: false, reason: `容器 ${sourceParent} 内的分支 ${source} 不能连到容器外（分支只能在容器内分流）` }
    }
    const memberIds = new Set(
      nodes.filter((node) => parentBatchKeyOf(node) === sourceParent).map((node) => node.id),
    )
    const existingExit = edges.find(
      (edge) => memberIds.has(edge.source) && !memberIds.has(edge.target) && edge.source !== source,
    )
    if (existingExit) {
      return {
        ok: false,
        reason: `容器 ${sourceParent} 已有出口 ${existingExit.source} → ${existingExit.target}；单出口约束下不能再从 ${source} 出容器`,
      }
    }
  }

  const outgoing = outgoingOf(source, edges)
  // branch 是唯一允许多出边的节点（条件分支需要 ≥2 条）；其它节点仍保持 P0 的单出边口径
  if (sourceType !== 'branch' && outgoing.length >= 1) {
    const reason = sourceType === 'batch'
      ? `批量容器 ${source} 只能有 1 条出边（→ ${outgoing[0].target}），请先删除多余出边`
      : `${source} 已有出边（→ ${outgoing[0].target}），只有 branch 节点允许多出边`
    return { ok: false, reason }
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
    if (type !== 'branch' && type !== 'batch' && outgoing.length > 1) {
      push(`${node.id} 有 ${outgoing.length} 条出边，只有 branch 节点允许多出边`, node.id)
    }
    if (type === 'rule' && !node.data?.handlerKey) push(`${node.id} 是规则节点，必须选择 handlerKey`, node.id)
    if (type === 'tool' && !node.data?.handlerKey) push(`${node.id} 是工具节点，必须选择 tool_key`, node.id)
    if (type === 'llm') checkLlmNode(node, meta, push)
    if (type === 'branch') checkBranchNode(node, outgoing, push)
    for (const message of checkConfigKeys(node, meta)) push(message, node.id)
    checkRewind(node, nodes, edges, push)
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

  // 批量容器结构（入口/出口唯一、不可出容器、可达性）单独成组，提示更贴近 batch 语义
  issues.push(...collectBatchHints(nodes, edges))

  return { ok: issues.length === 0, issues, errors: issues.map((issue) => issue.message) }
}

/**
 * 失败回退配置校验（与后端 validateNodeRewind 同口径）
 * 前端只做提前提示，保存/发布仍以后端校验为准。
 */
function checkRewind(
  node: FlowNode,
  nodes: FlowNode[],
  edges: FlowEdge[],
  push: (message: string, nodeKey?: string, edgeKey?: string) => void,
): void {
  const rewindTo = String(node.data?.rewindTo ?? '').trim()
  if (!rewindTo) {
    if (node.data?.maxRewindAttempts !== null && node.data?.maxRewindAttempts !== undefined) {
      push(`${node.id} 配置了最大回退次数但未选择失败回退目标`, node.id)
    }
    return
  }
  const sourceTypes = ['llm', 'rule', 'tool', 'validate', 'branch']
  const targetTypes = ['start', 'llm', 'rule', 'tool', 'validate', 'branch']
  if (!sourceTypes.includes(String(node.data?.nodeType ?? ''))) {
    push(`${node.id} (${node.data?.nodeType ?? '?'}) 不支持失败回退`, node.id)
    return
  }
  if (node.data?.parentBatchKey) {
    push(`${node.id} 属于批量容器，一期不支持容器内失败回退`, node.id)
    return
  }
  const target = nodes.find((item) => item.id === rewindTo)
  if (!target) {
    push(`${node.id} 的失败回退目标不存在：${rewindTo}`, node.id)
    return
  }
  if (target.id === node.id) {
    push(`${node.id} 的失败回退目标不能指向自身`, node.id)
    return
  }
  if (!targetTypes.includes(String(target.data?.nodeType ?? ''))) {
    push(`${node.id} 的失败回退目标不能是 ${target.data?.nodeType ?? '?'} 节点`, node.id)
    return
  }
  if (target.data?.parentBatchKey) {
    push(`${node.id} 的失败回退目标属于批量容器，一期不支持`, node.id)
    return
  }
  if (!canReach(target.id, node.id, edges)) {
    push(`${node.id} 的失败回退目标必须是上游节点：${rewindTo} 无法到达 ${node.id}`, node.id)
    return
  }
  const maxAttempts = Number(node.data?.maxRewindAttempts ?? 1)
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 3) {
    push(`${node.id} 的最大回退次数必须是 1~3（当前 ${String(node.data?.maxRewindAttempts)}）`, node.id)
  }
  // 回退段 = target 的下游 ∩ node 的上游（含两端）
  const segment = new Set<string>([target.id, node.id])
  for (const item of nodes) {
    if (item.id === target.id || item.id === node.id) continue
    if (canReach(target.id, item.id, edges) && canReach(item.id, node.id, edges)) segment.add(item.id)
  }
  for (const key of segment) {
    const item = nodes.find((candidate) => candidate.id === key)
    if (!item) continue
    const type = String(item.data?.nodeType ?? '')
    if (type === 'batch' || type === 'approval' || type === 'workflow') {
      push(`${node.id} 的回退段包含不支持的节点 ${key}（${type}）`, node.id)
    }
    if (item.data?.writeEffect === true) {
      push(`${node.id} 的回退段包含写副作用节点 ${key}，重复执行会破坏幂等`, node.id)
    }
    if (Array.isArray(item.data?.outputs) && item.data.outputs.length > 0) {
      push(`${node.id} 的回退段包含变量写入节点 ${key}，重复执行语义不明确`, node.id)
    }
  }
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

/**
 * llm 节点静态引用校验（与后端 assertLlmNodeReferences 同口径）
 *
 * 只检查写死的 modeId/modelId：按入参/批次项取模式的节点在定义期无法知道实际 id，
 * 不在这里拦截；未指定智能体的历史定义也保持可保存。
 */
function checkLlmNode(
  node: FlowNode,
  meta: AiWorkflowEditorMeta | null,
  push: (message: string, nodeKey?: string, edgeKey?: string) => void,
): void {
  const config = (node.data?.config ?? {}) as Record<string, any>
  const directModel = config.directModel === true || String(config.directModel ?? '') === 'true'
  const modeFromInput = String(config.modeFromInput ?? '').trim()
  const modeFromItem = String(config.modeFromItem ?? '').trim()

  const modeId = Number(config.modeId)
  const hasModeId = Number.isFinite(modeId) && modeId > 0
  if (hasModeId && Array.isArray(meta?.aiModes)) {
    const mode = meta.aiModes.find((item) => Number(item.id) === Math.floor(modeId))
    if (!mode) push(`llm 节点 ${node.id} 引用的智能体 #${modeId} 不存在`, node.id)
    else if (!mode.enabled) push(`llm 节点 ${node.id} 引用的智能体「${mode.modeName}」已停用`, node.id)
  }
  if (hasModeId && (modeFromInput || modeFromItem)) {
    push(`llm 节点 ${node.id} 同时配置了静态智能体与按入参/批次项取模式，只能二选一`, node.id)
  }

  const modelId = Number(config.modelId)
  const hasModelId = Number.isFinite(modelId) && modelId > 0
  if (hasModelId && Array.isArray(meta?.aiModels)) {
    const model = meta.aiModels.find((item) => Number(item.id) === Math.floor(modelId))
    if (!model) push(`llm 节点 ${node.id} 引用的大模型 #${modelId} 不存在`, node.id)
    else if (!model.enabled) push(`llm 节点 ${node.id} 引用的大模型「${model.modelName}」已停用`, node.id)
  }

  if (directModel) {
    const modelFromInput = String(config.modelFromInput ?? '').trim()
    const modelFromItem = String(config.modelFromItem ?? '').trim()
    if (!hasModelId && !modelFromInput && !modelFromItem) {
      push(`llm 节点 ${node.id} 为直连模型，但缺少 modelId（或 modelFromInput/modelFromItem）`, node.id)
    }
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
