<!--
 * EditDialog 编辑弹窗模版
 * 基于 el-dialog + BaseForm 的编辑弹窗
 * 支持新建/编辑模式，标题自动切换
-->
<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    :width="width"
    :draggable="true"
    :resizable="true"
    @close="handleClose"
  >
    <!-- 完全自定义表单 -->
    <slot name="form" :model="model" :submitting="submitting">
      <BaseForm
        ref="formRef"
        :fields="fields"
        :model="model"
        :rules="rules"
        :label-width="labelWidth"
        :columns="columns"
        :size="size"
      >
        <!-- 透传字段插槽 -->
        <template
          v-for="field in fields"
            #[`field-${field.prop}`]="slotProps"
          :key="field.prop"
        >
          <slot :name="`field-${field.prop}`" v-bind="slotProps" />
        </template>
      </BaseForm>
    </slot>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <slot name="footer-extra" />
      <el-button type="primary" :loading="submitting" @click="handleSubmit">
        {{ submitText }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { FormRules } from 'element-plus'
import BaseForm from './BaseForm.vue'
import type { FieldConfig } from './types'

/**
 * EditDialog 编辑弹窗模版
 * @prop modelValue - 是否显示（v-model）
 * @prop title - 弹窗标题（当未提供 editTitle/createTitle 时使用）
 * @prop isEdit - 是否编辑模式
 * @prop editTitle - 编辑模式标题
 * @prop createTitle - 新建模式标题
 * @prop width - 弹窗宽度，默认 '500px'
 * @prop fields - 字段配置
 * @prop model - 表单数据（双向绑定）
 * @prop rules - 校验规则
 * @prop submitting - 提交中状态
 * @prop labelWidth - 标签宽度，默认 '100px'
 * @prop submitText - 提交按钮文案，默认 '保存'
 * @emit update:modelValue - 显示状态变化
 * @emit confirm - 提交（已通过校验）
 * @emit close - 关闭
 */
const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  isEdit?: boolean
  editTitle?: string
  createTitle?: string
  width?: string
  fields?: FieldConfig[]
  model?: Record<string, any>
  rules?: FormRules
  submitting?: boolean
  labelWidth?: string
  size?: 'small' | 'default' | 'large'
  submitText?: string
  /** 每行列数，默认 4（透传给 BaseForm） */
  columns?: number
}>(), {
  width: '500px',
  labelWidth: '100px',
  submitText: '保存',
  fields: () => [],
  model: () => ({}),
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: Record<string, any>]
  close: []
}>()

const visible = ref(false)
const formRef = ref<InstanceType<typeof BaseForm>>()

/* 弹窗标题：优先使用 editTitle/createTitle，其次 title */
const dialogTitle = computed(() => {
  if (props.isEdit) return props.editTitle || props.title || '编辑'
  return props.createTitle || props.title || '新建'
})

watch(() => props.modelValue, (v) => {
  visible.value = v
})

watch(visible, (v) => {
  emit('update:modelValue', v)
})

/** 提交：校验通过后 emit confirm */
async function handleSubmit() {
  const formRefVal = formRef.value
  if (formRefVal) {
    // 有 BaseForm 时执行校验
    const valid = await (formRefVal as any).validate?.().catch(() => false)
    if (!valid) return
  }
  // 无 BaseForm 时（自定义表单 slot）跳过校验，由父组件自行处理
  emit('confirm', { ...props.model })
}

function handleClose() {
  emit('close')
  emit('update:modelValue', false)
}
</script>
