import dagre from '@dagrejs/dagre'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'

/**
 * 自动整理（只重排布局，不改链路）
 *
 * 用 dagre 对现有 nodes/edges 做分层布局：P0 是单出边顺序执行，图本身就是一条链，
 * 因此整理结果等价于「按链路顺序整齐排布」，edges 的 from/to 一条都不会增删。
 * 尺寸常量与 WorkflowNodeCard 的视觉尺寸保持一致，避免布局后卡片互相压住。
 */

/** 与节点卡片宽度一致（含边框/内边距） */
export const AUTO_LAYOUT_NODE_WIDTH = 210
/** 与节点卡片高度一致 */
export const AUTO_LAYOUT_NODE_HEIGHT = 74

export interface AutoLayoutPosition {
  id: string
  position: { x: number; y: number }
}

export function computeAutoLayout(
  nodes: FlowNode[],
  edges: FlowEdge[],
  direction: 'LR' | 'TB' = 'LR',
): AutoLayoutPosition[] {
  if (!nodes.length) return []
  const graph = new dagre.graphlib.Graph()
  graph.setDefaultEdgeLabel(() => ({}))
  graph.setGraph({ rankdir: direction, nodesep: 40, ranksep: 90 })

  for (const node of nodes) {
    graph.setNode(node.id, { width: AUTO_LAYOUT_NODE_WIDTH, height: AUTO_LAYOUT_NODE_HEIGHT })
  }
  const nodeIds = new Set(nodes.map((node) => node.id))
  for (const edge of edges) {
    if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) graph.setEdge(edge.source, edge.target)
  }

  dagre.layout(graph)

  return nodes.map((node) => {
    const point = graph.node(node.id)
    return {
      id: node.id,
      // dagre 返回的是中心点，Vue Flow 用的是左上角，需要回退半个节点尺寸
      position: {
        x: Math.round((point?.x ?? 0) - AUTO_LAYOUT_NODE_WIDTH / 2),
        y: Math.round((point?.y ?? 0) - AUTO_LAYOUT_NODE_HEIGHT / 2),
      },
    }
  })
}
