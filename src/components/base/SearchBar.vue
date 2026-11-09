<!--
 * SearchBar 查询栏
 * 配置化查询栏：通过 fields 数组声明筛选项，内置查询/重置按钮
 * 支持右侧操作区插槽 #extra（如新增按钮）
-->
<template>
  <el-card shadow="never" style="margin-bottom: 8px;">
    <el-form :model="model" inline size="small" @submit.prevent="$emit('search')">
      <!-- 筛选字段 -->
      <el-form-item
        v-for="field in fields"
        :key="field.prop"
        :label="field.label"
      >
        <slot :name="`field-${field.prop}`" :field="field" :model="model">
          <!-- input -->
          <el-input
            v-if="field.type === 'input'"
            v-model="model[field.prop]"
            :placeholder="field.placeholder"
            :style="field.width ? { width: field.width } : {}"
          />
          <!-- select - 数据字典选项 -->
          <DictSelect
            v-else-if="field.type === 'select' && field.dictKey"
            v-model="model[field.prop]"
            :dict-key="field.dictKey"
            :placeholder="field.placeholder || '全部'"
            :clearable="field.clearable !== false"
            :width="field.width"
          />
          <!-- select - 普通选项 -->
          <el-select
            v-else-if="field.type === 'select'"
            v-model="model[field.prop]"
            :placeholder="field.placeholder || '全部'"
            :clearable="field.clearable !== false"
            :style="field.width ? { width: field.width } : {}"
          >
            <el-option
              v-for="opt in field.options"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
          <!-- dictPicker - 数据字典查询弹出框（支持多选） -->
          <DictPickerInput
            v-else-if="field.type === 'dictPicker' && field.dictKey"
            v-model="model[field.prop]"
            :dict-key="field.dictKey"
            :multiple="field.multiple"
            :placeholder="field.placeholder || '全部'"
            :clearable="field.clearable !== false"
            :width="field.width"
          />
          <!-- tagsSelect - 多选标签（可自由创建，如板块） -->
          <el-select
            v-else-if="field.type === 'tagsSelect'"
            v-model="model[field.prop]"
            multiple
            filterable
            allow-create
            default-first-option
            collapse-tags
            collapse-tags-tooltip
            :placeholder="field.placeholder || '选择或输入（可多选）'"
            :clearable="field.clearable !== false"
            :style="field.width ? { width: field.width } : {}"
          >
            <el-option
              v-for="opt in field.options || []"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
          <!-- date -->
          <el-date-picker
            v-else-if="field.type === 'date'"
            v-model="model[field.prop]"
            type="date"
            :placeholder="field.placeholder || '选择日期'"
            :value-format="field.valueFormat || 'YYYY-MM-DD'"
            :style="field.width ? { width: field.width } : {}"
          />
          <!-- dateRange -->
          <el-date-picker
            v-else-if="field.type === 'dateRange'"
            v-model="model[field.prop]"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            :value-format="field.valueFormat || 'YYYY-MM-DD'"
            :style="field.width ? { width: field.width } : {}"
          />
          <!-- number -->
          <el-input-number
            v-else-if="field.type === 'number'"
            v-model="model[field.prop]"
            :min="field.min"
            :max="field.max"
            :style="field.width ? { width: field.width } : {}"
          />
        </slot>
      </el-form-item>

      <!-- 查询/重置按钮 -->
      <el-form-item v-if="showSearch || showReset">
        <div class="search-bar__actions">
          <el-button v-if="showSearch" type="primary" @click="$emit('search')">查询</el-button>
          <el-button v-if="showReset" @click="$emit('reset')">重置</el-button>
        </div>
      </el-form-item>

      <!-- 右侧操作区 -->
      <el-form-item v-if="$slots.extra" class="search-bar__extra">
        <div class="search-bar__actions">
          <slot name="extra" />
        </div>
      </el-form-item>
    </el-form>

    <!-- 底部额外内容插槽（如统计概览） -->
    <slot name="bottom" />
  </el-card>
</template>

<script setup lang="ts">
import type { FieldConfig } from './types'
import DictSelect from './DictSelect.vue'
import DictPickerInput from './DictPickerInput.vue'

/**
 * SearchBar 查询栏
 * @prop fields - 筛选字段配置
 * @prop model - 筛选数据（双向绑定）
 * @prop showSearch - 显示查询按钮，默认 true
 * @prop showReset - 显示重置按钮，默认 true
 * @emit search - 点击查询
 * @emit reset - 点击重置
 */
withDefaults(defineProps<{
  fields: FieldConfig[]
  model: Record<string, any>
  showSearch?: boolean
  showReset?: boolean
}>(), {
  showSearch: true,
  showReset: true,
})

defineEmits<{
  search: []
  reset: []
}>()
</script>

<style scoped>
/*
 * 按钮组统一 8px 间距（布局级留白标准）。
 * 为什么用容器 gap 而不靠 EP 默认外边距：右侧操作按钮常被 el-tooltip 包成 <span>，
 * 相邻兄弟选择器失效会贴在一起；容器 gap 对「直连按钮」和「被包裹按钮」都生效。
 */
.search-bar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-bar__extra {
  margin-left: auto;
}

/* 直连按钮的间距交给 gap，覆盖 EP 默认的 12px，避免叠加成双层间距 */
.search-bar__actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
</style>
