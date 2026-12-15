<!--
 * BaseForm 基础表单
 * 配置化表单：通过 fields 数组声明字段，支持插槽覆盖
 * 支持类型：input / select / date / dateRange / number / textarea / switch / dictPicker / tagsSelect
-->
<template>
  <el-form
    ref="formRef"
    :model="model"
    :rules="rules"
    :label-width="labelWidth"
    :size="size"
  >
    <div class="base-form-row" :style="{ '--base-form-columns': props.columns }">
      <!-- 注意：v-if 不能与 v-for 同元素（Vue3 中 v-if 优先级更高，field 会未定义），
           故用 template v-for 包裹、内部 div 单独 v-if 控制显隐 -->
      <template v-for="field in fields" :key="field.prop">
      <div
        v-if="field.visible !== false"
        class="base-form-col"
        :style="field.span ? { gridColumn: `span ${field.span}` } : {}"
      >
          <el-form-item
            :prop="field.propKey || field.prop"
          >
            <!-- label 插槽：字段配置了 tooltip 时悬停字段名弹提示（作用/限制说明），否则原样渲染 -->
            <template #label>
              <el-tooltip
                v-if="field.tooltip"
                :content="field.tooltip"
                placement="top"
                effect="dark"
                :trigger="field.tooltipIcon ? ['hover', 'focus'] : 'hover'"
                :popper-style="field.tooltipMaxWidth ? { maxWidth: field.tooltipMaxWidth } : undefined"
              >
                <!-- 富文本说明插槽：未提供时回退纯文本，避免影响其他指标和表单 -->
                <template #content>
                  <slot :name="`tooltip-content-${field.prop}`" :field="field">
                    {{ field.tooltip }}
                  </slot>
                </template>
                <span
                  class="base-form-label-tip"
                  :tabindex="field.tooltipIcon ? 0 : undefined"
                >
                  {{ field.label }}
                  <el-icon v-if="field.tooltipIcon" class="base-form-label-help" aria-hidden="true">
                    <QuestionFilled />
                  </el-icon>
                </span>
              </el-tooltip>
              <span v-else>{{ field.label }}</span>
            </template>
            <!-- 字段插槽覆盖 -->
            <slot :name="`field-${field.prop}`" :field="field" :model="model">
              <!-- input -->
              <el-input
                v-if="field.type === 'input'"
                v-model="model[field.prop]"
                :placeholder="field.placeholder"
                :style="field.width ? { width: field.width } : { width: '100%' }"
                :disabled="field.disabled"
              />
              <!-- select - 数据字典选项 -->
              <DictSelect
                v-else-if="field.type === 'select' && field.dictKey"
                v-model="model[field.prop]"
                :dict-key="field.dictKey"
                :group-map="field.optionGroups"
                :placeholder="field.placeholder || '请选择'"
                :clearable="field.clearable"
                :disabled="field.disabled"
                :width="field.width"
              />
              <!-- select - 普通选项 -->
              <el-select
                v-else-if="field.type === 'select'"
                v-model="model[field.prop]"
                :placeholder="field.placeholder || '请选择'"
                :clearable="field.clearable"
                :disabled="field.disabled"
                :style="field.width ? { width: field.width } : { width: '100%' }"
              >
                <el-option
                  v-for="opt in field.options"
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
                :disabled="field.disabled"
                :style="field.width ? { width: field.width } : { width: '100%' }"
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
                :disabled="field.disabled"
                :style="field.width ? { width: field.width } : { width: '100%' }"
              />
              <!-- number -->
              <el-input-number
                v-else-if="field.type === 'number'"
                v-model="model[field.prop]"
                :min="field.min"
                :max="field.max"
                :precision="field.precision"
                :step="field.step"
                :disabled="field.disabled"
                @blur="field.onBlur"
                :style="field.width ? { width: field.width } : { width: '100%' }"
              />
              <!-- textarea -->
              <el-input
                v-else-if="field.type === 'textarea'"
                v-model="model[field.prop]"
                type="textarea"
                :rows="field.rows || 2"
                :placeholder="field.placeholder"
                :disabled="field.disabled"
              />
              <!-- switch -->
              <el-switch
                v-else-if="field.type === 'switch'"
                v-model="model[field.prop]"
                :disabled="field.disabled"
              />
              <!-- display（纯文本展示） -->
              <span v-else-if="field.type === 'display'" class="base-form-display-text">
                {{ model[field.prop] ?? '-' }}
              </span>
              <!-- dictPicker - 数据字典查询弹出框 -->
              <DictPickerInput
                v-else-if="field.type === 'dictPicker' && field.dictKey"
                v-model="model[field.prop]"
                :dict-key="field.dictKey"
                :multiple="field.multiple"
                :placeholder="field.placeholder || '请选择'"
                :clearable="field.clearable"
                :disabled="field.disabled"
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
                :clearable="field.clearable"
                :disabled="field.disabled"
                :style="field.width ? { width: field.width } : { width: '100%' }"
              >
                <el-option
                  v-for="opt in field.options || []"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>
            </slot>
          </el-form-item>
        </div>
      </template>
    </div>
  </el-form>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { QuestionFilled } from '@element-plus/icons-vue'
import type { FieldConfig } from './types'
import DictSelect from './DictSelect.vue'
import DictPickerInput from './DictPickerInput.vue'

/**
 * BaseForm 基础表单
 * @prop fields - 字段配置数组
 * @prop model - 表单数据（双向绑定，父组件需保持响应式）
 * @prop rules - 校验规则
 * @prop labelWidth - 标签宽度，默认 '100px'
 * @prop columns - 每行列数，默认 4
 * @prop size - 表单尺寸
 */
const props = withDefaults(defineProps<{
  fields: FieldConfig[]
  model: Record<string, any>
  rules?: FormRules
  labelWidth?: string
  columns?: number
  size?: 'small' | 'default' | 'large'
}>(), {
  columns: 4,
})

/** 按 columns 分组 fields，每行一组 */
const fieldRows = computed(() => {
  const rows: FieldConfig[][] = []
  const cols = props.columns || 4
  for (let i = 0; i < props.fields.length; i += cols) {
    rows.push(props.fields.slice(i, i + cols))
  }
  return rows
})

const formRef = ref<FormInstance>()

/** 校验表单 */
function validate() {
  return formRef.value?.validate()
}

/** 重置校验状态 */
function resetFields() {
  formRef.value?.resetFields()
}

/** 清除校验状态 */
function clearValidate() {
  formRef.value?.clearValidate()
}

defineExpose({ validate, resetFields, clearValidate, formRef })
</script>

<style scoped>
.base-form-row {
  display: grid;
  grid-template-columns: repeat(var(--base-form-columns, 4), 1fr);
  gap: 0 20px;
}

.base-form-col {
  min-width: 0;
}

/* 带 tooltip 的字段名：悬停可查看说明，help 光标暗示可悬停 */
.base-form-label-tip {
  cursor: help;
}

/* 可选问号：只在字段显式配置 tooltipIcon 时出现，避免改变普通字段标签布局 */
.base-form-label-help {
  margin-left: 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  vertical-align: -2px;
}

.base-form-display-text {
  display: inline-block;
  padding: 4px 0;
  font-size: 14px;
  color: var(--text-primary, var(--text-primary));
  line-height: 1.5;
}
</style>
