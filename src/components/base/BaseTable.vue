<!--
 * BaseTable 基础列表
 * 配置化表格：通过 columns 数组声明列，支持 formatter/badge 渲染
 * 支持操作列插槽 #action、单元格插槽 #col-${prop}
 * 内置分页：通过 total/page/pageSize 控制，默认每页 10 条
 * 内置多选列：通过 showSelection 控制，默认开启
-->
<template>
  <div>
    <el-table
      :data="data"
      v-loading="loading"
      :stripe="stripe"
      :style="{ width: '100%', fontSize: '13px' }"
      @row-click="handleRowClick"
      @selection-change="handleSelectionChange"
      @sort-change="handleSortChange"
    >
      <!-- 多选列 -->
      <el-table-column
        v-if="showSelection"
        type="selection"
        width="40"
        :selectable="selectable"
      />

      <!-- 序号列 -->
      <el-table-column v-if="showIndex" type="index" width="50" label="序号" align="center" />

      <el-table-column
        v-for="col in columns"
        :key="col.prop"
        :prop="col.prop"
        :label="col.label"
        :width="fixedMode ? col.width : undefined"
        :min-width="fixedMode ? col.minWidth : (col.width ?? col.minWidth)"
        :align="col.align"
        :fixed="col.fixed"
        :sortable="col.sortable"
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
            <!-- 数据字典渲染 -->
            <template v-else-if="col.dictKey">
              <span :style="col.ellipsis ? ellipsisStyle : {}">
                {{ getDictLabel(col, row) }}
              </span>
            </template>
            <!-- 默认显示字段值 -->
            <template v-else>
              <span :style="col.ellipsis ? ellipsisStyle : {}">
                {{ row[col.prop] ?? '---' }}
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

    <!-- 分页 footer -->
    <div v-if="showPagination && total !== undefined" class="base-table__footer">
      <slot name="footer-prepend" />
      <el-pagination
        :current-page="page ?? 1"
        :page-size="pageSize ?? 10"
        :total="total"
        :page-sizes="pageSizes"
        layout="total, sizes, prev, pager, next"
        small
        @current-change="(p: number) => $emit('page-change', p)"
        @size-change="(s: number) => $emit('size-change', s)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ColumnConfig } from './types'
import { useDictData, getDictLabelByValue } from '@/composables/useDataDict'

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
 * @prop fixedMode - 固定列宽模式，开启后 width 强制为绝对值（默认 false，width 作为最小宽度自适应）
 * @prop showPagination - 是否显示分页，默认 true
 * @prop total - 总条数（分页）
 * @prop page - 当前页（分页）
 * @prop pageSize - 每页条数（分页），默认 10
 * @prop showSelection - 是否显示多选列，默认 true
 * @prop pageSizes - 每页条数切换选项，默认 [10, 20, 50, 100] 
 * @prop selectable - 行是否可勾选，返回 false 禁用该行勾选
 * @prop selectionChange - 选择项变化回调
 * @emit page-change - 分页切换事件
 * @emit size-change - 每页条数变化事件
 * @emit selection-change - 选择项变化事件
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
  fixedMode?: boolean
  showPagination?: boolean
  total?: number
  page?: number
  pageSize?: number
  showSelection?: boolean
  pageSizes?: number[]
  selectable?: (row: any) => boolean
  selectionChange?: (rows: any[]) => void
  showIndex?: boolean
}>(), {
  loading: false,
  stripe: true,
  showActions: false,
  actionWidth: 200,
  actionLabel: '操作',
  fixedMode: false,
  showPagination: true,
  pageSize: 10,
  showSelection: false,
  pageSizes: () => [10,20, 50, 100],
  showIndex: false,
})

const emit = defineEmits<{
  'page-change': [page: number]
  'size-change': [size: number]
  'selection-change': [rows: any[]]
  'sort-change': [sort: { prop: string; order: string | null }]
}>()

/**
 * 收集列中所有去重的 dictKey，用于批量加载字典数据
 */
const dictKeys = computed(() => {
  return props.columns.map(c => c.dictKey).filter(Boolean) as string[]
})

const { dataMap } = useDictData(dictKeys.value)

/**
 * 根据列配置和行数据获取字典标签
 */
function getDictLabel(col: ColumnConfig, row: any): string {
  const opts = dataMap.value.get(col.dictKey!)
  return opts ? getDictLabelByValue(opts, row[col.prop]) : (row[col.prop] ?? '---')
}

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

/** 选择项变化 */
function handleSelectionChange(rows: any[]) {
  props.selectionChange?.(rows)
  emit('selection-change', rows)
}

/** 排序变化 */
function handleSortChange(sort: { prop: string; order: string | null }) {
  emit('sort-change', sort)
}
</script>

<style scoped>
.base-table__footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
