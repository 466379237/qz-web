import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { collectBatchHints, batchMembersOf, parentBatchKeyOf } from './batchConstraints'
import { NODE_TYPE_LABELS } from './graphMapping'

/**
 * 批量容器画布表达（派生层）
 *
 * 设计取舍：
 *   - 不把 batch 节点改成 Vue Flow 的父节点（那会把节点坐标改成相对坐标，破坏已落库的绝对坐标语义）；
 *   - 容器框是「根据 parentBatchKey + 成员实时坐标」算出来的派生节点，只负责视觉；
 *   - 派生框不进入 definition、不参与校验、不可选中/拖拽/删除，因此对保存链路零影响。
 */

export const BATCH_FRAME_TYPE = 'batchFrame'
export const BATCH_FRAME_KIND = 'batchFrame'

/** 节点卡片估算尺寸（与 WorkflowNodeCard 视觉尺寸保持一致，用于容器包围盒） */
const NODE_WIDTH = 200
const NODE_HEIGHT = 92
const FRAME_PAD_X = 22
const FRAME_PAD_TOP = 46
const FRAME_PAD_BOTTOM = 22
const FRAME_MIN_WIDTH = 280

export interface BatchFrameData {
  kind: typeof BATCH_FRAME_KIND
  batchKey: string
  /** 容器节点的中文名（展示用，避免框标题露出英文 nodeKey） */
  batchName: string
  memberKeys: string[]
  memberCount: number
  sourceVar: string
  aggregateType: string
  issues: string[]
}

/** 派生节点标记：所有「写回图」的入口都要过滤掉它 */
export function isBatchFrameNode(node: FlowNode | null | undefined): boolean {
  return node?.data?.kind === BATCH_FRAME_KIND
}

/** 批量节点的 config 摘要（容器框头部展示数据源与聚合方式） */
function readBatchConfig(node: FlowNode): { sourceVar: string; aggregateType: string } {
  const config = node.data?.config ?? {}
  const sourceVar = config.sourceVar ? String(config.sourceVar) : '未配 sourceVar'
  const aggregateType = config.aggregate && typeof config.aggregate === 'object'
    ? String(config.aggregate.type ?? '')
    : ''
  return { sourceVar, aggregateType }
}

/**
 * 生成容器框节点
 *
 * 包围盒只算成员卡片（batch 节点是容器触发器，不是成员）：如果把 batch 卡片也框进去，
 * 画面上会变成「批量卡片被画在自己的容器里」，反而看不出谁归属谁；排除后 batch 在框外，
 * 一条「扇出 · 每项」的边进入框内，归属与进出边界一眼可辨。
 * 顶部额外留出 46px 给容器标题条。只对「有成员」的容器出框：没有成员时画一个空框反而会误导。
 */
export function buildBatchFrames(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  const frames: FlowNode[] = []
  const hints = collectBatchHints(nodes, edges)

  for (const batch of nodes.filter((node) => node.data?.nodeType === 'batch')) {
    const members = batchMembersOf(nodes, batch.id)
    if (!members.length) continue

    const boxes = members
      .filter((node) => node.position && Number.isFinite(node.position.x) && Number.isFinite(node.position.y))
      .map((node) => ({
        x: node.position.x,
        y: node.position.y,
      }))
    if (!boxes.length) continue

    const minX = Math.min(...boxes.map((box) => box.x))
    const minY = Math.min(...boxes.map((box) => box.y))
    const maxX = Math.max(...boxes.map((box) => box.x + NODE_WIDTH))
    const maxY = Math.max(...boxes.map((box) => box.y + NODE_HEIGHT))
    const memberKeys = members.map((member) => member.id)
    const memberKeySet = new Set(memberKeys)
    const issues = hints
      .filter((hint) => hint.nodeKey === batch.id || (hint.nodeKey ? memberKeySet.has(hint.nodeKey) : false))
      .map((hint) => hint.message)
    const { sourceVar, aggregateType } = readBatchConfig(batch)
    const batchName = String(batch.data?.nodeName ?? '').trim() || '批量容器'

    frames.push({
      id: `__batch_frame__${batch.id}`,
      type: BATCH_FRAME_TYPE,
      position: { x: minX - FRAME_PAD_X, y: minY - FRAME_PAD_TOP },
      style: {
        width: `${Math.max(FRAME_MIN_WIDTH, maxX - minX + FRAME_PAD_X * 2)}px`,
        height: `${maxY - minY + FRAME_PAD_TOP + FRAME_PAD_BOTTOM}px`,
        // Vue Flow 默认给 .vue-flow__node 设了 pointer-events:all，派生框会吃掉整块容器的
        // 右键菜单/平移/空白点击；内联 none 让容器区域的事件穿透到画布
        pointerEvents: 'none',
      },
      // 派生节点不参与任何编辑动作
      draggable: false,
      selectable: false,
      connectable: false,
      deletable: false,
      focusable: false,
      data: {
        kind: BATCH_FRAME_KIND,
        batchKey: batch.id,
        batchName,
        memberKeys,
        memberCount: members.length,
        sourceVar,
        aggregateType,
        issues,
      } satisfies BatchFrameData,
    })
  }

  return frames
}

/**
 * 画布节点 = 派生容器框（先渲染，保证在卡片下层）+ 真实节点
 * 同时给 batch 卡片补上成员数/问题数，供卡片角标展示。
 */
export function withBatchFrames(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  const frames = buildBatchFrames(nodes, edges)
  const hints = collectBatchHints(nodes, edges)
  // 容器归属 chip 需要中文名：先把 id → 中文名算好，避免成员卡片显示英文 nodeKey
  const nameByKey = new Map(nodes.map((node) => {
    const nodeType = node.data?.nodeType
    const fallback = nodeType ? NODE_TYPE_LABELS[nodeType as keyof typeof NODE_TYPE_LABELS] ?? '节点' : '节点'
    return [node.id, String(node.data?.nodeName ?? '').trim() || fallback]
  }))
  const enriched = nodes.map((node) => {
    const parentBatchKey = String(node.data?.parentBatchKey ?? '')
    const parentBatchName = parentBatchKey ? nameByKey.get(parentBatchKey) ?? '' : ''
    if (node.data?.nodeType !== 'batch') {
      return parentBatchName
        ? { ...node, data: { ...(node.data ?? {}), parentBatchName } }
        : node
    }
    const memberCount = batchMembersOf(nodes, node.id).length
    const issueCount = hints.filter((hint) => hint.nodeKey === node.id).length
    return {
      ...node,
      data: {
        ...(node.data ?? {}),
        parentBatchName,
        batchMemberCount: memberCount,
        batchIssueCount: issueCount,
      },
    }
  })
  return [...frames, ...enriched]
}

/** 容器框的标题文案（供容器组件复用，避免模板里拼字符串） */
export function batchFrameSummary(data: BatchFrameData | null | undefined): string {
  if (!data) return '批量组'
  const parts = [`批量组 · ${data.batchName}`, `${data.memberCount} 项`]
  if (data.sourceVar) parts.push(data.sourceVar)
  if (data.aggregateType) parts.push(`聚合 ${data.aggregateType}`)
  return parts.join(' · ')
}

/**
 * 落点是否落在某个批量容器框内（新增节点自动归属容器）
 *
 * 包围盒算法与 buildBatchFrames 保持一致，否则会出现「看着在框里、实际没归属」的错位。
 * 返回 null 表示落在容器外，由调用方决定是否清空 parentBatchKey。
 */
export function findBatchKeyAt(nodes: FlowNode[], position: { x: number; y: number }): string | null {
  for (const batch of nodes.filter((node) => node.data?.nodeType === 'batch')) {
    const members = batchMembersOf(nodes, batch.id).filter(
      (node) => node.position && Number.isFinite(node.position.x) && Number.isFinite(node.position.y),
    )
    if (!members.length) continue
    const minX = Math.min(...members.map((node) => node.position.x)) - FRAME_PAD_X
    const minY = Math.min(...members.map((node) => node.position.y)) - FRAME_PAD_TOP
    const maxX = Math.max(...members.map((node) => node.position.x + NODE_WIDTH)) + FRAME_PAD_X
    const maxY = Math.max(...members.map((node) => node.position.y + NODE_HEIGHT)) + FRAME_PAD_BOTTOM
    if (position.x >= minX && position.x <= maxX && position.y >= minY && position.y <= maxY) return batch.id
  }
  return null
}

/** 判断一个节点是否属于某个容器（供交互提示使用） */
export function nodeBatchKey(node: FlowNode | null | undefined): string {
  return parentBatchKeyOf(node)
}
