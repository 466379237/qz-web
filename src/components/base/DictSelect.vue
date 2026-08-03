<!--
 * DictSelect 字典下拉选择器
 * 通过 dictKey 自动从数据字典加载选项并渲染 el-select
 * 支持 v-model 双向绑定，可独立使用
-->
<template>
  <el-select
    v-model="value"
    :placeholder="placeholder"
    :clearable="clearable"
    :disabled="disabled"
    :size="size"
    :style="style"
    :loading="loading"
  >
    <el-option
      v-for="opt in options"
      :key="opt.value"
      :label="opt.label"
      :value="opt.value"
    />
  </el-select>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useDictOptions, loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'

/**
 * DictSelect 字典下拉选择器
 * @prop dictKey - 数据字典 key（必填）
 * @prop modelValue - v-model 绑定值
 * @prop placeholder - 占位提示
 * @prop clearable - 是否可清空
 * @prop disabled - 是否禁用
 * @prop size - 尺寸
 * @prop width - 自定义宽度
 */
const props = withDefaults(defineProps<{
  dictKey: string
  modelValue?: string
  placeholder?: string
  clearable?: boolean
  disabled?: boolean
  size?: 'small' | 'default' | 'large'
  width?: string
}>(), {
  clearable: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { options, loading } = useDictOptions(props.dictKey)

// dictKey 变化时重新加载字典选项（支持盈亏模式切换 pullback_line ↔ pullback_line_loss）
watch(() => props.dictKey, (newKey) => {
  if (!newKey) return
  loading.value = true
  loadDictOptions(newKey).finally(() => {
    options.value = getCachedDictOptions(newKey)
    loading.value = false
  })
})

const value = computed({
  get: () => props.modelValue ?? '',
  set: (val) => emit('update:modelValue', val),
})

const style = computed(() => props.width ? { width: props.width } : { width: '100%' })
</script>
