import type { Ref, ShallowRef } from 'vue'
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { MarkerType } from '@vue-flow/core'
import { NODE_TYPE_LABELS, nextNodeKey } from './graphMapping'
import { computeAutoLayout } from './useAutoLayout'
import { findBatchKeyAt, isBatchFrameNode } from './batchContainers'
import type { ValidationIssue } from './useGraphValidation'
import type { AiWorkflowNodeType } from '@/types'

/**
 * 画布图操作（E1 画布逻辑从 WorkflowEditor 抽出，保证组件 ≤300 行）
 * 所有操作只改本地 nodes/edges 并置 dirty；落库永远走草稿保存接口。
 */

/** 不能进批量容器的节点类型（与后端 validateBatchContainers 同口径） */
const NON_BATCH_MEMBER_TYPES: AiWorkflowNodeType[] = ['start', 'end', 'batch', 'approval']

export interface NodeConfigPayload {
  nodeName: string
  handlerKey: string | null
  config: Record<string, any> | null
  timeoutMs: number | null
  maxRetry: number | null
  /** C-C1：容器成员归属（null 表示不属于任何批量容器） */
  parentBatchKey: string | null
  /** 失败回退目标节点 key；null 表示不回退 */
  rewindTo: string | null
  /** 最大回退次数（1~3） */
  maxRewindAttempts: number | null
}

/** 边配置弹窗保存载荷（priority 由保存时按分支分组重编号，不在弹窗里编辑） */
export interface EdgeConfigPayload {
  edgeId: string
  label: string
  conditionKey: string | null
  /** C-B1 变量型条件参数（source/value/values 走白名单，null 表示该条件不接收参数） */
  conditionArgs: Record<string, any> | null
  isDefault: boolean
}

export function useWorkflowGraphActions(options: {
  nodes: ShallowRef<FlowNode[]>
  edges: ShallowRef<FlowEdge[]>
  selectedKey: Ref<string>
  validationIssues: Ref<ValidationIssue[]>
  /** 撤销栈记录：在真正改图之前调用，由 WorkflowEditor 注入 */
  recordHistory: () => void
}) {
  const { nodes, edges, selectedKey, validationIssues, recordHistory } = options

  /** 图一变动就清掉旧校验结果，避免「已修好但仍显示红字」 */
  function markDirty() {
    validationIssues.value = []
  }

  /** 新增节点：start/end 唯一性先挡一次，其余交给保存前全量校验 */
  function addNode(type: AiWorkflowNodeType, position: { x: number; y: number }): boolean {
    if (type === 'start' && nodes.value.some((node) => node.data?.nodeType === 'start')) {
      ElMessage.warning('只能有一个 start 节点')
      return false
    }
    if (type === 'end' && nodes.value.some((node) => node.data?.nodeType === 'end')) {
      ElMessage.warning('只能有一个 end 节点')
      return false
    }
    const nodeKey = nextNodeKey(nodes.value, type)
    // 落点在某个批量容器框内且类型允许进容器时自动归属，省掉「先建再进抽屉选所属容器」一步
    const parentBatchKey = NON_BATCH_MEMBER_TYPES.includes(type)
      ? null
      : findBatchKeyAt(nodes.value, position)
    recordHistory()
    nodes.value = [...nodes.value, {
      id: nodeKey,
      type: 'workflow',
      label: `${NODE_TYPE_LABELS[type]} · ${nodeKey}`,
      position,
      class: `wf-node wf-node--${type}`,
      data: {
        nodeType: type,
        nodeName: NODE_TYPE_LABELS[type],
        handlerKey: '',
        config: {},
        timeoutMs: null,
        maxRetry: null,
        ...(parentBatchKey ? { parentBatchKey } : {}),
      },
    }]
    markDirty()
    return true
  }

  function updateNodeConfig(payload: NodeConfigPayload) {
    const target = nodes.value.find((node) => node.id === selectedKey.value)
    if (!target) return
    recordHistory()
    // parentBatchKey 为 null 时从节点数据里移除，避免「读出来→保存」凭空塞入空归属
    const nextData: Record<string, any> = { ...(target.data ?? {}), ...payload }
    if (!payload.parentBatchKey) delete nextData.parentBatchKey
    const type = nextData.nodeType as AiWorkflowNodeType
    // 必须替换节点对象而不是原地改 data：原地改不改变 props.node 的引用，
    // 抽屉里按节点数据计算的只读视图（如「原始配置」）会一直显示旧值
    nodes.value = nodes.value.map((node) => node.id === target.id
      ? { ...node, data: nextData, label: `${NODE_TYPE_LABELS[type] ?? '节点'} · ${node.id}` }
      : node)
    markDirty()
  }

  function removeNode() {
    const nodeKey = selectedKey.value
    if (!nodeKey || !nodes.value.some((node) => node.id === nodeKey)) return
    recordHistory()
    // 删除 batch 节点时一并摘掉成员归属，避免留下指向不存在容器的脏 parentBatchKey
    nodes.value = nodes.value
      .filter((node) => node.id !== nodeKey)
      .map((node) => {
        if (String(node.data?.parentBatchKey ?? '') !== nodeKey) return node
        const data = { ...(node.data ?? {}) }
        delete data.parentBatchKey
        return { ...node, data }
      })
    edges.value = edges.value.filter((edge) => edge.source !== nodeKey && edge.target !== nodeKey)
    selectedKey.value = ''
    markDirty()
  }

  function connectEdge(payload: { source: string; target: string }) {
    recordHistory()
    edges.value = [...edges.value, {
      id: `${payload.source}->${payload.target}`,
      source: payload.source,
      target: payload.target,
      type: 'smoothstep',
      markerEnd: MarkerType.ArrowClosed,
      data: {
        edgeKey: `${payload.source}->${payload.target}`,
        label: '',
        conditionKey: null,
        isDefault: false,
      },
    }]
    markDirty()
  }

  /**
   * 删除连线：非 branch 节点只能单出边，改链路（例如在容器里插分支）必须先拆旧边，
   * 所以边配置弹窗需要一个显式的删除入口，不能只依赖键盘 Delete。
   */
  function removeEdge(edgeId: string) {
    if (!edgeId || !edges.value.some((edge) => edge.id === edgeId)) return
    recordHistory()
    edges.value = edges.value.filter((edge) => edge.id !== edgeId)
    markDirty()
  }

  /**
   * 边配置写回：同步 data（落库用）与 Vue Flow 的 label（画布立即可见）
   * - 只有 branch 出边允许改 conditionKey / isDefault，其它节点保持顺序执行语义
   * - 打开某条边的「默认」时自动关掉同源其它边的 isDefault，保证恰 1 条默认边
   */
  function updateEdgeConfig(payload: EdgeConfigPayload) {
    const target = edges.value.find((edge) => edge.id === payload.edgeId)
    if (!target) return
    recordHistory()
    const sourceType = nodes.value.find((node) => node.id === target.source)?.data?.nodeType
    const isBranchSource = sourceType === 'branch'
    const nextIsDefault = isBranchSource ? payload.isDefault : false
    const nextConditionKey = isBranchSource && !nextIsDefault ? payload.conditionKey : null
    // 默认边 / 非 branch 边一律不落条件参数，避免给顺序执行语义写无意义字段
    const nextConditionArgs = isBranchSource && !nextIsDefault ? payload.conditionArgs ?? null : null
    const labelText = payload.label.trim()

    edges.value = edges.value.map((edge) => {
      if (edge.id === payload.edgeId) {
        return {
          ...edge,
          label: labelText || undefined,
          data: {
            ...(edge.data ?? {}),
            edgeKey: edge.data?.edgeKey ?? edge.id,
            label: labelText,
            conditionKey: nextConditionKey,
            conditionArgs: nextConditionArgs,
            isDefault: nextIsDefault,
          },
        }
      }
      // 默认边互斥：同一 branch 节点只能有一条默认边
      if (nextIsDefault && edge.source === target.source && edge.data?.isDefault === true) {
        return { ...edge, data: { ...(edge.data ?? {}), isDefault: false } }
      }
      return edge
    })
    markDirty()
  }

  function applyNodesChange(next: FlowNode[], meaningful: boolean) {
    if (meaningful) recordHistory()
    // Vue Flow 的变更事件带的是包含派生容器框的画布数组，写回前必须剥掉派生节点
    nodes.value = next.filter((node) => !isBatchFrameNode(node))
    if (meaningful) markDirty()
  }

  function applyEdgesChange(next: FlowEdge[], meaningful: boolean) {
    if (meaningful) recordHistory()
    edges.value = next
    if (meaningful) markDirty()
  }

  /** 拖拽结束才同步坐标：拖动中不回写，避免与 Vue Flow 内部状态反复覆盖 */
  function updateNodePositions(positions: Array<{ id: string; x: number; y: number }>) {
    if (!positions.length) return
    // 只点不拖时 drag-stop 也会发坐标，坐标没变就不占用一步撤销
    const moved = positions.some((item) => {
      const node = nodes.value.find((candidate) => candidate.id === item.id)
      return !!node && (node.position.x !== item.x || node.position.y !== item.y)
    })
    if (!moved) return
    recordHistory()
    const positionMap = new Map(positions.map((item) => [item.id, { x: item.x, y: item.y }]))
    nodes.value = nodes.value.map((node) => {
      const position = positionMap.get(node.id)
      return position ? { ...node, position } : node
    })
    markDirty()
  }

  /**
   * 自动整理：只重算 position，edges 原样不动（明确「整理布局 ≠ 改链路」）
   * @returns 是否有节点被重排
   */
  const layouting = ref(false)
  function autoLayout(): boolean {
    if (!nodes.value.length) return false
    const positions = computeAutoLayout(nodes.value, edges.value)
    const positionMap = new Map(positions.map((item) => [item.id, item.position]))
    const changed = nodes.value.some((node) => {
      const next = positionMap.get(node.id)
      return !!next && (next.x !== node.position.x || next.y !== node.position.y)
    })
    if (!changed) return false
    recordHistory()
    layouting.value = true
    nodes.value = nodes.value.map((node) => ({
      ...node,
      position: positionMap.get(node.id) ?? node.position,
    }))
    markDirty()
    layouting.value = false
    return true
  }

  return {
    layouting,
    addNode,
    updateNodeConfig,
    removeNode,
    connectEdge,
    removeEdge,
    updateEdgeConfig,
    applyNodesChange,
    applyEdgesChange,
    updateNodePositions,
    autoLayout,
  }
}
