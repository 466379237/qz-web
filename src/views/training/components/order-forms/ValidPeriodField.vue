<!--
 * 有效期限：日期区间展示 + 东方财富快捷档位
 * 训练按交易日推进，前端拿不到未来交易日历，故展示「当前交易日 + N 个交易日」，
 * 实际到期日由后端按 validDays 折算后通过 validFrom/validTo 返回。
-->
<template>
  <div class="order-period">
    <div class="order-period__head">
      <span>有效期限</span>
      <span class="order-period__range">{{ rangeText }}</span>
    </div>
    <div class="order-period__presets">
      <button
        v-for="item in TRAINING_PERIOD_PRESETS"
        :key="item.label"
        type="button"
        class="order-preset"
        :class="{ 'order-preset--active': item.value === modelValue }"
        :disabled="disabled"
        @click="emit('update:modelValue', item.value)"
      >
        {{ item.label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TRAINING_PERIOD_PRESETS } from '@/constants/training'

defineOptions({ name: 'OrderValidPeriodField' })

const props = defineProps<{
  modelValue: number
  /** 当前交易日（生效开始） */
  startDate: string
  /** 训练结束日 */
  endDate: string
  disabled?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const rangeText = computed(() => {
  if (props.modelValue > 0) return `${props.startDate} 起 · ${props.modelValue} 个交易日后`
  return `${props.startDate} 起 · 训练结束前有效`
})
</script>
