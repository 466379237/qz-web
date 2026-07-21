<!--
 * EditStockSourceDialog 编辑股票来源弹窗
 * 双击表格股票来源列时弹出，选项从数据字典 stock_source 加载
-->
<template>
  <EditDialog
    v-model="visible"
    title="编辑股票来源"
    width="400px"
    submit-text="确定"
    :submitting="saving"
    @confirm="handleConfirm"
  >
    <template #form>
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
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { getDataDicts } from '@/api/dataDict'
import { EditDialog } from '@/components/base'

const props = defineProps<{
  modelValue: boolean
  row: { stockCode: string; stockName: string; stockSource?: string } | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [stockCode: string, stockSource: string]
}>()

const visible = ref(false)
const saving = ref(false)
const sourceValue = ref('')
const options = ref<{ label: string; value: string }[]>([])

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    sourceValue.value = props.row?.stockSource || ''
    // 打开弹窗时从数据字典加载选项（仅首次）
    if (options.value.length === 0) {
      loadOptions()
    }
  }
})

watch(visible, (v) => {
  emit('update:modelValue', v)
})

/** 加载数据字典选项 */
async function loadOptions() {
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

/** 确认提交 - 由 EditDialog 的 @confirm 触发 */
function handleConfirm() {
  if (!props.row || !sourceValue.value) return
  emit('confirm', props.row.stockCode, sourceValue.value)
  visible.value = false
}
</script>
