<!--
 * 校验问题列表：每条错误带 nodeKey / edgeKey，点击可让画布选中并聚焦到对应节点
-->
<template>
  <div class="wf-issues">
    <el-alert type="error" :closable="false" title="校验未通过（保存会被后端拒绝）">
      <ul class="wf-issues__list">
        <li v-for="(issue, index) in issues" :key="`${issue.nodeKey ?? ''}-${index}`">
          <button
            v-if="issue.nodeKey || issue.edgeKey"
            type="button"
            class="wf-issues__link"
            :title="issue.nodeKey ? `定位到节点 ${issue.nodeKey}` : `定位到连线 ${issue.edgeKey}`"
            @click="$emit('focus', issue)"
          >
            {{ issue.message }}
          </button>
          <span v-else class="wf-issues__plain">{{ issue.message }}</span>
        </li>
      </ul>
    </el-alert>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowValidationIssues' })

import type { ValidationIssue } from './useGraphValidation'

defineProps<{ issues: ValidationIssue[] }>()

defineEmits<{ (e: 'focus', issue: ValidationIssue): void }>()
</script>

<style scoped>
.wf-issues {
  padding: 8px 12px;
  border-top: 1px solid var(--border);
  max-height: 140px;
  overflow: auto;
}
.wf-issues__list {
  margin: 4px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--danger, #f56c6c);
}
.wf-issues__link {
  display: inline;
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  text-decoration: underline dotted;
  cursor: pointer;
}
.wf-issues__link:hover {
  color: var(--primary, #409eff);
}
.wf-issues__plain {
  color: var(--danger, #f56c6c);
}
</style>
