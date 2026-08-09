<!--
 * ListPage 列表页面模版
 * 纯骨架组件：通过插槽组合查询栏、表格、弹窗
 * 分页功能已迁移至 BaseTable 组件内部
-->
<template>
  <div>
    <!-- 查询栏区域 -->
    <slot name="search" />

    <!-- 额外内容（如统计栏、预警栏） -->
    <slot name="extra" />

    <!-- 表格区域：可选标题 + 右上角 toolbar -->
    <BaseCard :title="title">
      <template v-if="$slots.toolbar" #header>
        <slot name="toolbar" />
      </template>
      <slot name="table" />
    </BaseCard>

    <!-- 弹窗区域 -->
    <slot name="dialog" />
  </div>
</template>

<script setup lang="ts">
import BaseCard from './BaseCard.vue'

/**
 * @prop title - 卡片标题；与 toolbar 搭配时显示在左上角
 */
withDefaults(defineProps<{
  title?: string
}>(), {
  title: undefined,
})
</script>
