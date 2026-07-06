<!--
 * BaseCard 卡片模版
 * 统一卡片容器：支持标题、头部操作区、内容区、底部区
 * 复用全局样式变量 --bg-card / --radius / --border
-->
<template>
  <el-card :shadow="shadow" :class="['base-card', { 'has-title': title || $slots.header }]">
    <!-- 头部：标题 + 操作区插槽 -->
    <div v-if="title || $slots.header" class="base-card__header">
      <span class="base-card__title">{{ title }}</span>
      <div class="base-card__header-action">
        <slot name="header" />
      </div>
    </div>
    <!-- 内容区 -->
    <div class="base-card__body" :style="{ padding: bodyPadding }">
      <slot />
    </div>
    <!-- 底部插槽 -->
    <div v-if="$slots.footer" class="base-card__footer">
      <slot name="footer" />
    </div>
  </el-card>
</template>

<script setup lang="ts">
/**
 * BaseCard 通用卡片
 * @prop title - 卡片标题（可选，不传则不显示头部）
 * @prop shadow - 阴影模式，默认 'never'
 * @prop bodyPadding - 内容区内边距，默认 '0'
 */
withDefaults(defineProps<{
  title?: string
  shadow?: 'never' | 'always' | 'hover'
  bodyPadding?: string
}>(), {
  shadow: 'never',
  bodyPadding: '0',
})
</script>

<style scoped>
.base-card {
  border-radius: var(--radius);
}
.base-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid var(--border);
}
.base-card__title {
  font-size: 14px;
  font-weight: 500;
}
.base-card__header-action {
  display: flex;
  align-items: center;
  gap: 8px;
}
.base-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-secondary);
}
/* 统一 action-link 样式，子组件可复用 */
.base-card :deep(.action-link) {
  font-size: 12px;
  color: var(--info);
  cursor: pointer;
}
</style>
