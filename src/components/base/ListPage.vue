<!--
 * ListPage 列表页面模版
 * 列表页面骨架：通过插槽组合查询栏、表格、分页、弹窗
 * 提供默认的分页 footer（共X条 + 导出链接 + el-pagination）
-->
<template>
  <div>
    <!-- 查询栏区域 -->
    <slot name="search" />

    <!-- 额外内容（如统计栏、预警栏） -->
    <slot name="extra" />

    <!-- 表格区域 -->
    <BaseCard>
      <slot name="table" />
      <!-- 默认分页 footer -->
      <div class="list-page__footer">
        <span style="font-size: 12px; color: var(--text-secondary);">
          共 {{ total }} 条
          <span
            v-if="showExport"
            class="action-link"
            style="margin-left: 12px;"
            @click="$emit('export')"
          >
            {{ exportText }}
          </span>
        </span>
        <el-pagination
          v-if="total !== undefined"
          :current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="prev, pager, next"
          small
          @current-change="(p: number) => $emit('page-change', p)"
        />
      </div>
    </BaseCard>

    <!-- 弹窗区域 -->
    <slot name="dialog" />
  </div>
</template>

<script setup lang="ts">
import BaseCard from './BaseCard.vue'

/**
 * ListPage 列表页面模版
 * @prop total - 总条数
 * @prop page - 当前页
 * @prop pageSize - 每页条数
 * @prop showExport - 显示导出链接
 * @prop exportText - 导出文案，默认 '导出 CSV'
 * @emit export - 点击导出
 * @emit page-change - 页码变化
 */
withDefaults(defineProps<{
  total?: number
  page?: number
  pageSize?: number
  showExport?: boolean
  exportText?: string
}>(), {
  showExport: false,
  exportText: '导出 CSV',
})

defineEmits<{
  export: []
  'page-change': [page: number]
}>()
</script>

<style scoped>
.list-page__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
}
</style>
