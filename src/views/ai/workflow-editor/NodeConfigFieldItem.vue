<!--
  节点配置里的单个字段（基础区 / 高级区共用）
  - 渲染方式只按后端白名单字段的 kind 决定：text / number / textarea / json / tags / select
  - 不在子组件里直接改 props，统一 emit change 由抽屉写回 form，避免隐式修改父状态
-->
<template>
  <el-form-item :label="field.label">
    <div class="wf-field">
      <el-input-number
        v-if="field.kind === 'number'"
        :model-value="numberValue"
        :min="field.min"
        :max="field.max"
        :controls="false"
        class="wf-field__control"
        @update:model-value="(value: any) => emitChange(value)"
      />
      <el-select
        v-else-if="field.kind === 'tags'"
        :model-value="tagsValue"
        multiple
        filterable
        allow-create
        default-first-option
        :placeholder="field.placeholder"
        class="wf-field__control"
        @update:model-value="(value: any) => emitChange(value)"
      />
      <el-select
        v-else-if="field.kind === 'select'"
        :model-value="selectValue"
        filterable
        clearable
        :placeholder="field.placeholder"
        class="wf-field__control"
        @update:model-value="(value: any) => emitChange(value)"
      >
        <el-option
          v-for="option in field.options ?? []"
          :key="String(option.value)"
          :label="option.label"
          :value="option.value"
          :disabled="option.disabled"
        />
      </el-select>
      <el-input
        v-else-if="field.kind === 'textarea'"
        :model-value="textValue"
        type="textarea"
        :rows="3"
        :placeholder="field.placeholder"
        @update:model-value="(value: any) => emitChange(value)"
      />
      <el-input
        v-else-if="field.kind === 'json'"
        :model-value="jsonValue"
        type="textarea"
        :rows="5"
        :placeholder="field.placeholder || 'JSON 对象（键值对）'"
        spellcheck="false"
        @update:model-value="(value: any) => emitChange(value, true)"
      />
      <el-input
        v-else
        :model-value="textValue"
        :placeholder="field.placeholder"
        @update:model-value="(value: any) => emitChange(value)"
      />
    </div>
  </el-form-item>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowNodeConfigFieldItem' })

import { computed } from 'vue'
import type { ConfigField } from './useNodeConfigForm'

const props = defineProps<{
  field: ConfigField
  /** 抽屉的响应式表单：config 存值，jsonText 存 JSON 字段的文本态 */
  form: { config: Record<string, any>; jsonText: Record<string, string> }
}>()

const emit = defineEmits<{
  (e: 'change', payload: { key: string; value: any; json?: boolean }): void
}>()

/** 数字框：null/'' 统一成 undefined，避免 Element Plus 把空串渲染成 0 */
const numberValue = computed(() => {
  const value = props.form.config[props.field.key]
  return value === '' || value === null || value === undefined ? undefined : Number(value)
})

const textValue = computed(() => {
  const value = props.form.config[props.field.key]
  return value === null || value === undefined ? '' : String(value)
})

const selectValue = computed(() => props.form.config[props.field.key] ?? '')

/** tags 必须给数组，历史定义里可能存成标量 */
const tagsValue = computed<any[]>(() => {
  const value = props.form.config[props.field.key]
  return Array.isArray(value) ? value : []
})

const jsonValue = computed(() => props.form.jsonText[props.field.key] ?? '')

function emitChange(value: any, json = false) {
  emit('change', { key: props.field.key, value, json })
}
</script>

<style scoped>
.wf-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}
.wf-field__control {
  width: 100%;
}
</style>
