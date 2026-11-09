<!--
 * 画布右键菜单（从 WorkflowEditor 抽出，保证编辑器组件 ≤300 行）
 * 只负责展示菜单项；落点坐标由上层按 flow 坐标处理
-->
<template>
  <div
    v-if="menu"
    class="wf-context"
    :style="{ left: `${menu.screenX}px`, top: `${menu.screenY}px` }"
    @click.stop
  >
    <div class="wf-context__title">在此处添加节点</div>
    <button
      v-for="item in items"
      :key="item.type"
      type="button"
      class="wf-context__item"
      :title="item.hint"
      @click="$emit('select', item.type)"
    >
      <span class="wf-context__icon">{{ NODE_TYPE_ICONS[item.type] }}</span>
      <span class="wf-context__label">{{ item.label }}</span>
    </button>
  </div>

  <!-- 节点右键菜单：当前只提供删除（removeNode 已做级联删边 + 摘成员归属 + 记撤销） -->
  <div
    v-if="nodeMenu"
    class="wf-context"
    :style="{ left: `${nodeMenu.screenX}px`, top: `${nodeMenu.screenY}px` }"
    @click.stop
  >
    <div class="wf-context__title">节点 {{ nodeMenu.nodeKey }}</div>
    <button type="button" class="wf-context__item wf-context__item--danger" @click="$emit('remove-node')">
      <span class="wf-context__icon">✕</span>
      <span class="wf-context__label">删除节点</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { NODE_TYPE_ICONS, NODE_PALETTE } from './graphMapping'
import type { NodeContextMenuState } from './useCanvasContextMenu'
import type { AiWorkflowNodeType } from '@/types'

defineOptions({ name: 'CanvasContextMenu' })

type PaletteItem = (typeof NODE_PALETTE)[number]

defineProps<{
  menu: { flowPosition: { x: number; y: number }; screenX: number; screenY: number } | null
  items: PaletteItem[]
  /** 节点右键菜单状态（与「添加节点」菜单互斥，非空时展示删除项） */
  nodeMenu?: NodeContextMenuState | null
}>()

defineEmits<{
  (e: 'select', type: AiWorkflowNodeType): void
  (e: 'remove-node'): void
}>()
</script>

<style scoped>
.wf-context {
  position: fixed;
  z-index: 2000;
  min-width: 140px;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-card);
  box-shadow: 0 6px 18px rgb(0 0 0 / 14%);
}
.wf-context__title {
  padding: 4px 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-context__item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: 4px;
  background: none;
  color: var(--text-primary);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.wf-context__item:hover {
  background: var(--bg-page);
}
.wf-context__icon {
  width: 14px;
  color: var(--text-secondary);
  text-align: center;
}
.wf-context__item--danger {
  color: var(--el-color-danger, #f56c6c);
}
.wf-context__item--danger .wf-context__icon {
  color: var(--el-color-danger, #f56c6c);
}
</style>
