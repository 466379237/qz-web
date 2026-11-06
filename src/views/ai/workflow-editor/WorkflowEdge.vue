<!--
 * 工作流画布自定义边
 * 为什么不用内置 smoothstep 自带的 label：内置 label 画在 SVG 边层（.vue-flow__edges），
 * 会被后渲染的节点卡片遮住，复杂图上分支条件看不全。这里路径仍用 BaseEdge 渲染（描边、
 * 箭头、点击命中都不变），只把文案交给 EdgeLabelRenderer（HTML 层）浮到节点之上。
-->
<template>
  <BaseEdge
    :id="id"
    :path="path"
    :marker-end="markerEnd"
    :marker-start="markerStart"
    :style="style"
    :interaction-width="24"
  />
  <EdgeLabelRenderer v-if="labelText">
    <div
      class="wf-edge-label"
      :class="[`wf-edge-label--${tone}`, { 'wf-edge-label--selected': selected }]"
      :style="labelPosition"
      :title="labelText"
    >
      {{ labelText }}
    </div>
  </EdgeLabelRenderer>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowEdge' })

import { computed } from 'vue'
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
  type Position,
} from '@vue-flow/core'
import { resolveEdgeTone } from './edgePresentation'

const props = defineProps<EdgeProps>()

/** 与内置 smoothstep 保持同一套折线路径，只是把 label 从 SVG 挪到 HTML 层 */
const pathMeta = computed(() =>
  getSmoothStepPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition as Position,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition as Position,
    borderRadius: 8,
    offset: 20,
  }),
)

const path = computed(() => pathMeta.value[0])

/** tone 复用边的统一判定（分支/默认/扇出/聚合/普通），避免视觉与文案两套规则 */
const tone = computed(() => resolveEdgeTone(props.sourceNode, props.targetNode, props.data))

const labelText = computed(() => (typeof props.label === 'string' ? props.label : ''))

const labelPosition = computed(() => ({
  transform: `translate(-50%, -50%) translate(${pathMeta.value[1]}px, ${pathMeta.value[2]}px)`,
}))
</script>

<style scoped>
/* 标签只在展示层出现，不吃鼠标事件，避免挡住连线点击与节点拖拽 */
.wf-edge-label {
  position: absolute;
  max-width: 240px;
  padding: 2px 6px;
  font-size: 11px;
  line-height: 16px;
  color: #4b5563;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 4px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}
.wf-edge-label--plain {
  color: #4b5563;
}
/* 分支（非默认）：红色实线边，标签同色 */
.wf-edge-label--branch {
  color: #b91c1c;
  background: #fef2f2;
  border-color: #fca5a5;
}
/* 默认分支：橙色虚线边，标签也用虚框，和条件边一眼分开 */
.wf-edge-label--branchDefault {
  color: #b45309;
  background: #fffbeb;
  border-color: #fcd34d;
  border-style: dashed;
}
/* 批量扇出：蓝色虚线 */
.wf-edge-label--fanout {
  color: #0369a1;
  background: #f0f9ff;
  border-color: #7dd3fc;
}
/* 聚合回填：青色点线 */
.wf-edge-label--aggregate {
  color: #0f766e;
  background: #f0fdfa;
  border-color: #5eead4;
}
.wf-edge-label--selected {
  outline: 2px solid var(--info);
  outline-offset: 1px;
}
</style>
