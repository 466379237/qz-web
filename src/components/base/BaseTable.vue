<!--
 * BaseTable 基础列表
 * 配置化表格：通过 columns 数组声明列，支持 formatter/badge 渲染
 * 支持操作列插槽 #action、单元格插槽 #col-${prop}
 * 内置分页：通过 total/page/pageSize 控制，默认每页 10 条
 * 内置多选列：通过 showSelection 控制，默认关闭
 * 内置列配置：通过 showColumnSettings 启用，支持显示/隐藏/拖拽排序
-->
<template>
  <div>
    <el-table
      ref="tableRef"
      :data="data"
      v-loading="loading"
      :empty-text="emptyText"
      :stripe="stripe"
      :style="{ width: '100%', fontSize: '13px' }"
      :row-key="rowKey"
      :tree-props="treeProps"
      :expand-row-keys="expandRowKeys"
      :row-class-name="rowClassName"
      @row-click="handleRowClick"
      @selection-change="handleSelectionChange"
      @sort-change="handleSortChange"
      @expand-change="handleExpandChange"
    >
      <!-- 自定义空态：页面可通过 #empty 插槽放操作按钮，默认回退 emptyText -->
      <template #empty>
        <slot name="empty">
          <span>{{ emptyText }}</span>
        </slot>
      </template>

      <!-- 多选列 -->
      <el-table-column
        v-if="showSelection"
        type="selection"
        width="40"
        :selectable="selectable"
      />

      <!-- 展开列：仅 showExpand 时渲染，展开内容由 #expand 插槽提供（如执行记录展开步骤明细） -->
      <el-table-column v-if="showExpand" type="expand" width="40">
        <template #default="{ row }">
          <slot name="expand" :row="row" />
        </template>
      </el-table-column>

      <!-- 序号列 -->
      <el-table-column v-if="showIndex" type="index" width="50" label="序号" align="center" />

      <el-table-column
        v-for="col in resolvedColumns"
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

    <!-- 分页 footer：左侧按钮区 + 右侧分页 -->
    <div v-if="showPagination && total !== undefined" class="base-table__footer">
      <div class="base-table__footer-left">
        <slot name="footer-left" />
        <!-- 内置列配置按钮 -->
        <el-button
          v-if="showColumnSettings"
          size="small"
          @click="columnSettingsVisible = true"
        >
          <el-icon><Setting /></el-icon>
          列设置
        </el-button>
      </div>
      <div class="base-table__footer-right">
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

    <!-- 列配置弹窗 -->
    <el-dialog
      v-model="columnSettingsVisible"
      title="列设置"
      width="360px"
      draggable
      @opened="initColumnSettingsSortable"
      @closed="destroyColumnSettingsSortable"
    >
      <div v-if="localColumnOptions.length" class="column-settings__list">
        <div
          v-for="col in localColumnOptions"
          :key="col.prop"
          class="column-settings__item"
          :data-prop="col.prop"
        >
          <el-icon class="drag-handle"><Rank /></el-icon>
          <el-checkbox
            v-model="col.checked"
            :disabled="visibleColumnCount === 1 && col.checked"
            @change="handleColumnSettingsChange"
          >
            {{ col.label }}
          </el-checkbox>
        </div>
        <el-divider style="margin: 4px 0;" />
        <el-button size="small" type="danger" link @click="handleResetColumnSettings">
          重置为默认
        </el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { Setting, Rank } from '@element-plus/icons-vue'
import type { TableInstance } from 'element-plus'
import Sortable from 'sortablejs'
import type { ColumnConfig } from './types'
import { useDictData, getDictLabelByValue } from '@/composables/useDataDict'

/** 表格实例引用，用于向父组件暴露清空选择等方法 */
const tableRef = ref<TableInstance | null>(null)

/** 暴露实例方法（向后兼容，不影响现有页面），供批量操作成功后清空勾选 */
defineExpose({
  clearSelection: () => tableRef.value?.clearSelection(),
})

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
 * @prop showSelection - 是否显示多选列，默认 false
 * @prop pageSizes - 每页条数切换选项，默认 [10, 20, 50, 100]
 * @prop selectable - 行是否可勾选，返回 false 禁用该行勾选
 * @prop selectionChange - 选择项变化回调
 * @prop showIndex - 是否显示序号列，默认 false
 * @prop showColumnSettings - 是否启用列配置功能（显示/隐藏/排序），默认 false
 * @prop columnSettingsStorageKey - 列配置 localStorage 存储 key
 * @prop showExpand - 是否显示展开列（展开内容由 #expand 插槽提供），默认 false
 * @prop expandRowKeys - 受控展开行 key 列表（树形行用）
 * @prop rowClassName - 行 class 回调（行高亮）
 * @slot empty - 自定义空态（默认展示 emptyText）
 * @slot expand - 展开行内容（仅在 showExpand 时生效）
 * @emit page-change - 分页切换事件
 * @emit size-change - 每页条数变化事件
 * @emit selection-change - 选择项变化事件
 * @emit sort-change - 排序变化事件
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
  showColumnSettings?: boolean
  columnSettingsStorageKey?: string
  /** 是否显示展开列（展开内容用 #expand 插槽），默认 false */
  showExpand?: boolean
  /** 空数据文案（默认「暂无数据」；页面可按筛选条件自定义） */
  emptyText?: string
  /** 树形行主键（字段名或取键函数，父子聚合列表用；不传则保持普通表格） */
  rowKey?: string | ((row: any) => string | number)
  /** 树形子节点字段映射（默认 { children: 'children' }） */
  treeProps?: { children?: string; hasChildren?: string }
  /** 受控展开行 key 列表（树形行用，便于翻页/刷新后记住展开状态） */
  expandRowKeys?: string[]
  /** 行 class 回调（如待办/监控行高亮；不传保持默认） */
  rowClassName?: (row: any) => string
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
  pageSizes: () => [10, 20, 50, 100],
  showIndex: false,
  showColumnSettings: false,
  columnSettingsStorageKey: 'base-table-columns-visibility',
  showExpand: false,
  emptyText: '暂无数据',
})

const emit = defineEmits<{
  'page-change': [page: number]
  'size-change': [size: number]
  'selection-change': [rows: any[]]
  'sort-change': [sort: { prop: string; order: string | null }]
  'expand-change': [row: any, expanded: boolean | any[]]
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

/** 树形行展开/收起（子行聚合不可用的页面不会触发） */
function handleExpandChange(row: any, expanded: boolean | any[]) {
  emit('expand-change', row, expanded)
}

/* ────────── 列配置功能 ────────── */

/** 列配置弹窗显隐 */
const columnSettingsVisible = ref(false)

/** 列选项列表（含 checked 状态），按显示顺序排列 */
interface ColumnOption {
  prop: string
  label: string
  checked: boolean
}

const localColumnOptions = ref<ColumnOption[]>([])

/** 可见列数量 */
const visibleColumnCount = computed(() => localColumnOptions.value.filter(c => c.checked).length)

/** 可见列配置（按 localColumnOptions 的顺序取可见列） */
const visibleColumns = computed(() => {
  return localColumnOptions.value
    .filter(c => c.checked)
    .map(c => props.columns.find(col => col.prop === c.prop))
    .filter(Boolean) as ColumnConfig[]
})

/** 最终渲染的列：启用列配置时使用 visibleColumns，否则使用原始 columns */
const resolvedColumns = computed(() => {
  if (props.showColumnSettings) {
    return visibleColumns.value
  }
  return props.columns
})

/** 初始化列配置（从 localStorage 恢复，新增列追加到末尾） */
function initColumnSettings() {
  const storageKey = props.columnSettingsStorageKey || 'base-table-columns-visibility'
  const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')

  if (saved && Array.isArray(saved)) {
    const savedProps = saved.map((s: { prop: string }) => s.prop)
    const newProps = props.columns
      .filter(c => !savedProps.includes(c.prop))
      .map(c => c.prop)
    const mergedProps = [...savedProps, ...newProps]
    localColumnOptions.value = mergedProps
      .map((prop: string) => {
        const savedItem = saved.find((s: { prop: string }) => s.prop === prop)
        const colDef = props.columns.find(c => c.prop === prop)
        return {
          prop,
          label: colDef?.label || prop,
          checked: savedItem ? savedItem.checked : true,
        }
      })
      .filter(Boolean) as ColumnOption[]
  } else {
    localColumnOptions.value = props.columns.map(col => ({
      prop: col.prop,
      label: col.label,
      checked: true,
    }))
  }
}

/** 保存列配置到 localStorage */
function saveColumnSettings() {
  const storageKey = props.columnSettingsStorageKey || 'base-table-columns-visibility'
  const config = localColumnOptions.value.map(c => ({
    prop: c.prop,
    checked: c.checked,
  }))
  localStorage.setItem(storageKey, JSON.stringify(config))
}

/** 列选择变更：保存到 localStorage */
function handleColumnSettingsChange() {
  saveColumnSettings()
}

/** 重置列显示为默认（全部可见，恢复默认顺序） */
function handleResetColumnSettings() {
  const storageKey = props.columnSettingsStorageKey || 'base-table-columns-visibility'
  localStorage.removeItem(storageKey)
  localColumnOptions.value = props.columns.map(col => ({
    prop: col.prop,
    label: col.label,
    checked: true,
  }))
}

/* ────────── Sortable 拖拽排序 ────────── */

let sortableInstance: Sortable | null = null

/** 初始化 Sortable（弹窗打开时调用） */
function initColumnSettingsSortable() {
  const listEl = document.querySelector('.column-settings__list') as HTMLElement | null
  if (!listEl || sortableInstance) return
  sortableInstance = Sortable.create(listEl, {
    animation: 200,
    handle: '.drag-handle',
    ghostClass: 'sortable-ghost',
    onEnd: () => {
      const items = listEl.querySelectorAll('[data-prop]')
      const newOrder = Array.from(items).map(el => el.getAttribute('data-prop'))
      localColumnOptions.value = newOrder
        .map(prop => localColumnOptions.value.find(c => c.prop === prop))
        .filter(Boolean) as ColumnOption[]
      saveColumnSettings()
    },
  })
}

/** 销毁 Sortable 实例（弹窗关闭时调用） */
function destroyColumnSettingsSortable() {
  if (sortableInstance) {
    sortableInstance.destroy()
    sortableInstance = null
  }
}

/** 组件卸载时清理拖拽实例 */
onUnmounted(() => {
  destroyColumnSettingsSortable()
})

/** 当 columns prop 变化时，重新初始化列配置 */
watch(() => props.columns, () => {
  if (props.showColumnSettings) {
    initColumnSettings()
  }
}, { immediate: true })
</script>

<style scoped>
.base-table__footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.base-table__footer-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.base-table__footer-right {
  display: flex;
  align-items: center;
}

.column-settings__list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 400px;
  overflow-y: auto;
}

.column-settings__item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 0;
}

.drag-handle {
  cursor: grab;
  color: var(--text-tertiary);
}
</style>