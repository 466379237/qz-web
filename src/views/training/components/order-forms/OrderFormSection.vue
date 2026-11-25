<!--
 * 条件单区块容器：色点 + 标题 + 副标题
 * tone=info 用于「触发条件」浅蓝底，tone=warning 用于「委托设置」浅粉底
-->
<template>
  <section class="order-section" :class="`order-section--${tone}`">
    <header class="order-section__head">
      <span class="order-section__dot" />
      <strong class="order-section__title">{{ title }}</strong>
      <span v-if="hint" class="order-section__hint">{{ hint }}</span>
      <span v-if="$slots.extra" class="order-section__extra">
        <slot name="extra" />
      </span>
    </header>
    <div class="order-section__body">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
defineOptions({ name: 'OrderFormSection' })

withDefaults(defineProps<{
  title: string
  hint?: string
  tone?: 'info' | 'warning' | 'plain'
}>(), {
  hint: '',
  tone: 'plain',
})
</script>
