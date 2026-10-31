<!--
 * 做T 方向切换（反T / 正T）
 * 两方向的文案全部来自 constants/doT，避免抽屉/卡片各写一套。
-->
<template>
  <div class="dot-direction">
    <el-radio-group v-model="directionRef" size="small" :disabled="disabled">
      <el-radio-button
        v-for="item in options"
        :key="item.value"
        :value="item.value"
      >
        {{ item.label }}
      </el-radio-button>
    </el-radio-group>
    <div class="dot-direction__desc">{{ currentMeta.desc }}</div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTDirectionSwitch' })

import { computed } from 'vue'
import { DOT_DIRECTION_META } from '@/constants/doT'
import type { DoTDirection } from '@/types/doT'

const props = withDefaults(defineProps<{
  modelValue: DoTDirection
  disabled?: boolean
}>(), { disabled: false })

const emit = defineEmits<{
  'update:modelValue': [value: DoTDirection]
}>()

const directionRef = computed<DoTDirection>({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const options: Array<{ value: DoTDirection; label: string }> = [
  { value: 'SELL_FIRST', label: DOT_DIRECTION_META.SELL_FIRST.shortLabel },
  { value: 'BUY_FIRST', label: DOT_DIRECTION_META.BUY_FIRST.shortLabel },
]

const currentMeta = computed(() => DOT_DIRECTION_META[props.modelValue])
</script>

<style scoped>
.dot-direction {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dot-direction__desc {
  font-size: 12px;
  color: var(--text-tertiary);
  line-height: 1.4;
}
</style>
