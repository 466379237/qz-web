<!--
 * EventFormDialog 日历事件表单弹窗（第2级）
 * 独立的添加事件表单弹窗
 * 字段：优先级、标题、事件内容、状态、颜色、备注
-->
<template>
  <el-dialog
    v-model="visible"
    title="添加事件"
    width="550px"
    @close="handleClose"
  >
    <el-form :model="form" :rules="rules" ref="formRef" label-width="80px" size="small">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="优先级" prop="priority">
            <el-select v-model="form.priority" style="width: 100%;">
              <el-option label="高" :value="1" />
              <el-option label="中" :value="2" />
              <el-option label="低" :value="3" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="状态" prop="status">
            <el-select v-model="form.status" style="width: 100%;">
              <el-option label="待办" value="todo" />
              <el-option label="已完成" value="done" />
              <el-option label="已取消" value="cancelled" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="颜色" prop="color">
            <el-color-picker v-model="form.color" show-alpha />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="标题" prop="title">
        <el-input v-model="form.title" placeholder="事件标题" maxlength="50" />
      </el-form-item>
      <el-form-item label="事件内容" prop="content">
        <el-input v-model="form.content" placeholder="事件详细内容" />
      </el-form-item>
      <el-form-item label="备注" prop="note">
        <el-input v-model="form.note" type="textarea" :rows="2" placeholder="备注信息（可选）" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleConfirm">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * EventFormDialog 日历事件表单弹窗
 * @prop modelValue - 是否显示（v-model）
 * @emit confirm - 确认回调，返回表单数据
 */
import { ref, reactive, watch } from 'vue'
import type { FormRules } from 'element-plus'
import type { CalendarEvent, CalendarEventStatus } from '@/types'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt' | 'date'>]
}>()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) resetForm()
})

watch(visible, (v) => {
  emit('update:modelValue', v)
})

/** 表单数据 */
const form = reactive({
  priority: 2 as 1 | 2 | 3,
  title: '',
  content: '',
  status: 'todo' as CalendarEventStatus,
  color: '#409eff',
  note: '',
})

/** 校验规则 */
const rules: FormRules = {
  title: [{ required: true, message: '请输入标题', trigger: 'blur' }],
  content: [{ required: true, message: '请输入事件内容', trigger: 'blur' }],
}

/** 重置表单 */
function resetForm() {
  form.priority = 2
  form.title = ''
  form.content = ''
  form.status = 'todo'
  form.color = '#409eff'
  form.note = ''
}

/** 确认提交 */
async function handleConfirm() {
  const formRefVal = formRef.value
  if (!formRefVal) return
  try {
    await formRefVal.validate()
  } catch {
    return
  }
  submitting.value = true
  emit('confirm', {
    priority: form.priority,
    title: form.title,
    content: form.content,
    status: form.status,
    color: form.color,
    note: form.note,
  })
  submitting.value = false
  visible.value = false
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>
