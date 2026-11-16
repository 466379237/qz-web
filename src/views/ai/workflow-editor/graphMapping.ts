import { MarkerType } from '@vue-flow/core'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import type { AiWorkflowDefinition, AiWorkflowDefinitionEdge, AiWorkflowDefinitionNode, AiWorkflowNodeType } from '@/types'

/**
 * 定义 ⇄ 画布转换
 *
 * 说明：
 *   - 节点坐标作为 UI 布局信息随 definition.nodes[].position 一起落库（引擎与校验忽略该字段），
 *     实现「拖好的图刷新/重开不丢」；
 *   - 老数据没有 position（如已有的 stock_eval_v1）时按链路顺序自动纵向排版兜底，不报错；
 *   - 节点 id 即 nodeKey（引擎靠它定位断点/续跑），因此 nodeKey 生成后不允许改名。
 */

export const NODE_TYPE_LABELS: Record<AiWorkflowNodeType, string> = {
  start: '开始',
  llm: 'LLM',
  rule: '规则',
  tool: '工具',
  validate: '校验',
  branch: '分支',
  batch: '批量',
  approval: '确认',
  workflow: '子工作流',
  end: '结束',
}

/** rule 处理器中文名（仅展示用；未登记的新 handler 回退原始 key，避免抽屉空白） */
export const RULE_HANDLER_LABELS: Record<string, string> = {
  noop: '空操作',
  echo: '原样透传',
  digest: '文本摘要',
  stockEvalAuthorityBackfill: '权威回写',
  stockEvalBuildContext: '上下文构建',
  stockEvalDataGuard: '数据齐全守卫',
  placeholderSanitize: '防占位',
  outputContractValidate: '输出契约校验',
  investmentEventBuildContext: '投资事件上下文',
  investmentEventNormalize: '投资事件归一化',
  scheduledAiWatchBuildContext: '定时盯盘上下文',
  scheduledAiWatchNormalize: '定时盯盘归一化',
  weeklyReviewBuildContext: '周度复盘上下文',
  weeklyReviewNormalize: '周度复盘归一化',
  hotspotStockPrompt: '热点逐股提示词',
  hotspotQueryAggregate: '热点逐股聚合',
  hotspotPoolSummary: '热点股池汇总',
  hotspotMainInput: '热点主查询输入',
  hotspotQueryNormalize: '热点主查询归一化',
  hotspotQueryFinalize: '热点查询终态',
  watchlistPurchasePrompt: '关注股购入提示词',
  watchlistPurchaseAggregate: '关注股购入聚合',
  channelHoldingPrompt: '渠道持仓提示词',
  channelHoldingAggregate: '渠道持仓聚合',
  reviewOverviewBuildContext: '复盘总览上下文',
  reviewOverviewNormalize: '复盘总览归一化',
  reviewStockPrompt: '复盘逐股提示词',
  reviewStockAggregate: '复盘逐股聚合',
  reviewMemoContext: '复盘备忘上下文',
  approvalPayload: '确认回填',
}

/** rule 配置键中文名（仅展示用） */
export const RULE_CONFIG_LABELS: Record<string, string> = {
  onPlaceholder: '占位处理方式',
  maxRedo: '最大重做次数',
  required: '必填数据项',
  maxAttempts: '最大尝试次数',
  onIncomplete: '数据不全策略',
  requiredKeys: '必填字段',
  enums: '枚举校验',
  arrayLength: '数组长度约束',
  strategyDimensions: '战法维度校验',
  holdingContract: '持仓口径校验',
  skipTypeCheck: '跳过类型校验',
}

export function ruleHandlerLabel(key: string | null | undefined): string {
  const value = String(key ?? '').trim()
  return value ? RULE_HANDLER_LABELS[value] ?? value : ''
}

export function ruleConfigLabel(key: string): string {
  return RULE_CONFIG_LABELS[key] ?? key
}

/** 工具栏可拖拽新增的节点类型（顺序与后端闭集一致） */
export const NODE_PALETTE: Array<{ type: AiWorkflowNodeType; label: string; hint: string }> = [
  { type: 'start', label: '开始', hint: '唯一入口' },
  { type: 'llm', label: 'LLM', hint: '调用 AI 模式' },
  { type: 'rule', label: '规则', hint: '选 handler' },
  { type: 'tool', label: '工具', hint: 'tool_key + 参数' },
  { type: 'validate', label: '校验', hint: '输出契约' },
  { type: 'branch', label: '分支', hint: '多路条件（≥2 出边）' },
  { type: 'batch', label: '批量', hint: '按数组逐项跑子图' },
  { type: 'approval', label: '确认', hint: '人工确认 / 本人确认' },
  { type: 'workflow', label: '子工作流', hint: '调用已发布工作流' },
  { type: 'end', label: '结束', hint: '唯一出口' },
]

/**
 * 边条件参数形态（C-B1）
 * - none：不接收任何参数（上游输出类条件）
 * - source：只读变量路径（var.exists）
 * - sourceValue：读变量路径 + 比较值（equals/notEquals/gte/lte）
 * - sourceValues：读变量路径 + 白名单数组（in/enum）
 * 参数始终走白名单（source/value/values），不接受表达式。
 */
export type BranchConditionArgMode = 'none' | 'source' | 'sourceValue' | 'sourceValues'

/**
 * branch 出边条件 handler 白名单（与后端 handlers/branch.handlers.ts 一一对应）
 * 前端只能从这里选，不允许手填自由字符串，避免「存得进、跑不动」
 */
export const BRANCH_CONDITION_OPTIONS: Array<{
  value: string
  label: string
  hint: string
  argMode: BranchConditionArgMode
}> = [
  { value: 'output.hasContent', label: '有内容', hint: '上游输出非空数组 / 非空对象 / 非空字符串', argMode: 'none' },
  { value: 'output.noContent', label: '无内容', hint: '上游输出为空数组 / 空对象 / null', argMode: 'none' },
  { value: 'output.arrayNotEmpty', label: '非空数组', hint: '上游输出本身是非空数组', argMode: 'none' },
  { value: 'output.arrayEmpty', label: '空数组', hint: '上游输出是空数组或不是数组', argMode: 'none' },
  { value: 'var.equals', label: '变量等于', hint: 'source 路径的值严格等于 value（对象按 JSON 比较）', argMode: 'sourceValue' },
  { value: 'var.notEquals', label: '变量不等于', hint: 'source 路径的值严格不等于 value', argMode: 'sourceValue' },
  { value: 'var.exists', label: '变量存在', hint: 'source 路径存在且非 null', argMode: 'source' },
  { value: 'var.in', label: '变量在清单内', hint: 'source 路径的值命中 values 数组', argMode: 'sourceValues' },
  { value: 'var.enum', label: '变量属于枚举', hint: '语义与 var.in 一致，单独登记便于审计', argMode: 'sourceValues' },
  { value: 'var.gte', label: '变量大于等于', hint: 'source 与 value 都必须是数值', argMode: 'sourceValue' },
  { value: 'var.lte', label: '变量小于等于', hint: 'source 与 value 都必须是数值', argMode: 'sourceValue' },
]

/** 条件 handler key 清单（校验用） */
export const BRANCH_CONDITION_KEYS: string[] = BRANCH_CONDITION_OPTIONS.map((option) => option.value)

/** 条件 handler → 参数形态（校验与弹窗共用，避免两处口径漂移） */
export const BRANCH_CONDITION_ARG_MODES: Record<string, BranchConditionArgMode> = Object.fromEntries(
  BRANCH_CONDITION_OPTIONS.map((option) => [option.value, option.argMode]),
)

/** 条件 handler 允许的条件参数键（与后端 handler.argKeys 一一对应） */
export function branchConditionArgKeys(conditionKey: string | null | undefined): string[] {
  const mode = BRANCH_CONDITION_ARG_MODES[String(conditionKey ?? '')] ?? 'none'
  if (mode === 'source') return ['source']
  if (mode === 'sourceValue') return ['source', 'value']
  if (mode === 'sourceValues') return ['source', 'values']
  return []
}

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

/** 收集某节点的全部上游节点（反向 BFS），供「失败回退到」下拉过滤 */
export function upstreamNodeKeys(nodes: FlowNode[], edges: FlowEdge[], nodeKey: string): Set<string> {
  const incoming = new Map<string, string[]>()
  for (const edge of edges) {
    incoming.set(edge.target, [...(incoming.get(edge.target) ?? []), edge.source])
  }
  const seen = new Set<string>()
  const queue = [...(incoming.get(nodeKey) ?? [])]
  while (queue.length) {
    const key = queue.shift() as string
    if (seen.has(key)) continue
    seen.add(key)
    queue.push(...(incoming.get(key) ?? []))
  }
  return seen
}

/** 读取已落库的坐标；缺失或非法坐标返回 null，由调用方走自动排版兜底 */
export function readNodePosition(node: AiWorkflowDefinitionNode): { x: number; y: number } | null {
  const raw = node.position
  if (!raw) return null
  const x = Number(raw.x)
  const y = Number(raw.y)
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

/**
 * v2 契约字段透传清单
 *
 * 为什么要透传：definition v2 的字段只存在于 definition JSON（节点表无对应列），
 * 画布如果不带着它们走一圈，用户点「保存草稿」就会被 toDefinition 抹掉，
 * 等于「读出来再保存」破坏定义。C-A 只做透传，不做任何 UI 编辑。
 */
export const NODE_V2_FIELDS = ['outputs', 'inputs', 'onError', 'maxAttempts', 'fallbackOutput', 'writeEffect', 'parentBatchKey', 'rewindTo', 'maxRewindAttempts'] as const
const EDGE_V2_FIELDS = ['edgeKey', 'label', 'priority', 'conditionKey', 'conditionArgs', 'isDefault'] as const

/** 只挑出源对象上真实存在的 v2 字段（不补默认值，避免凭空改写老定义） */
function pickV2Fields(source: Record<string, any> | null | undefined, fields: readonly string[]): Record<string, any> {
  const picked: Record<string, any> = {}
  for (const key of fields) {
    if (source && source[key] !== undefined) picked[key] = source[key]
  }
  return picked
}

/** definition → 画布（有坐标用坐标，无坐标按链路顺序自动纵向排布） */
export function toFlowGraph(def: AiWorkflowDefinition): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const ordered = orderNodeKeys(def)
  const byKey = new Map((def.nodes ?? []).map((n) => [n.nodeKey, n]))
  const nodes: FlowNode[] = ordered.map((key, index) => {
    const node = byKey.get(key) as AiWorkflowDefinitionNode
    return {
      id: key,
      type: 'workflow',
      label: `${NODE_TYPE_LABELS[node.nodeType] ?? node.nodeType} · ${key}`,
      // 兜底：老数据无 position 时按链路顺序单列排布，保证编辑器永远能打开
      position: readNodePosition(node) ?? { x: COLUMN_X, y: TOP_Y + index * ROW_GAP },
      class: `wf-node wf-node--${node.nodeType}`,
      data: {
        nodeType: node.nodeType,
        nodeName: node.nodeName ?? key,
        handlerKey: node.handlerKey ?? '',
        config: node.config ?? {},
        timeoutMs: node.timeoutMs ?? null,
        maxRetry: node.maxRetry ?? null,
        ...pickV2Fields(node as Record<string, any>, NODE_V2_FIELDS),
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
      // 箭头标明流向：P0 是单出边顺序执行，方向必须一眼可见
      markerEnd: MarkerType.ArrowClosed,
      // branch 边的 label 直接交给 Vue Flow 渲染（边条件文案画布上要可见）
      label: e.label ? String(e.label) : undefined,
      data: pickV2Fields(e as Record<string, any>, EDGE_V2_FIELDS),
    }))
  return { nodes, edges }
}

/** 画布 → definition（seq 按链路顺序重排，excluded 用于剔除悬空边） */
export function toDefinition(nodes: FlowNode[], edges: FlowEdge[]): AiWorkflowDefinition {
  const keys = new Set(nodes.map((n) => n.id))
  const keptEdges: AiWorkflowDefinitionEdge[] = edges
    .filter((e) => keys.has(e.source) && keys.has(e.target))
    .map((e) => ({ from: e.source, to: e.target, ...pickV2Fields(e.data ?? {}, EDGE_V2_FIELDS) }))

  // edgeKey 缺省时与后端 normalizeEdge 对齐，统一补 `${from}->${to}`
  for (const edge of keptEdges) {
    if (!edge.edgeKey) edge.edgeKey = `${edge.from}->${edge.to}`
  }

  // branch 出边 priority 重新编号：用户增删边后旧 priority 可能重复，后端会直接拒绝保存；
  // 非默认边按原 priority 升序（缺省排后、再按声明顺序）保持求值相对次序，默认边固定排最后
  renumberBranchPriorities(nodes, keptEdges)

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
      // 坐标随定义落库：刷新/重开/发布后回读都能还原用户摆好的布局
      position: Number.isFinite(n.position?.x) && Number.isFinite(n.position?.y)
        ? { x: Math.round(n.position.x), y: Math.round(n.position.y) }
        : null,
      ...pickV2Fields(n.data ?? {}, NODE_V2_FIELDS),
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

/** 取边现有 priority 的可比较值（未设置视为无穷大，保证新边排在已设置的后面） */
function edgePriorityValue(edge: { priority?: number }): number {
  if (edge.priority === undefined || edge.priority === null) return Number.POSITIVE_INFINITY
  const value = Number(edge.priority)
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY
}

/**
 * 按 branch 分组重编号出边 priority（0,1,2…）
 *
 * 为什么必须重编号：后端要求同一 branch 节点出边 priority 唯一，且按 priority 升序求值；
 * 画布上用户增删/新增边不会维护 priority，直接透传会把重复值送给后端导致保存失败。
 */
function renumberBranchPriorities(
  nodes: FlowNode[],
  keptEdges: Array<{ from: string; to: string; priority?: number; isDefault?: boolean }>,
): void {
  const branchKeys = new Set(nodes.filter((n) => n.data?.nodeType === 'branch').map((n) => n.id))
  for (const branchKey of branchKeys) {
    const group = keptEdges
      .map((edge, index) => ({ edge, index }))
      .filter((item) => item.edge.from === branchKey)
    group.sort((a, b) => {
      // 默认边不参与条件求值，固定放最后；其余按现有 priority 升序保持相对次序
      const defaultGap = Number(Boolean(a.edge.isDefault)) - Number(Boolean(b.edge.isDefault))
      if (defaultGap !== 0) return defaultGap
      const priorityGap = edgePriorityValue(a.edge) - edgePriorityValue(b.edge)
      return priorityGap !== 0 ? priorityGap : a.index - b.index
    })
    group.forEach((item, index) => {
      item.edge.priority = index
    })
  }
}

/** 节点卡片图标（轻量字符图标，避免为 7 个类型引图标库） */
export const NODE_TYPE_ICONS: Record<AiWorkflowNodeType, string> = {
  start: '▶',
  llm: '✦',
  rule: '◈',
  tool: '⚙',
  validate: '✓',
  branch: '⑂',
  batch: '⧉',
  approval: '✋',
  workflow: '⇄',
  end: '■',
}

/** 节点类型色（卡片左色条 / 容器框 / MiniMap 共用一份，避免多处色值漂移） */
export const NODE_TYPE_COLORS: Record<AiWorkflowNodeType, string> = {
  start: '#67c23a',
  llm: '#8e5bf3',
  rule: '#e6a23c',
  tool: '#409eff',
  validate: '#14b8a6',
  branch: '#f56c6c',
  batch: '#0ea5e9',
  approval: '#d97706',
  workflow: '#7c3aed',
  end: '#909399',
}

/**
 * 节点卡片摘要：让用户不打开抽屉也能看出这个节点在干什么
 * 只读 config 里业务白名单字段，不回显 URL/method 之类实现细节
 */
export function nodeSummary(data: {
  nodeType?: AiWorkflowNodeType
  handlerKey?: string | null
  config?: Record<string, any> | null
  batchMemberCount?: number
} | null | undefined): string {
  const type = data?.nodeType
  if (!type) return '未配置'
  const config = data?.config ?? {}
  if (type === 'start') return '流程入口'
  if (type === 'end') return '流程出口'
  if (type === 'branch') return '多路条件分支（点击出边配条件）'
  if (type === 'batch') {
    const source = config.sourceVar ? String(config.sourceVar) : '未配 sourceVar'
    const aggregate = config.aggregate && typeof config.aggregate === 'object' ? config.aggregate.type : null
    const members = data?.batchMemberCount ? ` · ${data.batchMemberCount} 项成员` : ''
    return `逐项子图 · ${source}${aggregate ? ` · 聚合=${aggregate}` : ''}${members}`
  }
  if (type === 'tool') return data?.handlerKey ? '调用只读工具' : '未选工具标识'
  if (type === 'approval') {
    if (config.allowSelfApprove === true) return `本人确认 · ${config.prompt || '请确认后继续'}`
    const users = Array.isArray(config.approverUserIds) ? config.approverUserIds.length : 0
    const roles = Array.isArray(config.approverRoles) ? config.approverRoles.length : 0
    return `人工确认 · 审批人 ${users} / 角色 ${roles}`
  }
  if (type === 'workflow') {
    const key = String(config.workflowKey || config.workflowKeyFrom || '').trim()
    return key ? '调用子工作流' : '未选择目标工作流'
  }
  if (type === 'rule') return data?.handlerKey ? `规则处理器：${ruleHandlerLabel(data.handlerKey)}` : '未选规则处理器'
  if (type === 'validate') {
    const required = Array.isArray(config.requiredKeys) ? config.requiredKeys : []
    return required.length ? `必填: ${required.join(', ')}` : '校验输出契约'
  }
  // llm：按「直连模型 / 静态智能体 / 按批次项 / 按入参 / 回退常用设置」展示，避免误导成裸调大模型
  const directModel = config.directModel === true || String(config.directModel ?? '') === 'true'
  const tempSuffix = config.temperature != null ? ` · T=${config.temperature}` : ''
  if (directModel) {
    // 直连模型没有智能体回退：modelId 缺失且没有动态来源时运行必然失败，卡片直接说清楚
    const source = config.modelFromItem
      ? `批次项 ${String(config.modelFromItem)}`
      : config.modelFromInput
        ? `入参 ${String(config.modelFromInput)}`
        : ''
    const model = config.modelId
      ? `模型 #${config.modelId}`
      : source
        ? `模型按${source}取`
        : '未配模型（运行会失败）'
    return `纯大模型（直连）· ${model}${tempSuffix}`
  }
  if (config.modeId) return `智能体 #${config.modeId}${tempSuffix}`
  if (config.modeFromItem) return `智能体：按批次项 ${String(config.modeFromItem)}${tempSuffix}`
  if (config.modeFromInput) return `智能体：按入参 ${String(config.modeFromInput)}${tempSuffix}`
  return `智能体：回退常用设置${tempSuffix}`
}

/** 生成不与现有节点冲突的 nodeKey（如 tool_1、rule_2） */
export function nextNodeKey(nodes: FlowNode[], type: AiWorkflowNodeType): string {
  const used = new Set(nodes.map((n) => n.id))
  let index = 1
  while (used.has(`${type}_${index}`)) index++
  return `${type}_${index}`
}
