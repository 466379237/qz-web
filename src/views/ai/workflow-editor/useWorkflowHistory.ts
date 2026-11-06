/**
 * 画布撤销/重做栈
 *
 * 语义：
 *   - 每次「用户动作」入栈一份动作发生前的快照，栈上限 50，超出丢最旧；
 *   - 一次拖拽以 Vue Flow 的 drag-stop 为边界算一个动作，不做时间窗合并；
 *   - 同一任务内连续触发的多条变更（例如删除节点会同时改 nodes 与 edges）合并为一条，
 *     避免一次 Delete 产生两步撤销；
 *   - 保存草稿不清空历史：撤销越过保存点后 dirty 会按「当前图 vs 已保存图」重新算出 true。
 */
import { ref } from 'vue'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'

export interface GraphSnapshot {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

export function useWorkflowHistory(options: {
  getSnapshot: () => GraphSnapshot
  applySnapshot: (snapshot: GraphSnapshot) => void
  limit?: number
}) {
  const limit = options.limit ?? 50
  const undoStack: GraphSnapshot[] = []
  const redoStack: GraphSnapshot[] = []
  const canUndo = ref(false)
  const canRedo = ref(false)
  /** 同一同步任务内的多次 record 只保留第一份快照 */
  let recordScheduled = false

  function clone(snapshot: GraphSnapshot): GraphSnapshot {
    // 图数据是纯 JSON（无函数/Date），JSON 序列化足够且能断开 Vue 响应式代理
    return JSON.parse(JSON.stringify(snapshot)) as GraphSnapshot
  }

  function syncFlags() {
    canUndo.value = undoStack.length > 0
    canRedo.value = redoStack.length > 0
  }

  /** 在修改图之前调用，记录修改前的状态 */
  function record() {
    if (recordScheduled) return
    recordScheduled = true
    queueMicrotask(() => { recordScheduled = false })

    undoStack.push(clone(options.getSnapshot()))
    if (undoStack.length > limit) undoStack.shift()
    // 新动作让重做链失效
    redoStack.length = 0
    syncFlags()
  }

  function undo(): boolean {
    const previous = undoStack.pop()
    if (!previous) return false
    redoStack.push(clone(options.getSnapshot()))
    if (redoStack.length > limit) redoStack.shift()
    options.applySnapshot(clone(previous))
    syncFlags()
    return true
  }

  function redo(): boolean {
    const next = redoStack.pop()
    if (!next) return false
    undoStack.push(clone(options.getSnapshot()))
    if (undoStack.length > limit) undoStack.shift()
    options.applySnapshot(clone(next))
    syncFlags()
    return true
  }

  return { canUndo, canRedo, record, undo, redo }
}
