<!--
 * StockDialog 股票新增/编辑弹窗
 * 支持创建和编辑两种模式，通过 stock prop 区分
-->
<template>
  <el-dialog v-model="visible" :title="isEdit ? '编辑股票' : '新增股票'" width="500px" @close="handleClose">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="80px" size="default">
      <el-form-item label="股票代码" prop="stockCode">
        <el-input v-model="form.stockCode" placeholder="6位股票代码" maxlength="6" />
      </el-form-item>
      <el-form-item label="股票名称" prop="stockName">
        <el-input v-model="form.stockName" placeholder="股票名称" />
      </el-form-item>
      <el-form-item label="备注" prop="note">
        <el-input v-model="form.note" type="textarea" :rows="2" placeholder="备注信息（可选）" />
      </el-form-item>
      <el-form-item label="页签" prop="tag">
        <el-input v-model="form.tag" placeholder="标签/分类（可选）" />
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
import type { StockItem, StockDto } from '@/types'

const props = defineProps<{
  modelValue: boolean
  stock?: StockItem | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: StockDto]
}>()

const visible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    isEdit.value = !!props.stock
    if (props.stock) {
      // 编辑模式：回填数据
      Object.assign(form, {
        stockCode: props.stock.stockCode,
        stockName: props.stock.stockName,
        note: props.stock.note || '',
        tag: props.stock.tag || '',
      })
    } else {
      // 创建模式：重置表单
      Object.assign(form, { stockCode: '', stockName: '', note: '', tag: '' })
    }
  }
})

const form = reactive({
  stockCode: '',
  stockName: '',
  note: '',
  tag: '',
})

const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    const payload: StockDto = {
      stockCode: form.stockCode.padStart(6, '0'),
      stockName: form.stockName,
    }
    if (form.note) payload.note = form.note
    if (form.tag) payload.tag = form.tag
    emit('confirm', payload)
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>
