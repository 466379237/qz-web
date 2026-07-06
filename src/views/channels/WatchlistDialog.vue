<!--
 * WatchlistDialog 关注添加弹窗
 * 使用 EditDialog + BaseForm 替换 el-dialog + el-form
 * sourceChannel 字段根据来源类型动态显示
-->
<template>
  <EditDialog
    :model-value="modelValue"
    title="添加关注股票"
    width="450px"
    :fields="fields"
    :model="form"
    :rules="rules"
    :submitting="submitting"
    label-width="90px"
    submit-text="添加"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="handleConfirm"
  >
    <!-- 股票代码：保留 maxlength=6 输入限制 -->
    <template #field-stockCode="{ model }">
      <el-input v-model="model.stockCode" placeholder="6位股票代码" maxlength="6" />
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import type { FormRules } from 'element-plus'
import { EditDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import type { WatchlistItem } from '@/types'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: Partial<WatchlistItem>]
}>()

const submitting = ref(false)

/* 表单数据 */
const form = reactive({
  stockCode: '',
  stockName: '',
  source: 'MANUAL' as 'MANUAL' | 'SIGNAL',
  sourceChannel: '',
  note: '',
})

/**
 * 字段配置：通过 FieldConfig 声明表单字段
 * sourceChannel 字段仅在来源为 SIGNAL 时动态显示
 * stockCode 通过插槽自定义控件（保留 maxlength）
 */
const fields = computed<FieldConfig[]>(() => {
  const list: FieldConfig[] = [
    { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '6位股票代码' },
    { prop: 'stockName', label: '股票名称', type: 'input', placeholder: '股票名称' },
    {
      prop: 'source', label: '来源', type: 'select',
      options: [
        { label: '手动添加', value: 'MANUAL' },
        { label: '信号推荐', value: 'SIGNAL' },
      ],
    },
  ]
  // 信号推荐时显示来源频道字段
  if (form.source === 'SIGNAL') {
    list.push({ prop: 'sourceChannel', label: '来源频道', type: 'input', placeholder: '来源频道名称' })
  }
  list.push({ prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '关注备注' })
  return list
})

/* 校验规则 */
const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
}

/* 监听弹窗显示：打开时重置表单 */
watch(() => props.modelValue, (v) => {
  if (v) {
    form.stockCode = ''
    form.stockName = ''
    form.source = 'MANUAL'
    form.sourceChannel = ''
    form.note = ''
  }
})

/**
 * 提交确认：EditDialog 校验通过后回调
 * 对数据做转换后 emit 给父组件，保持与原逻辑一致
 */
function handleConfirm(data: Record<string, any>) {
  submitting.value = true
  try {
    emit('confirm', {
      stockCode: String(data.stockCode || '').padStart(6, '0'),
      stockName: data.stockName,
      source: data.source,
      sourceChannel: data.sourceChannel || undefined,
      note: data.note || undefined,
    })
  } finally {
    submitting.value = false
  }
}
</script>
