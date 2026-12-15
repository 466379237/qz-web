<!--
 * 复盘关联事件分组列表
-->
<template>
  <div class="review-event-group">
    <template v-if="items.length">
      <ReviewEventItem
        v-for="item in items"
        :key="item.eventId"
        :item="item"
        @open="(id) => emit('open', id)"
      />
    </template>
    <div v-else class="empty-text">{{ emptyText }}</div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewEventGroupList' })

import type { ReviewEventItem as ReviewEventItemType } from '@/types'
import ReviewEventItem from './ReviewEventItem.vue'

withDefaults(defineProps<{
  items: ReviewEventItemType[]
  emptyText?: string
}>(), {
  emptyText: '暂无事件',
})

const emit = defineEmits<{ open: [eventId: number] }>()
</script>

<style scoped>
.empty-text {
  padding: 8px 0;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
</style>
