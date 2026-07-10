<!--
 * EditStockPoolDialog 股池编辑弹窗
 * 使用 EditDialog 编辑弹窗模版，仅编辑元数据字段
-->
<template>
  <EditDialog
    :model-value="modelValue"
    :is-edit="isEdit"
    edit-title="编辑股池"
    create-title="新增股池"
    width="500px"
    :fields="fields"
    :model="form"
    :rules="rules"
    :submitting="submitting"
    label-width="100px"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="handleConfirm"
  />
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormRules } from 'element-plus'
import { EditDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import type { StockPoolItem, StockPoolDto } from '@/types'

const props = defineProps<{
  modelValue: boolean
  record?: StockPoolItem | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: StockPoolDto]
}>()

const isEdit = ref(false)
const submitting = ref(false)

/* 表单数据 */
const form = reactive({
  stockCode: '',
  stockName: '',
  warningLine: undefined as number | undefined,
  withdrawalLine: undefined as number | undefined,
  stockStatus: '持有' as string,
  industry: '',
  note: '',
})

/**
 * 字段配置
 */
const fields: FieldConfig[] = [
  { prop: 'stockCode', label: '证券代码', type: 'input', placeholder: '6位股票代码' },
  { prop: 'stockName', label: '证券名称', type: 'input', placeholder: '股票名称' },
  { prop: 'warningLine', label: '警戒线(%)', type: 'number', min: 0, precision: 2, step: 0.5 },
  { prop: 'withdrawalLine', label: '撤离线(%)', type: 'number', min: 0, precision: 2, step: 0.5 },
  {
    prop: 'stockStatus', label: '持股状态', type: 'select',
    options: [
      { label: '持有', value: '持有' },
      { label: '试探', value: '试探' },
      { label: '稳定', value: '稳定' },
      { label: '紧急', value: '紧急' },
      { label: '撤离', value: '撤离' },
    ],
  },
  { prop: 'industry', label: '行业', type: 'input', placeholder: '所属行业' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '备注信息' },
]

/* 校验规则 */
const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入证券代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入证券名称', trigger: 'blur' }],
}

/* 监听弹窗显示：同步表单数据 */
watch(() => props.modelValue, (v) => {
  if (v) {
    isEdit.value = !!props.record
    if (props.record) {
      form.stockCode = props.record.stockCode
      form.stockName = props.record.stockName
      form.warningLine = props.record.warningLine
      form.withdrawalLine = props.record.withdrawalLine
      form.stockStatus = props.record.stockStatus || '持有'
      form.industry = props.record.industry || ''
      form.note = props.record.note || ''
    } else {
      form.stockCode = ''
      form.stockName = ''
      form.warningLine = undefined
      form.withdrawalLine = undefined
      form.stockStatus = '持有'
      form.industry = ''
      form.note = ''
    }
  }
})

function handleConfirm(data: Record<string, any>) {
  emit('confirm', {
    stockCode: String(data.stockCode || '').padStart(6, '0'),
    stockName: data.stockName,
    warningLine: data.warningLine > 0 ? data.warningLine : undefined,
    withdrawalLine: data.withdrawalLine > 0 ? data.withdrawalLine : undefined,
    stockStatus: data.stockStatus || '持有',
    industry: data.industry || undefined,
    note: data.note || undefined,
  } as StockPoolDto)
}
</script>
