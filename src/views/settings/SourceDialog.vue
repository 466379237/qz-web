<!--
 * SourceDialog 信号来源编辑弹窗
-->
<template>
  <el-dialog v-model="visible" :title="isEdit ? '编辑来源' : '新增来源'" width="500px" @close="handleClose">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="来源名称" prop="sourceName">
        <el-input v-model="form.sourceName" placeholder="如：牛人团A" />
      </el-form-item>
      <el-form-item label="来源号码" prop="sourcePhone">
        <el-input v-model="form.sourcePhone" placeholder="发送方号码" />
      </el-form-item>
      <el-form-item label="关键词模板" prop="keywordPattern">
        <el-input v-model="form.keywordPattern" placeholder="用 | 分隔，如：买入信号|卖出" />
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
import type { SignalSource } from '@/types'

const props = defineProps<{
  modelValue: boolean
  source?: SignalSource | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: Partial<SignalSource>]
}>()

const visible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  sourceName: '', sourcePhone: '', keywordPattern: '',
})

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    isEdit.value = !!props.source
    if (props.source) {
      form.sourceName = props.source.sourceName
      form.sourcePhone = props.source.sourcePhone
      form.keywordPattern = props.source.keywordPattern
    } else {
      form.sourceName = ''
      form.sourcePhone = ''
      form.keywordPattern = ''
    }
  }
})

const rules: FormRules = {
  sourceName: [{ required: true, message: '请输入来源名称', trigger: 'blur' }],
  sourcePhone: [{ required: true, message: '请输入来源号码', trigger: 'blur' }],
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    emit('confirm', { ...form, enabled: props.source?.enabled ?? true })
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>
