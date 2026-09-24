<!--
 * TradeFormDialog 交易流水编辑弹窗
 * 使用 EditDialog 编辑弹窗模版
-->
<template>
  <EditDialog
    v-model="visible"
    :is-edit="isEdit"
    :edit-title="'编辑交易'"
    :create-title="'新建交易'"
    :fields="fields"
    :model="form"
    :rules="rules"
    :submitting="submitting"
    label-width="90px"
    @confirm="handleSubmit"
  />
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import type { FormRules } from 'element-plus'
import type { TradeItem, TradeDto } from '@/types'
import { EditDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import { getPriceDigits } from '@/utils/format'

const props = defineProps<{
  modelValue: boolean
  trade?: TradeItem | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: TradeDto]
}>()

const visible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)

/* 表单默认值 */
const form = reactive({
  stockCode: '',
  direction: 'BUY' as 'BUY' | 'SELL',
  quantity: 100,
  price: 0,
  tradeDate: new Date().toISOString().slice(0, 10),
  note: '',
})

/* 字段配置（价格字段精度随录入的证券代码类型变化：股票 2 位 / ETF·转债 3 位） */
const fields = computed<FieldConfig[]>(() => [
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '6位股票代码' },
  { prop: 'direction', label: '方向', type: 'select', dictKey: 'trade_direction' },
  { prop: 'quantity', label: '数量', type: 'number', min: 1, step: 100 },
  { prop: 'price', label: '价格', type: 'number', min: 0, precision: getPriceDigits(form.stockCode), step: 0.01 },
  { prop: 'tradeDate', label: '交易日期', type: 'date', valueFormat: 'YYYY-MM-DD' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2 },
])

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    isEdit.value = !!props.trade
    if (props.trade) {
      form.stockCode = props.trade.stockCode
      form.direction = props.trade.direction
      form.quantity = props.trade.quantity
      form.price = props.trade.price
      form.tradeDate = props.trade.tradeDate.slice(0, 10)
      form.note = props.trade.note || ''
    } else {
      form.stockCode = ''
      form.direction = 'BUY'
      form.quantity = 100
      form.price = 0
      form.tradeDate = new Date().toISOString().slice(0, 10)
      form.note = ''
    }
  }
})

watch(visible, (v) => emit('update:modelValue', v))

const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  direction: [{ required: true, message: '请选择方向', trigger: 'change' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }],
  price: [{ required: true, message: '请输入价格', trigger: 'blur' }],
  tradeDate: [{ required: true, message: '请选择交易日期', trigger: 'change' }],
}

function handleSubmit() {
  submitting.value = true
  try {
    emit('confirm', {
      stockCode: form.stockCode.padStart(6, '0'),
      direction: form.direction,
      quantity: form.quantity,
      price: form.price,
      tradeDate: form.tradeDate,
      note: form.note || undefined,
    })
  } finally {
    submitting.value = false
  }
}
</script>
