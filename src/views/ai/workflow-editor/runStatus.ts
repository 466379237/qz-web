import type { Node as FlowNode } from '@vue-flow/core'
import { batchMembersOf } from './batchConstraints'

/**
 * 节点运行角标（可选展示）
 *
 * 后端目前没有「按节点聚合状态」的接口，但已有 run 详情里的 step trace（含重试与批量迭代）。
 * 这里做前端侧聚合：
 *   - 传入 steps 才显示角标，没传就是普通编辑画布（可选降级，不需要改后端）；
 *   - 同一节点多次尝试取最高 attemptNo 的结果，避免「重试后成功」被误判为失败；
 *   - batch 容器状态由成员状态汇总，一眼看出这批里有没有失败项。
 */

export type NodeRunStatusKind = 'success' | 'failed' | 'skipped' | 'partial' | 'running'

export interface NodeRunStatus {
  status: NodeRunStatusKind
  durationMs?: number
  attempts?: number
  message?: string
}

/** 只依赖 step trace 的瘦字段，避免把整个 AiWorkflowStepItem 类型搬进画布组件 */
export interface RunStatusStepLike {
  nodeKey: string
  status: string
  durationMs?: number | null
  attemptNo?: number | null
  iterationNo?: number | null
}

const STATUS_LABELS: Record<NodeRunStatusKind, string> = {
  success: '成功',
  failed: '失败',
  skipped: '跳过',
  partial: '部分',
  running: '运行中',
}

export function runStatusLabel(status: NodeRunStatusKind): string {
  return STATUS_LABELS[status] ?? status
}

/** 单个节点的状态（同一 attemptNo 内出现成功+失败/跳过 → 部分完成，对应批量逐项） */
function buildSingleStatus(steps: RunStatusStepLike[]): NodeRunStatus | null {
  if (!steps.length) return null
  const maxAttempt = Math.max(...steps.map((step) => Number(step.attemptNo ?? 1)))
  const lastAttempt = steps.filter((step) => Number(step.attemptNo ?? 1) === maxAttempt)
  const successCount = lastAttempt.filter((step) => step.status === 'SUCCESS').length
  const failedCount = lastAttempt.filter((step) => step.status === 'FAILED').length
  const skippedCount = lastAttempt.filter((step) => step.status === 'SKIPPED').length
  const runningCount = lastAttempt.filter((step) => step.status === 'RUNNING').length

  let status: NodeRunStatusKind = 'running'
  if (successCount && (failedCount || skippedCount)) status = 'partial'
  else if (failedCount) status = 'failed'
  else if (successCount) status = 'success'
  else if (skippedCount) status = 'skipped'
  else if (runningCount) status = 'running'
  else return null

  const durationMs = lastAttempt.reduce((sum, step) => sum + Number(step.durationMs ?? 0), 0)
  return {
    status,
    durationMs: durationMs || undefined,
    attempts: maxAttempt > 1 ? maxAttempt : undefined,
    message: status === 'partial' ? `${successCount} 成功 / ${failedCount + skippedCount} 异常` : undefined,
  }
}

/** 批量容器状态：成员里出现失败/部分/运行中时向上冒泡，全部成功才算成功 */
function mergeBatchStatus(memberStatuses: NodeRunStatus[]): NodeRunStatus | null {
  if (!memberStatuses.length) return null
  const pick = (kind: NodeRunStatusKind) => memberStatuses.some((item) => item.status === kind)
  let status: NodeRunStatusKind = 'success'
  if (pick('failed')) status = 'failed'
  else if (pick('partial')) status = 'partial'
  else if (pick('running')) status = 'running'
  else if (pick('skipped')) status = 'skipped'
  return {
    status,
    durationMs: memberStatuses.reduce((sum, item) => sum + Number(item.durationMs ?? 0), 0) || undefined,
    message: `${memberStatuses.length} 个成员`,
  }
}

/** steps + 节点归属 → 节点状态表（batch 节点由成员汇总） */
export function buildNodeRunStatusMap(
  steps: RunStatusStepLike[],
  nodes: FlowNode[],
): Record<string, NodeRunStatus> {
  const grouped = new Map<string, RunStatusStepLike[]>()
  for (const step of steps) {
    const list = grouped.get(step.nodeKey) ?? []
    list.push(step)
    grouped.set(step.nodeKey, list)
  }

  const result: Record<string, NodeRunStatus> = {}
  for (const [nodeKey, list] of grouped) {
    const status = buildSingleStatus(list)
    if (status) result[nodeKey] = status
  }

  for (const batch of nodes.filter((node) => node.data?.nodeType === 'batch')) {
    const memberStatuses = batchMembersOf(nodes, batch.id)
      .map((member) => result[member.id])
      .filter((item): item is NodeRunStatus => Boolean(item))
    const merged = mergeBatchStatus(memberStatuses)
    if (merged) result[batch.id] = merged
  }

  return result
}

/** 把状态挂到节点 data 上供卡片读取；没有状态时原样返回，保证默认零改动 */
export function withRunStatus(
  nodes: FlowNode[],
  statusMap: Record<string, NodeRunStatus>,
): FlowNode[] {
  if (!Object.keys(statusMap).length) return nodes
  return nodes.map((node) => {
    const status = statusMap[node.id]
    if (!status || node.data?.kind === 'batchFrame') return node
    return { ...node, data: { ...(node.data ?? {}), runStatus: status } }
  })
}
