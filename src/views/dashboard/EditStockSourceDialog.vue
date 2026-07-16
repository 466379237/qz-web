<!--
 * EditStockSourceDialog 编辑股票来源弹窗
 * 双击表格股票来源列时弹出，选项从数据字典 stock_source 加载
-->
<template>
  <el-dialog v-model="visible" title="编辑股票来源" width="400px" :close-on-click-modal="false">
    <div style="margin-bottom: 12px;">
      <span style="font-size: 14px; font-weight: 500;">
        {{ row?.stockName }} ({{ row?.stockCode }})
      </span>
    </div>
    <el-select v-model="sourceValue" placeholder="请选择股票来源" style="width: 100%;">
      <el-option
        v-for="opt in options"
        :key="opt.value"
        :label="opt.label"
        :value="opt.value"
      />
    </el-select>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getDataDicts } from '@/api/dataDict'

const props = defineProps<{
  modelValue: boolean
  row: { stockCode: string; stockName: string; stockSource?: string } | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [stockCode: string, stockSource: string]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const saving = ref(false)
const sourceValue = ref('')
const options = ref<{ label: string; value: string }[]>([])

/** 弹窗打开时从数据字典加载选项 */
watch(visible, async (v) => {
  if (v && options.value.length === 0) {
    try {
      const res = await getDataDicts('stock_source')
      options.value = (res.data || [])
        .filter((item: any) => item.dictLabel)
        .sort((a: any, b: any) => (a.sort || 0) - (b.sort || 0))
        .map((item: any) => ({ label: item.dictLabel, value: item.dictValue }))
    } catch {
      options.value = []
    }
  }
})

function handleConfirm() {
  if (!props.row || !sourceValue.value) return
  emit('confirm', props.row.stockCode, sourceValue.value)
  visible.value = false
}

/** 父组件调用：设置初始值 */
function open(initialValue?: string) {
  sourceValue.value = initialValue || ''
}

defineExpose({ open })
</script>
