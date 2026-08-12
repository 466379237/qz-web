<!--
 * 关注事件 — 新增/编辑弹窗
-->
<template>
  <EditDialog
    v-model="visible"
    :is-edit="isEdit"
    create-title="新增关注事件"
    edit-title="编辑关注事件"
    width="560px"
    :submitting="submitting"
    label-width="96px"
    @confirm="handleConfirm"
    @close="handleClose"
  >
    <template #form>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px" size="small">
        <el-form-item label="事件" prop="title">
          <el-input v-model="form.title" maxlength="200" placeholder="事件标题" show-word-limit />
        </el-form-item>
        <el-form-item label="发生时间" prop="occurredAt">
          <el-date-picker
            v-model="form.occurredAt"
            type="datetime"
            placeholder="选择事件发生时间"
            value-format="YYYY-MM-DD HH:mm:ss"
            style="width: 100%;"
          />
        </el-form-item>
        <el-form-item label="等级" prop="level">
          <el-select v-model="form.level" style="width: 100%;">
            <el-option label="高" value="HIGH" />
            <el-option label="中" value="MEDIUM" />
            <el-option label="低" value="LOW" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="isEdit" label="状态" prop="status">
          <el-select v-model="form.status" style="width: 100%;">
            <el-option label="关注" value="FOLLOWING" />
            <el-option label="紧急" value="URGENT" />
            <el-option label="忽略" value="IGNORED" />
            <el-option label="押后" value="DEFERRED" />
          </el-select>
        </el-form-item>
        <el-form-item label="事件详情">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="补充事件背景、来源、影响范围等（选填）"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.note" type="textarea" :rows="2" maxlength="500" placeholder="个人备注（选填）" />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch, computed } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { EditDialog } from '@/components/base'
import { createInvestmentEvent, updateInvestmentEvent } from '@/api/investmentEvent'
import type { InvestmentEvent, InvestmentEventLevel, InvestmentEventStatus } from '@/types'

const props = defineProps<{
  modelValue: boolean
  isEdit?: boolean
  event?: InvestmentEvent | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const isEdit = computed(() => !!props.isEdit)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  title: '',
  occurredAt: '',
  level: 'MEDIUM' as InvestmentEventLevel,
  status: 'FOLLOWING' as InvestmentEventStatus,
  content: '',
  note: '',
})

const rules: FormRules = {
  title: [{ required: true, message: '请输入事件标题', trigger: 'blur' }],
  occurredAt: [{ required: true, message: '请选择发生时间', trigger: 'change' }],
  level: [{ required: true, message: '请选择等级', trigger: 'change' }],
}

function resetForm() {
  form.title = ''
  form.occurredAt = ''
  form.level = 'MEDIUM'
  form.status = 'FOLLOWING'
  form.content = ''
  form.note = ''
}

function fillForm(event: InvestmentEvent) {
  form.title = event.title
  form.occurredAt = event.occurredAt
  form.level = event.level
  form.status = event.status
  form.content = event.content || ''
  form.note = event.note || ''
}

watch(
  () => [props.modelValue, props.event] as const,
  ([open, event]) => {
    if (!open) return
    if (props.isEdit && event) {
      fillForm(event)
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

function handleClose() {
  formRef.value?.clearValidate()
}

async function handleConfirm() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    if (isEdit.value && props.event) {
      await updateInvestmentEvent(props.event.id, {
        title: form.title,
        occurredAt: form.occurredAt,
        level: form.level,
        status: form.status,
        content: form.content || undefined,
        note: form.note || undefined,
      })
      ElMessage.success('更新成功')
    } else {
      await createInvestmentEvent({
        title: form.title,
        occurredAt: form.occurredAt,
        level: form.level,
        content: form.content || undefined,
        note: form.note || undefined,
      })
      ElMessage.success('创建成功，AI 评估已自动启动')
    }
    visible.value = false
    emit('saved')
  } catch {
    /* 拦截器已提示 */
  } finally {
    submitting.value = false
  }
}
</script>
