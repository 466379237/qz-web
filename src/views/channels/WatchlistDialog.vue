<!--
 * WatchlistDialog 关注添加弹窗
-->
<template>
  <el-dialog v-model="visible" title="添加关注股票" width="450px" @close="handleClose">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="股票代码" prop="stockCode">
        <el-input v-model="form.stockCode" placeholder="6位股票代码" maxlength="6" />
      </el-form-item>
      <el-form-item label="股票名称" prop="stockName">
        <el-input v-model="form.stockName" placeholder="股票名称" />
      </el-form-item>
      <el-form-item label="来源">
        <el-select v-model="form.source" style="width: 100%;">
          <el-option label="手动添加" value="MANUAL" />
          <el-option label="信号推荐" value="SIGNAL" />
        </el-select>
      </el-form-item>
      <el-form-item label="来源频道" v-if="form.source === 'SIGNAL'">
        <el-input v-model="form.sourceChannel" placeholder="来源频道名称" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.note" type="textarea" :rows="2" placeholder="关注备注" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">添加</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { WatchlistItem } from '@/types'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: Partial<WatchlistItem>]
}>()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  stockCode: '', stockName: '', source: 'MANUAL' as 'MANUAL' | 'SIGNAL',
  sourceChannel: '', note: '',
})

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    form.stockCode = ''
    form.stockName = ''
    form.source = 'MANUAL'
    form.sourceChannel = ''
    form.note = ''
  }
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
    emit('confirm', {
      stockCode: form.stockCode.padStart(6, '0'),
      stockName: form.stockName,
      source: form.source,
      sourceChannel: form.sourceChannel || undefined,
      note: form.note || undefined,
    })
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>
