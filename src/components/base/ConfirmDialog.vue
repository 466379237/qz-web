<!--
 * ConfirmDialog 通用确认弹窗
 * 支持 v-model 控制显隐，confirm 事件回调
 * 使用方式：
 *   <ConfirmDialog
 *     v-model="dialogVisible"
 *     title="确认删除"
 *     :message="`确定删除「${name}」吗？`"
 *     @confirm="handleDelete"
 *   />
-->
<template>
  <el-dialog v-model="visible" :title="title" :width="width" :draggable="true" :resizable="true" destroy-on-close @closed="handleClosed">
    <div class="confirm-body">
      <el-icon class="confirm-icon" :size="24" color="#e6a23c">
        <WarningFilled />
      </el-icon>
      <p class="confirm-message">{{ message }}</p>
    </div>
    <template #footer>
      <el-button size="small" @click="visible = false">取消</el-button>
      <el-button size="small" :type="buttonType" :loading="loading" @click="handleConfirm">
        {{ confirmText }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { WarningFilled } from '@element-plus/icons-vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  message: string
  confirmText?: string
  width?: string
  buttonType?: 'danger' | 'primary' | 'warning'
  loading?: boolean
}>(), {
  title: '确认删除',
  confirmText: '删除',
  width: '420px',
  buttonType: 'danger',
  loading: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
})

function handleClosed() {
  emit('update:modelValue', false)
}

function handleConfirm() {
  emit('confirm')
}
</script>

<style scoped>
.confirm-body {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 8px 0;
}
.confirm-icon {
  flex-shrink: 0;
  margin-top: 2px;
}
.confirm-message {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-primary);
}
</style>
