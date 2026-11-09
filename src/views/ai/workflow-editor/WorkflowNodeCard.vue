<!--
 * 工作流节点卡片（自定义节点）
 * 展示类型徽标 + nodeKey + 关键配置摘要，让用户不打开配置抽屉也能读懂整张图
 * 视觉只表达业务语义，不暴露 URL/method 等实现细节
-->
<template>
  <div class="wf-node-card" :class="[`wf-node-card--${nodeType}`, { 'wf-node-card--selected': selected }]">
    <!-- 四向连接点：loose 连接模式下统一 source 类型，拖拽起点=边 source、落点=边 target；
         start 不能有入边 / end 不能有出边由 checkConnection 在连线时拦截并给出提示 -->
    <Handle
      v-for="item in HANDLE_POSITIONS"
      :key="item.id"
      type="source"
      :position="item.position"
      :id="item.id"
      class="wf-node-card__handle"
    />
    <span
      v-if="runStatus"
      class="wf-node-card__run"
      :class="`wf-node-card__run--${runStatus.status}`"
      :title="runTitle"
    >{{ runLabel }}</span>
    <div class="wf-node-card__head">
      <span class="wf-node-card__icon">{{ icon }}</span>
      <span class="wf-node-card__name" :title="nodeName">{{ nodeName }}</span>
      <span class="wf-node-card__key">{{ id }}</span>
    </div>
    <div class="wf-node-card__summary">
      <span class="wf-node-card__type">{{ typeLabel }}</span>
      <span class="wf-node-card__text" :title="summary">{{ summary }}</span>
    </div>
    <div v-if="hasBatchInfo" class="wf-node-card__chips">
      <span v-if="data.parentBatchKey" class="wf-node-card__chip">⧉ {{ data.parentBatchKey }}</span>
      <span v-if="data.batchMemberCount" class="wf-node-card__chip">成员 {{ data.batchMemberCount }}</span>
      <span v-if="data.batchIssueCount" class="wf-node-card__chip wf-node-card__chip--warn">
        {{ data.batchIssueCount }} 项约束问题
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowNodeCard' })

import { computed } from 'vue'
import { Handle, Position } from '@vue-flow/core'
import { NODE_TYPE_ICONS, NODE_TYPE_LABELS, nodeSummary } from './graphMapping'
import { runStatusLabel, type NodeRunStatus } from './runStatus'
import type { AiWorkflowNodeType } from '@/types'

const props = defineProps<{
  id: string
  data: {
    nodeType?: AiWorkflowNodeType
    /** 展示用节点名称（definition.nodeName），缺失时回退 nodeKey */
    nodeName?: string
    handlerKey?: string | null
    config?: Record<string, any> | null
    parentBatchKey?: string | null
    batchMemberCount?: number
    batchIssueCount?: number
    runStatus?: NodeRunStatus
  }
  selected?: boolean
}>()

const nodeType = computed(() => props.data?.nodeType)

/** 四向连接点：id 与 edgePresentation.pickEdgeHandles 选出的锚点 id 一一对应 */
const HANDLE_POSITIONS = [
  { id: 'top', position: Position.Top },
  { id: 'right', position: Position.Right },
  { id: 'bottom', position: Position.Bottom },
  { id: 'left', position: Position.Left },
] as const
const icon = computed(() => (nodeType.value ? NODE_TYPE_ICONS[nodeType.value] : '·'))
const typeLabel = computed(() => (nodeType.value ? NODE_TYPE_LABELS[nodeType.value] ?? nodeType.value : '节点'))
/** 节点名称：优先 data.nodeName，老数据缺失时回退 nodeKey，避免卡片只剩类型 */
const nodeName = computed(() => String(props.data?.nodeName ?? '').trim() || props.id)
const summary = computed(() => nodeSummary(props.data))
const runStatus = computed(() => props.data?.runStatus)
const hasBatchInfo = computed(() => Boolean(props.data?.parentBatchKey || props.data?.batchMemberCount || props.data?.batchIssueCount))

/** 角标文案带耗时，避免只看颜色还要点开运行详情 */
const runLabel = computed(() => {
  const status = runStatus.value
  if (!status) return ''
  const duration = status.durationMs
    ? status.durationMs >= 1000
      ? `${(status.durationMs / 1000).toFixed(1)}s`
      : `${status.durationMs}ms`
    : ''
  return [runStatusLabel(status.status), duration].filter(Boolean).join(' · ')
})

const runTitle = computed(() => {
  const status = runStatus.value
  if (!status) return ''
  const lines = [runStatusLabel(status.status)]
  if (status.message) lines.push(status.message)
  if (status.attempts) lines.push(`第 ${status.attempts} 次尝试`)
  return lines.join(' · ')
})
</script>

<style scoped>
.wf-node-card {
  position: relative;
  width: 200px;
  padding: 8px 10px;
  border: 2px solid var(--border);
  border-radius: 8px;
  background: var(--bg-card);
  font-size: 12px;
  box-shadow: 0 1px 4px rgb(0 0 0 / 8%);
}
.wf-node-card--selected {
  box-shadow: 0 0 0 2px var(--primary, #409eff);
}
.wf-node-card__head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.wf-node-card__icon {
  font-size: 12px;
  color: var(--text-secondary);
}
/* 节点名称是卡片的标题：加粗 + 省略号，类型降级成摘要行的小标签 */
.wf-node-card__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.wf-node-card__type {
  flex: none;
  padding: 0 4px;
  border-radius: 3px;
  background: var(--bg-base, #f5f7fa);
  color: var(--text-secondary);
  font-size: 10px;
  line-height: 15px;
}
.wf-node-card__key {
  flex: none;
  max-width: 88px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: monospace;
  font-size: 11px;
  color: var(--text-secondary);
}
.wf-node-card__summary {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  min-width: 0;
  font-size: 11px;
  color: var(--text-secondary);
}
.wf-node-card__text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wf-node-card__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}
.wf-node-card__chip {
  max-width: 100%;
  padding: 0 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-radius: 4px;
  background: var(--bg-base, #f5f7fa);
  color: var(--text-secondary);
  font-family: monospace;
  font-size: 10px;
  line-height: 16px;
}
.wf-node-card__chip--warn {
  color: #b45309;
  background: rgba(245, 158, 11, 0.16);
}
/* 运行角标：绝对定位在卡片右上角，不占用正文宽度 */
.wf-node-card__run {
  position: absolute;
  top: -10px;
  right: 8px;
  padding: 0 6px;
  border-radius: 999px;
  color: #ffffff;
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  white-space: nowrap;
  box-shadow: 0 1px 3px rgb(0 0 0 / 12%);
}
.wf-node-card__run--success {
  background: #16a34a;
}
.wf-node-card__run--failed {
  background: #dc2626;
}
.wf-node-card__run--skipped {
  background: #94a3b8;
}
.wf-node-card__run--partial {
  background: #f59e0b;
}
.wf-node-card__run--running {
  background: #2563eb;
}
/* 类型色只落左侧色条，避免整卡高饱和影响读图 */
.wf-node-card--start {
  border-left-color: #67c23a;
}
.wf-node-card--end {
  border-left-color: #909399;
}
.wf-node-card--llm {
  border-left-color: #8e5bf3;
}
.wf-node-card--rule {
  border-left-color: #e6a23c;
}
.wf-node-card--tool {
  border-left-color: #409eff;
}
.wf-node-card--validate {
  border-left-color: #14b8a6;
}
.wf-node-card--branch {
  border-left-color: #f56c6c;
}
.wf-node-card--batch {
  border-left-color: #0ea5e9;
  border-style: dashed;
}
/* 连接点：放大 + 白描边提升可见性；hover 用 box-shadow 光环（不能用 transform，会覆盖 Vue Flow 的 handle 定位） */
.wf-node-card__handle {
  width: 12px;
  height: 12px;
  background: var(--primary, #409eff);
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 12%);
  transition: box-shadow 0.15s ease;
}
.wf-node-card__handle:hover {
  box-shadow: 0 0 0 5px rgb(64 158 255 / 25%);
  cursor: crosshair;
}
</style>
