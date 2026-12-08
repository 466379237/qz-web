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
      <!-- 笔记有未保存改动：切股前就能看到是哪只没存 -->
      <el-tag
        v-if="isNoteDirty(holding)"
        size="small"
        type="warning"
        effect="plain"
        class="tab-unsaved-tag"
      >未保存</el-tag>
      <!-- 渠道商股票已被取消标注（环节1 确认后检测，来源已自动调整为「不再持有」） -->
      <el-tag
        v-if="holding.channelCancelled"
        size="small"
        type="danger"
        class="tab-cancelled-tag"
      >已取消</el-tag>
      <span v-if="holding.personalReviewStatus === 'DRAFT'" class="tab-status-dot draft" />
      <span v-else-if="holding.personalReviewStatus === 'COMPLETED'" class="tab-status-dot completed" />
      <span v-else class="tab-status-dot unedited" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ReviewHolding } from '@/types'
import { getSecurityTypeMeta } from '@/utils/securityType'

const props = withDefaults(defineProps<{
  holdings: ReviewHolding[]
  currentIndex: number
  /** 笔记有未保存改动的股票 id */
  dirtyIds?: Array<number | string>
}>(), {
  dirtyIds: () => [],
})

defineEmits<{
  select: [index: number]
}>()

/** 该股票笔记是否有未保存改动 */
function isNoteDirty(holding: ReviewHolding) {
  return holding.id != null && props.dirtyIds.includes(holding.id)
}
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
  border-color: var(--info);
  background: #ecf5ff;
}

.stock-tab-item.is-active {
  border-color: var(--info);
  background: #ecf5ff;
  box-shadow: 0 0 0 1px var(--info);
}

.stock-tab-item.is-draft {
  border-left: 3px solid var(--warning);
}

.stock-tab-item.is-completed {
  border-left: 3px solid var(--success);
}

.tab-stock-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
}

/* 类型标签紧凑显示，不挤压名称与代码 */
.tab-stock-type {
  flex-shrink: 0;
  padding: 0 4px;
  height: 18px;
  line-height: 18px;
}

/* 未保存标记：与「已取消」标签同尺寸，不撑高页签 */
.tab-unsaved-tag {
  flex-shrink: 0;
  padding: 0 4px;
  height: 18px;
  line-height: 18px;
}

/* 渠道商取消标注：紧凑展示 */
.tab-cancelled-tag {
  flex-shrink: 0;
  padding: 0 4px;
  height: 18px;
  line-height: 18px;
}

.tab-stock-code {
  font-size: 11px;
  color: var(--text-tertiary);
}

.tab-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.tab-status-dot.unedited {
  background: var(--text-tertiary);
}

.tab-status-dot.draft {
  background: var(--warning);
}

.tab-status-dot.completed {
  background: var(--success);
}
</style>