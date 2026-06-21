<!--
 * TradeFormDialog 交易创建/编辑弹窗
-->
<template>
  <el-dialog v-model="visible" :title="isEdit ? '编辑交易' : '新增交易'" width="500px" @close="handleClose">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="80px" size="default">
      <el-form-item label="股票代码" prop="stockCode">
        <el-input v-model="form.stockCode" placeholder="6位股票代码" maxlength="6" />
      </el-form-item>
      <el-form-item label="股票名称" prop="stockName">
        <el-input v-model="form.stockName" placeholder="股票名称" />
      </el-form-item>
      <el-form-item label="方向" prop="direction">
        <el-select v-model="form.direction" style="width: 100%;">
          <el-option label="买入" value="BUY" />
          <el-option label="卖出" value="SELL" />
        </el-select>
      </el-form-item>
      <el-form-item label="数量" prop="quantity">
        <el-input-number v-model="form.quantity" :min="1" :max="999999" style="width: 100%;" />
      </el-form-item>
      <el-form-item label="价格" prop="price">
        <el-input-number v-model="form.price" :min="0.001" :max="99999.999" :precision="3" :step="0.01" style="width: 100%;" />
      </el-form-item>
      <el-form-item label="交易日期" prop="tradeDate">
        <el-date-picker v-model="form.tradeDate" type="date" value-format="YYYY-MM-DD" style="width: 100%;" />
      </el-form-item>
      <el-form-item label="备注" prop="note">
        <el-input v-model="form.note" type="textarea" :rows="2" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确认</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { TradeItem, TradeDto } from '@/types'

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
const formRef = ref<FormInstance>()

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    isEdit.value = !!props.trade
    if (props.trade) {
      Object.assign(form, {
        stockCode: props.trade.stockCode,
        stockName: props.trade.stockName,
        direction: props.trade.direction,
        quantity: props.trade.quantity,
        price: props.trade.price,
        tradeDate: props.trade.tradeDate,
        note: props.trade.note || '',
      })
    } else {
      Object.assign(form, { stockCode: '', stockName: '', direction: 'BUY', quantity: 100, price: 0, tradeDate: '', note: '' })
    }
  }
})

const form = reactive({
  stockCode: '', stockName: '', direction: 'BUY' as 'BUY' | 'SELL',
  quantity: 100, price: 0, tradeDate: '', note: '',
})

const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
  direction: [{ required: true, message: '请选择方向', trigger: 'change' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }],
  price: [{ required: true, message: '请输入价格', trigger: 'blur' }],
  tradeDate: [{ required: true, message: '请选择交易日期', trigger: 'change' }],
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    emit('confirm', { ...form, stockCode: form.stockCode.padStart(6, '0') })
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>
