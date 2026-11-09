<!--
 * 日内做T 列表空态
 * 只展示提示文字：入口按钮统一放在搜索栏右侧，避免空态中间出现操作按钮干扰视线。
-->
<template>
  <div class="dot-empty">
    <div class="dot-empty__text">{{ text }}</div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTEmptyState' })

defineProps<{ text: string }>()
</script>

<style scoped>
.dot-empty {
  padding: 24px 0;
}

.dot-empty__text {
  font-size: 13px;
  color: var(--text-secondary);
}
</style>
