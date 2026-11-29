<!--
 * 主题色选择弹窗
 * 供顶栏头像下拉菜单使用；常用设置页直接内嵌 ThemePresetGrid（无需弹窗）
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="主题色"
    width="480px"
    destroy-on-close
    @update:model-value="(val: boolean) => emit('update:modelValue', val)"
  >
    <el-alert
      type="info"
      show-icon
      :closable="false"
      class="theme-picker__hint"
      title="主题色为全系统统一设置，切换后所有登录用户同步生效"
    />
    <ThemePresetGrid
      :model-value="themeStore.themeKey"
      :disabled="themeStore.saving"
      @select="handleSelect"
    />
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'ThemePickerDialog' })

import ThemePresetGrid from './ThemePresetGrid.vue'
import { useThemeStore } from '@/stores/theme'
import type { ThemeKey } from '@/constants/theme'

defineProps<{
  /** 弹窗显隐 */
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const themeStore = useThemeStore()

/** 选择主题：保存成功后关闭弹窗（失败时 store 已回滚，弹窗保持打开） */
async function handleSelect(key: ThemeKey) {
  const success = await themeStore.saveTheme(key)
  if (success) emit('update:modelValue', false)
}
</script>

<style scoped>
.theme-picker__hint {
  margin-bottom: 12px;
  padding: 6px 10px;
}
</style>
