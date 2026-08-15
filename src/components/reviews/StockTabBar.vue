<template>
  <div class="stock-tab-bar">
    <div
      v-for="(holding, index) in holdings"
      :key="holding.id || index"
      class="stock-tab-item"
      :class="{
        'is-active': index === currentIndex,
        'is-draft': holding.personalReviewStatus === 'DRAFT',
        'is-completed': holding.personalReviewStatus === 'COMPLETED'
      }"
      @click="$emit('select', index)"
    >
      <span class="tab-stock-name">{{ holding.stockName }}</span>
      <el-tag
        size="small"
        :type="getSecurityTypeMeta(holding.stockCode).tagType"
        class="tab-stock-type"
      >{{ getSecurityTypeMeta(holding.stockCode).label }}</el-tag>
      <span class="tab-stock-code">{{ holding.stockCode }}</span>
      <span v-if="holding.personalReviewStatus === 'DRAFT'" class="tab-status-dot draft" />
      <span v-else-if="holding.personalReviewStatus === 'COMPLETED'" class="tab-status-dot completed" />
      <span v-else class="tab-status-dot unedited" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ReviewHolding } from '@/types'
import { getSecurityTypeMeta } from '@/utils/securityType'

defineProps<{
  holdings: ReviewHolding[]
  currentIndex: number
}>()

defineEmits<{
  select: [index: number]
}>()
</script>

<style scoped>
.stock-tab-bar {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 12px 0;
  margin-bottom: 8px;
  scrollbar-width: thin;
  -webkit-overflow-scrolling: touch;
}

.stock-tab-bar::-webkit-scrollbar {
  height: 4px;
}

.stock-tab-bar::-webkit-scrollbar-thumb {
  background: #dcdfe6;
  border-radius: 2px;
}

.stock-tab-item {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  background: #fff;
  user-select: none;
}

.stock-tab-item:hover {
  border-color: #409eff;
  background: #ecf5ff;
}

.stock-tab-item.is-active {
  border-color: #409eff;
  background: #ecf5ff;
  box-shadow: 0 0 0 1px #409eff;
}

.stock-tab-item.is-draft {
  border-left: 3px solid #e6a23c;
}

.stock-tab-item.is-completed {
  border-left: 3px solid #67c23a;
}

.tab-stock-name {
  font-size: 13px;
  font-weight: 500;
  color: #303133;
}

/* 类型标签紧凑显示，不挤压名称与代码 */
.tab-stock-type {
  flex-shrink: 0;
  padding: 0 4px;
  height: 18px;
  line-height: 18px;
}

.tab-stock-code {
  font-size: 11px;
  color: #909399;
}

.tab-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.tab-status-dot.unedited {
  background: #c0c4cc;
}

.tab-status-dot.draft {
  background: #e6a23c;
}

.tab-status-dot.completed {
  background: #67c23a;
}
</style>