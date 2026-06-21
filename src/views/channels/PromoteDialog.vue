<!--
 * PromoteDialog 关注转持有弹窗
 * 对齐后端 POST /watchlist/:id/promote
-->
<template>
  <el-dialog v-model="visible" title="转为持有" width="450px" @close="handleClose">
    <div v-if="stockInfo" style="margin-bottom: 16px; padding: 12px; background: var(--info-light); border-radius: var(--radius);">
      <strong>{{ stockInfo.stockName }}</strong> ({{ stockInfo.stockCode }})
      <span style="margin-left: 8px; font-size: 12px; color: var(--text-secondary);">当前状态：关注中</span>
    </div>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="方向">
        <el-select v-model="form.tradeType" style="width: 100%;">
          <el-option label="买入" value="BUY" />
        </el-select>
      </el-form-item>
      <el-form-item label="数量" prop="quantity">
        <el-input-number v-model="form.quantity" :min="1" :max="999999" style="width: 100%;" />
      </el-form-item>
      <el-form-item label="价格" prop="price">
        <el-input-number v-model="form.price" :min="0.001" :precision="3" :step="0.01" style="width: 100%;" />
      </el-form-item>
      <el-form-item label="成交时间" prop="tradeTime">
        <el-date-picker v-model="form.tradeTime" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss+08:00" style="width: 100%;" />
      </el-form-item>
    </el-form>
    <div style="padding: 8px 12px; background: var(--warning-light); border-radius: var(--radius); font-size: 11px; color: var(--warning); margin-bottom: 8px;">
      转持有后将自动创建交易记录，并将关注状态更新为"持有"
    </div>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确认转持有</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { WatchlistItem, PromoteDto } from '@/types'

const props = defineProps<{
  modelValue: boolean
  stockInfo?: WatchlistItem | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: PromoteDto]
}>()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  tradeType: 'BUY' as 'BUY', quantity: 100, price: 0, tradeTime: '',
})

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    form.quantity = 100
    form.price = 0
    form.tradeTime = ''
  }
})

const rules: FormRules = {
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }],
  price: [{ required: true, message: '请输入价格', trigger: 'blur' }],
  tradeTime: [{ required: true, message: '请选择成交时间', trigger: 'change' }],
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    emit('confirm', { ...form } as PromoteDto)
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>
