<template>
  <!-- 聊天动态化：带 formSchema 的写确认单 → 通用动态表单（所有写操作统一走这里） -->
  <DynamicConfirmCard
    v-if="dynamicConfirmation"
    :form-schema="dynamicConfirmation.formSchema"
    :draft="dynamicConfirmation.draft || {}"
    :busy="genericBusy"
    @confirm="onDynamicConfirm"
    @cancel="onGenericReject"
  />

  <!-- 总工作流子流程确认：无表单，只确认/取消（approval 节点） -->
  <div v-if="workflowConfirmation" class="chat-generic-confirm">
    <div class="chat-generic-confirm__title">
      {{ workflowConfirmation.prompt || '需要你确认后继续执行' }}
    </div>
    <pre v-if="workflowConfirmation.summaryPreview" class="chat-generic-confirm__body">{{ workflowConfirmation.summaryPreview }}</pre>
    <div class="chat-generic-confirm__actions">
      <el-button size="small" :disabled="genericBusy" @click="onGenericReject">取消</el-button>
      <el-button size="small" type="primary" :loading="genericBusy" @click="onWorkflowConfirm">确认</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { ChatConfirmation } from '@/api/chat'
import { useChatStore } from '@/stores/chat'
import DynamicConfirmCard from './DynamicConfirmCard.vue'

defineOptions({ name: 'ChatConfirmationHost' })

const props = defineProps<{
  confirmation: ChatConfirmation | null
}>()

const store = useChatStore()
const genericBusy = ref(false)

/** 已执行/已取消的待办不再展示确认卡片 */
function isPendingConfirmation(confirmation: ChatConfirmation | null | undefined): boolean {
  return Boolean(confirmation) && confirmation?.status !== 'approved' && confirmation?.status !== 'cancelled'
}

const dynamicConfirmation = computed(() => {
  const confirmation = props.confirmation
  if (!confirmation?.formSchema || !isPendingConfirmation(confirmation)) return null
  return confirmation
})

/** 带 formSchema 的工作流确认卡仍由 DynamicConfirmCard 渲染 */
const workflowConfirmation = computed(() => {
  const confirmation = props.confirmation
  if (!confirmation?.approvalId || confirmation.kind !== 'workflow' || confirmation.formSchema) return null
  return isPendingConfirmation(confirmation) ? confirmation : null
})

/** 确认成功后的显式反馈，避免卡片消失后用户不知道操作是否成功 */
function toastConfirmSuccess(result: any) {
  if (result?.data?.confirmation?.approvalId) return
  const text = String(result?.data?.content || '操作成功').replace(/\s+/g, ' ').trim()
  if (text) ElMessage.success(text)
}

async function onWorkflowConfirm() {
  genericBusy.value = true
  try {
    toastConfirmSuccess(await store.confirmAction('approve'))
  } catch (error: any) {
    ElMessage.error(error?.message || '确认失败')
  } finally {
    genericBusy.value = false
  }
}

async function onGenericReject() {
  genericBusy.value = true
  try {
    await store.confirmAction('reject')
  } catch (error: any) {
    ElMessage.error(error?.message || '取消失败')
  } finally {
    genericBusy.value = false
  }
}

async function onDynamicConfirm(payload: Record<string, any>) {
  genericBusy.value = true
  try {
    toastConfirmSuccess(await store.confirmAction('approve', payload))
  } catch (error: any) {
    ElMessage.error(error?.message || '确认失败')
  } finally {
    genericBusy.value = false
  }
}
</script>

<style scoped>
.chat-generic-confirm {
  margin: 8px 12px;
  padding: 10px 12px;
  border: 1px solid #f3d19e;
  border-radius: 10px;
  background: #fdf6ec;
  flex-shrink: 0;
}
.chat-generic-confirm__title {
  font-size: 13px;
  font-weight: 600;
  color: #b88230;
  margin-bottom: 6px;
}
.chat-generic-confirm__body {
  margin: 0 0 8px;
  max-height: 160px;
  overflow: auto;
  font-size: 11px;
  line-height: 1.6;
  color: #7a5b24;
  white-space: pre-wrap;
  word-break: break-word;
}
.chat-generic-confirm__actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
</style>
