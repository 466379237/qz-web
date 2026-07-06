<!--
 * BaseTable 基础列表
 * 配置化表格：通过 columns 数组声明列，支持 formatter/badge 渲染
 * 支持操作列插槽 #action、单元格插槽 #col-${prop}
-->
<template>
  <el-table
    :data="data"
    v-loading="loading"
    :stripe="stripe"
    :style="{ width: '100%', fontSize: '13px' }"
    @row-click="handleRowClick"
  >
    <el-table-column
      v-for="col in columns"
      :key="col.prop"
      :prop="col.prop"
      :label="col.label"
      :width="col.width"
      :min-width="col.minWidth"
      :align="col.align"
      :fixed="col.fixed"
    >
      <template #default="{ row }">
        <!-- 单元格插槽覆盖 -->
        <slot :name="`col-${col.prop}`" :row="row">
          <!-- badge 渲染 -->
          <template v-if="col.badge">
            <span class="badge" :class="col.badge(row).class">
              {{ col.badge(row).text }}
            </span>
          </template>
          <!-- 格式化函数 -->
          <template v-else-if="col.formatter">
            <span :style="col.ellipsis ? ellipsisStyle : {}">
              {{ col.formatter(row) }}
            </span>
          </template>
          <!-- 默认显示字段值 -->
          <template v-else>
            <span :style="col.ellipsis ? ellipsisStyle : {}">
              {{ row[col.prop] ?? '-' }}
            </span>
          </template>
        </slot>
      </template>
    </el-table-column>

    <!-- 操作列 -->
    <el-table-column
      v-if="showActions"
      :label="actionLabel"
      :width="actionWidth"
      fixed="right"
    >
      <template #default="{ row }">
        <slot name="action" :row="row" />
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import type { ColumnConfig } from './types'

/**
 * BaseTable 基础列表
 * @prop columns - 列配置数组
 * @prop data - 表格数据
 * @prop loading - 加载状态
 * @prop stripe - 斑马纹，默认 true
 * @prop showActions - 是否显示操作列
 * @prop actionWidth - 操作列宽度，默认 200
 * @prop actionLabel - 操作列标题，默认 '操作'
 * @prop rowClick - 行点击回调
 */
const props = withDefaults(defineProps<{
  columns: ColumnConfig[]
  data: any[]
  loading?: boolean
  stripe?: boolean
  showActions?: boolean
  actionWidth?: number
  actionLabel?: string
  rowClick?: (row: any) => void
}>(), {
  loading: false,
  stripe: true,
  showActions: false,
  actionWidth: 200,
  actionLabel: '操作',
})

/* 超长省略样式 */
const ellipsisStyle = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  display: 'block',
  maxWidth: '300px',
} as const

/** 行点击：透传给父组件回调 */
function handleRowClick(row: any) {
  props.rowClick?.(row)
}
</script>
