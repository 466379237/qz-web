<!--
 * PromoteDialog 关注转持有弹窗
 * 对齐后端 POST /watchlist/:id/promote
 * 使用 EditDialog + BaseForm 替换 el-dialog + el-form
 * 顶部股票信息和底部提示通过虚拟字段 + 插槽渲染
-->
<template>
  <EditDialog
    :model-value="modelValue"
    title="转为持有"
    width="450px"
    :fields="fields"
    :model="form"
    :rules="rules"
    :submitting="submitting"
    label-width="90px"
    submit-text="确认转持有"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="handleConfirm"
  >
    <!-- 顶部股票信息块（虚拟字段 stockInfo） -->
    <template #field-stockInfo>
      <div v-if="stockInfo" class="promote-stock-info">
        <strong>{{ stockInfo.stockName }}</strong> ({{ stockInfo.stockCode }})
        <span style="margin-left: 8px; font-size: 12px; color: var(--text-secondary);">当前状态：关注中</span>
      </div>
    </template>
    <!-- 成交时间：使用 datetime 类型（BaseForm date 类型仅支持 date） -->
    <template #field-tradeTime="{ model }">
      <el-date-picker v-model="model.tradeTime" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss+08:00" style="width: 100%;" />
    </template>
    <!-- 底部提示信息（虚拟字段 tip） -->
    <template #field-tip>
      <div class="promote-tip">
        转持有后将自动创建交易记录，并将关注状态更新为"持有"
      </div>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormRules } from 'element-plus'
import { EditDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import type { WatchlistItem, PromoteDto } from '@/types'

const props = defineProps<{
  modelValue: boolean
  stockInfo?: WatchlistItem | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: PromoteDto]
}>()

const submitting = ref(false)

/* 表单数据（含虚拟字段 stockInfo、tip，用于占位渲染） */
const form = reactive({
  stockInfo: '',
  tradeType: 'BUY' as 'BUY',
  quantity: 100,
  price: 0,
  tradeTime: '',
  tip: '',
})

/**
 * 字段配置：通过 FieldConfig 声明表单字段
 * stockInfo、tip 为虚拟字段，通过插槽渲染自定义内容
 * tradeTime 通过插槽覆盖为 datetime 类型
 */
const fields: FieldConfig[] = [
  { prop: 'stockInfo', label: '', type: 'input' },
  { prop: 'tradeType', label: '方向', type: 'select', options: [{ label: '买入', value: 'BUY' }] },
  { prop: 'quantity', label: '数量', type: 'number', min: 1, max: 999999 },
  { prop: 'price', label: '价格', type: 'number', min: 0.001, precision: 3, step: 0.01 },
  { prop: 'tradeTime', label: '成交时间', type: 'date' },
  { prop: 'tip', label: '', type: 'input' },
]

/* 校验规则 */
const rules: FormRules = {
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }],
  price: [{ required: true, message: '请输入价格', trigger: 'blur' }],
  tradeTime: [{ required: true, message: '请选择成交时间', trigger: 'change' }],
}

/* 监听弹窗显示：打开时重置表单 */
watch(() => props.modelValue, (v) => {
  if (v) {
    form.quantity = 100
    form.price = 0
    form.tradeTime = ''
  }
})

/**
 * 提交确认：EditDialog 校验通过后回调
 * 剥离虚拟字段后 emit 给父组件，保持与原逻辑一致
 */
function handleConfirm(data: Record<string, any>) {
  submitting.value = true
  try {
    emit('confirm', {
      tradeType: data.tradeType,
      quantity: data.quantity,
      price: data.price,
      tradeTime: data.tradeTime,
    } as PromoteDto)
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
/* 顶部股票信息块样式 */
.promote-stock-info {
  padding: 12px;
  background: var(--info-light);
  border-radius: var(--radius);
}
/* 底部提示信息样式 */
.promote-tip {
  padding: 8px 12px;
  background: var(--warning-light);
  border-radius: var(--radius);
  font-size: 11px;
  color: var(--warning);
}
/* 虚拟字段：隐藏 label，内容区占满宽度 */
:deep(.el-form-item:has(.promote-stock-info) .el-form-item__label),
:deep(.el-form-item:has(.promote-tip) .el-form-item__label) {
  display: none;
}
:deep(.el-form-item:has(.promote-stock-info) .el-form-item__content),
:deep(.el-form-item:has(.promote-tip) .el-form-item__content) {
  margin-left: 0 !important;
}
/* 虚拟字段 form-item 间距调整 */
:deep(.el-form-item:has(.promote-stock-info)) {
  margin-bottom: 16px;
}
:deep(.el-form-item:has(.promote-tip)) {
  margin-bottom: 0;
}
</style>
