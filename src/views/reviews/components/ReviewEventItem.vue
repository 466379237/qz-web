<!--
 * 复盘关联事件单条卡片
-->
<template>
  <div class="review-event-item">
    <div class="review-event-item__header">
      <span class="review-event-item__title" :title="item.title" @click="emit('open', item.eventId)">
        {{ item.title }}
      </span>
      <el-tag size="small" :type="factStatusTagType(item.factStatus) as any" effect="plain">
        {{ factStatusLabel(item.factStatus) }}
      </el-tag>
      <el-tag size="small" :type="impactDirectionTagType(item.impactDirection) as any">
        {{ impactDirectionLabel(item.impactDirection) }}
      </el-tag>
      <el-tag size="small" type="info" effect="plain">
        {{ impactStrengthLabel(item.impactStrength) }}
      </el-tag>
      <el-tag size="small" type="info" effect="plain">
        {{ formatImpactPeriod(item.impactStartDate, item.impactEndDate, item.longTerm) }}
      </el-tag>
      <el-tag v-if="item.degraded" size="small" type="warning" effect="plain">语义复核降级</el-tag>
    </div>
    <div v-if="item.matchedSectors?.length || item.reasonLabel" class="review-event-item__meta">
      <span v-if="item.matchedSectors?.length">
        命中板块：{{ item.matchedSectors.map((s) => s.sectorName).join('、') }}
      </span>
      <span v-if="item.reasonLabel" class="reason-text">{{ item.reasonLabel }}</span>
    </div>
    <div v-if="item.summary" class="review-event-item__summary">{{ item.summary }}</div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewEventItem' })

import type { ReviewEventItem as ReviewEventItemType } from '@/types'
import {
  factStatusLabel,
  factStatusTagType,
  impactDirectionLabel,
  impactDirectionTagType,
  impactStrengthLabel,
  formatImpactPeriod,
} from '@/utils/investmentEvent'

defineProps<{
  item: ReviewEventItemType
}>()

const emit = defineEmits<{ open: [eventId: number] }>()
</script>

<style scoped>
.review-event-item {
  padding: 8px 10px;
  border: 1px solid var(--border-lighter, #ebeef5);
  border-radius: 4px;
  background: var(--fill-color-light, #fafafa);
  margin-bottom: 8px;
}
.review-event-item__header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.review-event-item__title {
  font-weight: 600;
  cursor: pointer;
  color: var(--el-color-primary);
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.review-event-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.reason-text {
  color: var(--el-color-primary);
}
.review-event-item__summary {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-regular, #606266);
}
</style>
