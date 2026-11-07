<!--
 * 工作流编辑器工具栏：节点面板（拖拽源） + 校验/重置/返回/保存草稿
 * 节点类型以后端 meta.nodeTypes 为准，前端不复制闭集常量
-->
<template>
  <div class="wf-toolbar">
    <div class="wf-toolbar__info">
      <span class="wf-toolbar__title">{{ workflowName || '工作流编辑器' }}</span>
      <span class="wf-toolbar__key">{{ workflowKey }}</span>
      <el-tag v-if="draftVersionNo != null" size="small" type="warning">草稿 v{{ draftVersionNo }}</el-tag>
      <el-tag v-if="currentVersionNo != null" size="small" type="success">线上 v{{ currentVersionNo }}</el-tag>
      <el-tag v-if="dirty" size="small" type="info">有未保存改动</el-tag>
      <!-- 非超管：写操作按钮禁用并给出原因（前端仅体验层，安全边界在服务端 403） -->
      <el-tag v-if="!canWrite" size="small" type="info">只读：仅超级管理员可保存/发布</el-tag>
    </div>

    <div class="wf-toolbar__palette">
      <div
        v-for="item in paletteItems"
        :key="item.type"
        class="wf-toolbar__palette-item"
        draggable="true"
        :title="item.hint"
        @dragstart="handleDragStart($event, item.type)"
      >
        <span class="wf-toolbar__palette-label">{{ item.label }}</span>
        <span class="wf-toolbar__palette-hint">{{ item.hint }}</span>
      </div>
    </div>

    <div class="wf-toolbar__actions">
      <span class="wf-toolbar__hint">拖拽/右键画布加节点；Shift+拖拽框选、Shift+点击多选；选中后 Delete 删除；Ctrl+Z 撤销 / Ctrl+Shift+Z 重做；整理只改布局不改链路</span>
      <el-button size="small" title="只重排布局，不改动任何连线" @click="$emit('auto-layout')">自动整理</el-button>
      <el-button size="small" :loading="validating" title="服务端只校验：不建 run、不调模型" @click="$emit('validate')">校验</el-button>
      <el-tooltip content="真实调用模型并产生成本，点击后需二次确认" placement="bottom">
        <span class="wf-toolbar__guard">
          <el-button size="small" type="warning" plain :loading="trialRunning" @click="$emit('trial-run')">试运行</el-button>
        </span>
      </el-tooltip>
      <el-button size="small" @click="$emit('reset')">重置</el-button>
      <el-button size="small" @click="$emit('diff')">对比线上</el-button>
      <el-button size="small" @click="$emit('versions')">版本</el-button>
      <el-button size="small" @click="$emit('back')">返回列表</el-button>
      <el-tooltip :disabled="canWrite" content="仅超级管理员可保存草稿（服务端 403 兜底）" placement="bottom">
        <span class="wf-toolbar__guard">
          <el-button size="small" type="primary" :loading="saving" :disabled="!canWrite" @click="$emit('save')">保存草稿</el-button>
        </span>
      </el-tooltip>
      <el-tooltip :disabled="canWrite" content="仅超级管理员可发布（服务端 403 兜底）" placement="bottom">
        <span class="wf-toolbar__guard">
          <el-button
            size="small"
            type="warning"
            :loading="publishing"
            :disabled="!canWrite || !hasDraft || saving"
            @click="$emit('publish')"
          >
            发布
          </el-button>
        </span>
      </el-tooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowEditorToolbar' })

import { computed } from 'vue'
import { NODE_PALETTE } from './graphMapping'
import type { AiWorkflowEditorMeta, AiWorkflowNodeType } from '@/types'

const props = defineProps<{
  meta: AiWorkflowEditorMeta | null
  workflowName: string
  workflowKey: string
  draftVersionNo: number | null
  currentVersionNo: number | null
  dirty: boolean
  saving: boolean
  publishing: boolean
  /** 是否有已保存草稿：没有草稿时发布按钮置灰（后端也会报 NO_DRAFT_TO_PUBLISH） */
  hasDraft: boolean
  /** 写操作权限位：false 时保存/发布禁用并给出原因；服务端 403 才是安全边界 */
  canWrite: boolean
  /** 服务端校验进行中 */
  validating: boolean
  /** 试运行进行中（含确认真实调用） */
  trialRunning: boolean
}>()

defineEmits<{
  (e: 'validate'): void
  (e: 'trial-run'): void
  (e: 'reset'): void
  (e: 'back'): void
  (e: 'save'): void
  (e: 'publish'): void
  (e: 'versions'): void
  (e: 'diff'): void
  (e: 'auto-layout'): void
}>()

/** 节点面板只展示后端允许的闭集，避免前后端类型漂移 */
const paletteItems = computed(() => {
  const allowed = props.meta?.nodeTypes ?? []
  return NODE_PALETTE.filter((item) => allowed.length === 0 || allowed.includes(item.type))
})

/** 拖拽载荷固定用 application/vueflow，画布只认这个 key */
function handleDragStart(event: DragEvent, type: AiWorkflowNodeType) {
  if (!event.dataTransfer) return
  event.dataTransfer.setData('application/vueflow', type)
  event.dataTransfer.effectAllowed = 'move'
}
</script>

<style scoped>
.wf-toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-card);
}
.wf-toolbar__info {
  display: flex;
  align-items: center;
  gap: 8px;
}
.wf-toolbar__title {
  font-size: 14px;
  font-weight: 600;
}
.wf-toolbar__key {
  font-size: 12px;
  color: var(--text-secondary);
  font-family: monospace;
}
.wf-toolbar__palette {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.wf-toolbar__palette-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 10px;
  border: 1px dashed var(--border);
  border-radius: 6px;
  cursor: grab;
  background: var(--bg-page);
  user-select: none;
}
.wf-toolbar__palette-item:hover {
  border-color: var(--primary, #409eff);
}
.wf-toolbar__palette-label {
  font-size: 12px;
  font-weight: 600;
}
.wf-toolbar__palette-hint {
  font-size: 11px;
  color: var(--text-secondary);
}
.wf-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
.wf-toolbar__hint {
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-toolbar__guard {
  display: inline-flex;
}
</style>
