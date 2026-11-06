import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import type { ValidationIssue } from './useGraphValidation'

/**
 * 批量容器编辑期约束（与后端 validateBatchContainers 同口径）
 *
 * 为什么要在前端再写一遍：
 *   - 后端只在保存草稿时拒绝，用户画完一整张图才发现「容器入口不唯一」；
 *   - 这里返回结构化提示，画布上实时展示，拖完连线就能看到人话原因；
 *   - 权威判定仍在后端，前端只负责提前暴露。
 */

/** 节点所属容器（统一裁剪空白，避免 "batch_1 " 这种手填脏值） */
export function parentBatchKeyOf(node: FlowNode | undefined | null): string {
  return String(node?.data?.parentBatchKey ?? '').trim()
}

/** 容器成员（只认 parentBatchKey 指向 batch 节点的归属，脏归属交给提示层） */
export function batchMembersOf(nodes: FlowNode[], batchKey: string): FlowNode[] {
  return nodes.filter((node) => parentBatchKeyOf(node) === batchKey)
}

/**
 * 收集批量容器结构问题
 *
 * 覆盖后端保存期会拒绝的 8 类情况：
 *   1) 归属指向不存在 / 非 batch / 自己；
 *   2) start/end/batch 进入容器（不支持嵌套）；
 *   3) 容器无成员；
 *   4) 容器出边不是「恰好 1 条且指向成员」；
 *   5) 入口节点入边不唯一；
 *   6) 非入口成员存在容器外入边；
 *   7) 容器内 branch 出容器；
 *   8) 出口不唯一 / 出口是 branch / 成员从入口不可达。
 */
export function collectBatchHints(nodes: FlowNode[], edges: FlowEdge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const push = (message: string, nodeKey?: string, edgeKey?: string) => {
    issues.push({ message, nodeKey, edgeKey })
  }
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))

  // 1) 归属字段本身是否合法
  for (const node of nodes) {
    const parentKey = parentBatchKeyOf(node)
    if (!parentKey) continue
    const parent = nodeMap.get(parentKey)
    if (!parent) {
      push(`节点 ${node.id} 的所属容器 ${parentKey} 不存在`, node.id)
      continue
    }
    if (parent.data?.nodeType !== 'batch') {
      push(`节点 ${node.id} 的所属容器 ${parentKey} 不是批量节点（实际 ${parent.data?.nodeType ?? '未知'}）`, node.id)
      continue
    }
    if (node.id === parentKey) {
      push(`节点 ${node.id} 不能把自己声明为容器`, node.id)
    }
    if (node.data?.nodeType === 'start' || node.data?.nodeType === 'end') {
      push(`${node.data.nodeType} 节点 ${node.id} 不能放进批量容器（start/end 必须在容器外）`, node.id)
    }
    if (node.data?.nodeType === 'batch') {
      push(`批量容器 ${node.id} 不能嵌套在 ${parentKey} 里（暂不支持嵌套容器）`, node.id)
    }
  }

  // 2) 逐个容器校验入口 / 出口 / 可达性
  for (const batch of nodes.filter((node) => node.data?.nodeType === 'batch')) {
    const members = batchMembersOf(nodes, batch.id)
    if (!members.length) {
      push(`批量容器 ${batch.id} 还没有成员：把子节点「所属容器」设为 ${batch.id}`, batch.id)
      continue
    }
    const memberSet = new Set(members.map((member) => member.id))
    const outgoing = edges.filter((edge) => edge.source === batch.id)

    if (outgoing.length !== 1) {
      push(`批量容器 ${batch.id} 必须恰有 1 条出边指向容器入口（当前 ${outgoing.length} 条）`, batch.id)
    }
    const entryKey = outgoing.length === 1 ? outgoing[0].target : ''
    if (entryKey && !memberSet.has(entryKey)) {
      push(`批量容器 ${batch.id} 的唯一出边必须指向容器内节点（当前指向 ${entryKey}）`, batch.id, `${batch.id}->${entryKey}`)
    }
    if (entryKey && memberSet.has(entryKey)) {
      const entryIncoming = edges.filter((edge) => edge.target === entryKey)
      if (entryIncoming.length !== 1) {
        push(`批量容器 ${batch.id} 必须单入口：入口 ${entryKey} 只能有 1 条入边（当前 ${entryIncoming.length} 条）`, entryKey)
      }
    }

    for (const member of members) {
      if (member.id === entryKey) continue
      if (edges.some((edge) => edge.target === member.id && !memberSet.has(edge.source))) {
        push(`容器 ${batch.id} 内节点 ${member.id} 有来自容器外的入边（容器只能从 batch 节点进入）`, member.id)
      }
    }

    for (const member of members.filter((item) => item.data?.nodeType === 'branch')) {
      const outside = edges.find((edge) => edge.source === member.id && !memberSet.has(edge.target))
      if (outside) {
        push(`容器 ${batch.id} 内的分支 ${member.id} 不能连到容器外 ${outside.target}`, member.id, `${member.id}->${outside.target}`)
      }
    }

    const exits = members.filter((member) => edges.some((edge) => edge.source === member.id && !memberSet.has(edge.target)))
    if (exits.length !== 1) {
      push(
        `批量容器 ${batch.id} 必须单出口（当前 ${exits.length} 个：${exits.map((node) => node.id).join('、') || '无'}）`,
        batch.id,
      )
    } else if (exits[0].data?.nodeType === 'branch') {
      push(`批量容器 ${batch.id} 的出口不能是分支节点 ${exits[0].id}`, exits[0].id)
    }

    if (entryKey && memberSet.has(entryKey)) {
      const reached = new Set<string>([entryKey])
      const queue = [entryKey]
      while (queue.length) {
        const current = queue.shift() as string
        for (const edge of edges) {
          if (edge.source === current && memberSet.has(edge.target) && !reached.has(edge.target)) {
            reached.add(edge.target)
            queue.push(edge.target)
          }
        }
      }
      const unreached = members.filter((member) => !reached.has(member.id)).map((member) => member.id)
      if (unreached.length) {
        push(`批量容器 ${batch.id} 内节点从入口 ${entryKey} 不可达：${unreached.join('、')}`, unreached[0])
      }
    }
  }

  return issues
}
