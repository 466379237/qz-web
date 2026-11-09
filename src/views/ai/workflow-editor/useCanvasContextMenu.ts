/**
 * 画布右键菜单：坐标夹取 + 菜单项落点新增
 * 菜单是 fixed 定位，靠近视口右下角会被裁掉，先把坐标夹进可视区。
 * 两类菜单互斥：空白处「添加节点」菜单 + 节点「删除」菜单，同一 close 清空。
 */
import { ref } from 'vue'
import type { AiWorkflowNodeType } from '@/types'

export interface CanvasContextMenuState {
  flowPosition: { x: number; y: number }
  screenX: number
  screenY: number
}

export interface NodeContextMenuState {
  nodeKey: string
  screenX: number
  screenY: number
}

const MENU_WIDTH = 160
const MENU_HEIGHT = 280
const NODE_MENU_WIDTH = 160
const NODE_MENU_HEIGHT = 90

export function useCanvasContextMenu(addNode: (type: AiWorkflowNodeType, position: { x: number; y: number }) => void) {
  const contextMenu = ref<CanvasContextMenuState | null>(null)
  const nodeContextMenu = ref<NodeContextMenuState | null>(null)

  function openContextMenu(payload: CanvasContextMenuState) {
    nodeContextMenu.value = null
    contextMenu.value = {
      flowPosition: payload.flowPosition,
      screenX: Math.max(8, Math.min(payload.screenX, window.innerWidth - MENU_WIDTH)),
      screenY: Math.max(8, Math.min(payload.screenY, window.innerHeight - MENU_HEIGHT)),
    }
  }

  function openNodeContextMenu(payload: NodeContextMenuState) {
    contextMenu.value = null
    nodeContextMenu.value = {
      nodeKey: payload.nodeKey,
      screenX: Math.max(8, Math.min(payload.screenX, window.innerWidth - NODE_MENU_WIDTH)),
      screenY: Math.max(8, Math.min(payload.screenY, window.innerHeight - NODE_MENU_HEIGHT)),
    }
  }

  function handleContextAdd(type: AiWorkflowNodeType) {
    const menu = contextMenu.value
    contextMenu.value = null
    if (!menu) return
    addNode(type, menu.flowPosition)
  }

  function closeContextMenu() {
    contextMenu.value = null
    nodeContextMenu.value = null
  }

  return { contextMenu, nodeContextMenu, openContextMenu, openNodeContextMenu, handleContextAdd, closeContextMenu }
}
