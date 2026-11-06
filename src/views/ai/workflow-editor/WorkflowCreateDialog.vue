<!--
 * 新建工作流弹窗
 * 后端只落 v1 草稿且不设置 current_version_id，因此新建后线上不受影响
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="新建工作流"
    width="520px"
    destroy-on-close
    @update:model-value="(v: boolean) => $emit('update:modelValue', v)"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="96px" size="small">
      <el-form-item label="工作流标识" prop="workflowKey">
        <el-input v-model="form.workflowKey" placeholder="小写字母开头，如 stock_eval_v2" />
      </el-form-item>
      <el-form-item label="工作流名称" prop="workflowName">
        <el-input v-model="form.workflowName" placeholder="如 个股评估 V2" />
      </el-form-item>
      <el-form-item label="业务场景">
        <el-input v-model="form.bizScene" placeholder="默认 STOCK_EVAL" />
      </el-form-item>
      <el-form-item label="说明">
        <el-input v-model="form.description" type="textarea" :rows="2" placeholder="可选" />
      </el-form-item>
    </el-form>

    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="新建只生成 DRAFT 版本（start → end 骨架），不会影响线上执行；发布在 E2 提供"
    />

    <template #footer>
      <el-button size="small" @click="$emit('update:modelValue', false)">取消</el-button>
      <el-tooltip :disabled="canWrite" content="仅超级管理员可新建工作流（服务端 403 兜底）" placement="top">
        <span class="wf-create__guard">
          <el-button size="small" type="primary" :loading="saving" :disabled="!canWrite" @click="handleSubmit">
            创建并编辑
          </el-button>
        </span>
      </el-tooltip>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowCreateDialog' })

import { reactive, ref } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { createAiWorkflow } from '@/api/aiWorkflowEditor'
import { toFriendlyMessage } from '@/utils/errorMessage'

const props = defineProps<{
  modelValue: boolean
  /** 写操作权限位：false 时创建按钮禁用；服务端 403 才是安全边界 */
  canWrite: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'created', workflowKey: string): void
}>()

const formRef = ref<FormInstance>()
const saving = ref(false)
const form = reactive({
  workflowKey: '',
  workflowName: '',
  bizScene: 'STOCK_EVAL',
  description: '',
})

const rules: FormRules = {
  workflowKey: [
    { required: true, message: '工作流标识不能为空', trigger: 'blur' },
    { pattern: /^[a-z][a-z0-9_]{2,63}$/, message: '小写字母开头，仅字母/数字/下划线，3~64 位', trigger: 'blur' },
  ],
  workflowName: [{ required: true, message: '工作流名称不能为空', trigger: 'blur' }],
}

/** 创建成功后直接进入编辑器（后端返回 workflowKey 作为编辑入口） */
async function handleSubmit() {
  if (!props.canWrite) return
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    const res = await createAiWorkflow({
      workflowKey: form.workflowKey.trim(),
      workflowName: form.workflowName.trim(),
      bizScene: form.bizScene.trim() || undefined,
      description: form.description.trim() || undefined,
    })
    ElMessage.success(`已创建工作流 ${res.data.workflowKey}（v${res.data.versionNo} 草稿）`)
    emit('created', res.data.workflowKey)
  } catch (e: any) {
    // 带响应的错误（含 403）由 request 拦截器给出人话提示，这里只兜底非响应异常
    if (!e?.response) ElMessage.error(toFriendlyMessage(e, '创建工作流失败'))
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.el-alert {
  margin-top: 4px;
}
.wf-create__guard {
  display: inline-flex;
}
</style>
