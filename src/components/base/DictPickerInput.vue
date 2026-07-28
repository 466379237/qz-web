<!--
 * DictPickerInput 字典查询弹出框输入组件
 * 组合 el-input + DictPickerDialog，显示只读输入框+搜索按钮
 * 点击打开 DictPickerDialog 弹窗进行搜索选择
 * 适用于字典项较多（20+）的场景，替代 DictSelect 下拉框
-->
<template>
  <div class="dict-picker-input" :style="{ width: width || '100%' }">
    <el-input
      :model-value="displayLabel"
      :placeholder="placeholder"
      readonly
      :clearable="clearable"
      :disabled="disabled"
      @click="openDialog"
      @clear="handleClear"
    >
      <template #append>
        <el-button :disabled="disabled" @click="openDialog">
          <el-icon><Search /></el-icon>
        </el-button>
      </template>
    </el-input>
    <DictPickerDialog
      v-model="dialogVisible"
      :dict-key="dictKey"
      title="请选择"
      @confirm="handleConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { getDataDicts } from '@/api/dataDict'
import DictPickerDialog from './DictPickerDialog.vue'

/**
 * DictPickerInput 字典查询弹出框输入组件
 * @prop modelValue - v-model 绑定值（字典值，如 'BANK'）
 * @prop dictKey - 数据字典 Key（必填）
 * @prop placeholder - 占位提示
 * @prop clearable - 是否可清空
 * @prop disabled - 是否禁用
 * @prop width - 自定义宽度，如 '120px'
 */
const props = withDefaults(defineProps<{
  modelValue?: string
  dictKey: string
  placeholder?: string
  clearable?: boolean
  disabled?: boolean
  width?: string
}>(), {
  clearable: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

/** 弹窗显隐 */
const dialogVisible = ref(false)

/** 字典选项缓存（用于标签回显） */
const dictOptions = ref<{ label: string; value: string }[]>([])

/** 当前显示标签 */
const displayLabel = computed(() => {
  if (!props.modelValue) return ''
  const found = dictOptions.value.find(o => o.value === props.modelValue)
  return found ? found.label : props.modelValue
})

/** 从数据字典加载选项 */
async function loadDictOptions() {
  try {
    const res = await getDataDicts(props.dictKey)
    dictOptions.value = (res.data || []).map((item: any) => ({
      label: item.dictLabel,
      value: item.dictValue,
    }))
  } catch {
    dictOptions.value = []
  }
}

/** 打开弹窗 */
function openDialog() {
  if (props.disabled) return
  loadDictOptions()
  dialogVisible.value = true
}

/** 清空 */
function handleClear() {
  emit('update:modelValue', '')
}

/** 确认选择 */
function handleConfirm(value: string | string[]) {
  const val = Array.isArray(value) ? (value[0] || '') : value
  emit('update:modelValue', val)
}
</script>