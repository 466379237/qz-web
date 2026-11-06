<!--
 * 画布状态浮层：容器约束实时提示 + 运行角标数据源提示
 * 单独成组件的原因：提示是「编辑期人话」，不属于画布交互，抽出来避免 WorkflowEditor 超 300 行
-->
<template>
  <div class="wf-status">
    <div v-if="hints.length" class="wf-status__hints">
      <span class="wf-status__title">容器约束 {{ hints.length }} 项</span>
      <button
        v-for="(hint, index) in visibleHints"
        :key="`${index}-${hint.message}`"
        type="button"
        class="wf-status__item"
        :title="hint.message"
        @click="$emit('focus', hint)"
      >
        {{ hint.message }}
      </button>
      <span v-if="hints.length > visibleHints.length" class="wf-status__more">
        +{{ hints.length - visibleHints.length }}
      </span>
    </div>

    <div v-if="runId" class="wf-status__run" :class="{ 'wf-status__run--error': Boolean(runError) }">
      <span v-if="runLoading">正在加载 run #{{ runId }} 的节点角标…</span>
      <span v-else-if="runError">run #{{ runId }} 角标不可用：{{ runError }}</span>
      <span v-else>运行角标：run #{{ runId }}（可点画布查看节点状态）</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ValidationIssue } from './useGraphValidation'

defineOptions({ name: 'CanvasStatusOverlay' })

const props = defineProps<{
  hints: ValidationIssue[]
  runId: number | null
  runLoading: boolean
  runError: string
}>()

defineEmits<{ (e: 'focus', issue: ValidationIssue): void }>()

/** 最多展示 3 条，避免复杂图把画布顶部糊满；剩余数量用 +N 表达 */
const visibleHints = computed(() => props.hints.slice(0, 3))
</script>

<style scoped>
.wf-status {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
}
.wf-status__hints {
  position: absolute;
  top: 10px;
  left: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  max-width: min(560px, calc(100% - 24px));
  padding: 6px 8px;
  border: 1px solid rgba(245, 158, 11, 0.4);
  border-radius: 8px;
  background: rgba(255, 251, 235, 0.94);
  box-shadow: 0 2px 8px rgb(0 0 0 / 6%);
}
.wf-status__title {
  color: #b45309;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.wf-status__item {
  max-width: 100%;
  padding: 0;
  overflow: hidden;
  border: none;
  background: none;
  color: #92400e;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
}
.wf-status__item:hover {
  text-decoration: underline;
}
.wf-status__more {
  color: #b45309;
  font-size: 11px;
  white-space: nowrap;
}
.wf-status__run {
  position: absolute;
  top: 10px;
  right: 12px;
  max-width: min(360px, calc(100% - 24px));
  padding: 4px 8px;
  overflow: hidden;
  border-radius: 6px;
  background: rgba(37, 99, 235, 0.12);
  color: #1d4ed8;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: auto;
}
.wf-status__run--error {
  background: rgba(220, 38, 38, 0.12);
  color: #b91c1c;
}
</style>
