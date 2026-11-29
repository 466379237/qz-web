<!--
 * 主题色选择网格（纯展示组件）
 * 顶栏弹窗与常用设置页共用，只负责展示三套预设并抛出选择事件
-->
<template>
  <div class="theme-grid">
    <button
      v-for="preset in THEME_PRESETS"
      :key="preset.key"
      type="button"
      class="theme-grid__item"
      :class="{ 'theme-grid__item--active': preset.key === modelValue }"
      :disabled="disabled"
      @click="handleSelect(preset.key)"
    >
      <span class="theme-grid__swatch" :style="{ background: preset.primary }">
        <el-icon v-if="preset.key === modelValue" class="theme-grid__check"><Check /></el-icon>
      </span>
      <span class="theme-grid__name">{{ preset.name }}</span>
      <span class="theme-grid__desc">{{ preset.desc }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ThemePresetGrid' })

import { Check } from '@element-plus/icons-vue'
import { THEME_PRESETS, type ThemeKey } from '@/constants/theme'

defineProps<{
  /** 当前选中的主题 key */
  modelValue: string
  /** 保存中时禁用重复点击 */
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', key: ThemeKey): void
}>()

function handleSelect(key: ThemeKey) {
  emit('select', key)
}
</script>

<style scoped>
.theme-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.theme-grid__item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  width: 132px;
  padding: 12px;
  background: var(--bg-card, #fff);
  border: 1px solid var(--border, #e1e4e8);
  border-radius: var(--radius, 8px);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.theme-grid__item:hover:not(:disabled) {
  border-color: var(--info);
}

.theme-grid__item--active {
  border-color: var(--info);
  box-shadow: 0 0 0 1px var(--info) inset;
}

.theme-grid__item:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.theme-grid__swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: #fff;
}

.theme-grid__check {
  font-size: 18px;
}

.theme-grid__name {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
}

.theme-grid__desc {
  font-size: 12px;
  color: var(--text-tertiary);
}
</style>
