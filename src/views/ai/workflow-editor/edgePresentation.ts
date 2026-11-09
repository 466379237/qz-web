import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { BRANCH_CONDITION_OPTIONS } from './graphMapping'
import { parentBatchKeyOf } from './batchConstraints'

/**
 * 边的画布表达（纯派生，不写回 definition）
 *
 * 四类边必须一眼区分，否则用户会把「批量扇出」误读成「branch 多出边」：
 *   - branch 出边：红色实线；默认边：橙色虚线 + 「默认」前缀；
 *   - batch → 容器入口：蓝色虚线 + 「扇出 · 每项」；
 *   - 容器出口 → 容器外：青色点线 + 「聚合回填」；
 *   - 普通顺序边：灰蓝细实线。
 */

/** 画布边的语义分类，样式与标签文案都由它派生（WorkflowEdge 复用同一判定） */
export type EdgeTone = 'branch' | 'branchDefault' | 'fanout' | 'aggregate' | 'plain'

const COLOR_BRANCH = '#f56c6c'
const COLOR_BRANCH_DEFAULT = '#e6a23c'
const COLOR_FANOUT = '#0ea5e9'
const COLOR_AGGREGATE = '#14b8a6'
const COLOR_PLAIN = '#b3bac6'

/** 条件 key → 画布短文案（白名单里没有的 key 原样展示，避免静默吞掉脏值） */
export function conditionShort(conditionKey: unknown): string {
  const key = String(conditionKey ?? '').trim()
  if (!key) return ''
  return BRANCH_CONDITION_OPTIONS.find((option) => option.value === key)?.label ?? key
}

/** 边的真实业务文案只认 data.label；Vue Flow 顶层 label 是派生文案，不能反写 */
export function edgeBusinessLabel(edge: FlowEdge): string {
  return String(edge.data?.label ?? '').trim()
}

/**
 * 判定一条边的语义分类
 *
 * 单独导出是因为自定义边组件拿不到 decorateEdges 的产物，只能从 source/target/edge.data
 * 反推；两处共用一份规则才不会出现「线是红的、标签是蓝的」这种错配。
 */
export function resolveEdgeTone(
  source: FlowNode | undefined,
  target: FlowNode | undefined,
  data: Record<string, any> | undefined,
): EdgeTone {
  if (source?.data?.nodeType === 'branch') {
    return data?.isDefault === true ? 'branchDefault' : 'branch'
  }
  if (source?.data?.nodeType === 'batch') return 'fanout'
  const sourceParent = parentBatchKeyOf(source)
  // 容器成员 → 容器外：这是批量聚合结果回填主流程的边
  if (sourceParent && sourceParent !== parentBatchKeyOf(target)) return 'aggregate'
  return 'plain'
}

/** 每条边在画布上的文案：条件类边把「人话条件 + 原始 key」都摊开，排查时不用点开弹窗 */
function edgeCanvasLabel(edge: FlowEdge, tone: EdgeTone): string | undefined {
  const businessLabel = edgeBusinessLabel(edge)
  if (tone === 'branch' || tone === 'branchDefault') {
    const conditionKey = String(edge.data?.conditionKey ?? '').trim()
    const conditionText = tone === 'branchDefault'
      ? '默认'
      : conditionKey
        ? `${conditionShort(conditionKey)}(${conditionKey})`
        : '未设条件'
    return [conditionText, businessLabel || '未命名分支'].filter(Boolean).join(' · ')
  }
  if (tone === 'fanout') return businessLabel || '扇出 · 每项'
  if (tone === 'aggregate') return businessLabel || '聚合回填'
  return businessLabel || undefined
}

/** 每种语义对应的描边：颜色 + 虚实，保证不点开也能分清「条件分支 / 扇出 / 聚合」 */
function edgeStroke(tone: EdgeTone) {
  if (tone === 'branch') return { stroke: COLOR_BRANCH, strokeWidth: 2 }
  if (tone === 'branchDefault') return { stroke: COLOR_BRANCH_DEFAULT, strokeWidth: 2, strokeDasharray: '6 4' }
  if (tone === 'fanout') return { stroke: COLOR_FANOUT, strokeWidth: 2, strokeDasharray: '7 5' }
  if (tone === 'aggregate') return { stroke: COLOR_AGGREGATE, strokeWidth: 2, strokeDasharray: '2 4' }
  return { stroke: COLOR_PLAIN, strokeWidth: 1.5 }
}

/**
 * 按源/目标节点的相对方位选边锚点：纵向相邻下出上入、横向相邻右出左入。
 * 节点是四向连接点（id：top/right/bottom/left），边不落库存锚点，每次渲染按当前布局重算，
 * 用户拖动节点后边的出入侧会跟着布局自然切换。
 */
function pickEdgeHandles(source?: FlowNode, target?: FlowNode): { sourceHandle: string; targetHandle: string } {
  if (!source || !target) return { sourceHandle: 'bottom', targetHandle: 'top' }
  const dx = (target.position?.x ?? 0) - (source.position?.x ?? 0)
  const dy = (target.position?.y ?? 0) - (source.position?.y ?? 0)
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy >= 0
      ? { sourceHandle: 'bottom', targetHandle: 'top' }
      : { sourceHandle: 'top', targetHandle: 'bottom' }
  }
  return dx >= 0
    ? { sourceHandle: 'right', targetHandle: 'left' }
    : { sourceHandle: 'left', targetHandle: 'right' }
}

export function decorateEdges(nodes: FlowNode[], edges: FlowEdge[]): FlowEdge[] {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))

  return edges.map((edge) => {
    const source = nodeMap.get(edge.source)
    const target = nodeMap.get(edge.target)
    const tone = resolveEdgeTone(source, target, edge.data)
    return {
      ...edge,
      // 统一走自定义边：标签需要 HTML 层才能浮到节点卡片之上
      type: 'workflow',
      label: edgeCanvasLabel(edge, tone),
      class: `wf-edge wf-edge--${tone}`,
      style: edgeStroke(tone),
      ...pickEdgeHandles(source, target),
    }
  })
}
