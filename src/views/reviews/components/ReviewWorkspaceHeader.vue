<template>
  <section class="review-workspace-header">
    <div class="review-workspace-header__top">
      <div class="review-workspace-header__stock">
        <div class="review-workspace-header__title">
          <h2>{{ currentHolding?.stockName || '未选择股票' }}</h2>
          <span class="review-workspace-header__code">{{ currentHolding?.stockCode || '—' }}</span>
          <el-tag v-if="currentHolding?.personalReviewStatus === 'COMPLETED'" size="small" type="success">已完成</el-tag>
          <el-tag v-else-if="currentHolding?.personalReviewStatus === 'DRAFT'" size="small" type="warning">草稿</el-tag>
          <el-tag v-else size="small" type="info">未完成</el-tag>
        </div>
        <div class="review-workspace-header__meta">
          <span>复盘日期 {{ reviewDate || '—' }}</span>
          <span>{{ saveStatusText }}</span>
        </div>
      </div>

      <div class="review-workspace-header__progress">
        <div class="review-workspace-header__progress-item">
          <span>本只必填</span>
          <strong :class="{ 'is-warn': fillDone < fillTotal }">{{ fillDone }}/{{ fillTotal }}</strong>
        </div>
        <div class="review-workspace-header__progress-item">
          <span>整份进度</span>
          <strong>{{ completedCount }}/{{ holdingsCount }}</strong>
        </div>
        <el-button :type="pendingCount > 0 ? 'warning' : 'success'" plain @click="emit('issues')">
          待处理 {{ pendingCount }}
        </el-button>
      </div>
    </div>

    <StockTabBar
      :holdings="holdings"
      :current-index="currentIndex"
      :dirty-ids="dirtyIds"
      @select="emit('select', $event)"
    />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import StockTabBar from '@/components/reviews/StockTabBar.vue'

interface FillItem {
  key: string
  label: string
  done: boolean
}

const props = withDefaults(defineProps<{
  holdings: any[]
  currentHolding: any
  currentIndex: number
  completedCount: number
  reviewDate?: string
  savedAt?: string
  saving?: boolean
  dirty?: boolean
  /** 笔记有未保存改动的股票 id（顶部页签据此打「未保存」标记） */
  dirtyIds?: Array<number | string>
  fillItems: FillItem[]
  pendingCount: number
}>(), {
  reviewDate: '',
  savedAt: '',
  saving: false,
  dirty: false,
  dirtyIds: () => [],
  pendingCount: 0,
})

const emit = defineEmits<{
  select: [index: number]
  issues: []
}>()

const holdingsCount = computed(() => props.holdings.length)
const fillDone = computed(() => props.fillItems.filter((item) => item.done).length)
const fillTotal = computed(() => props.fillItems.length)
const saveStatusText = computed(() => {
  if (props.saving) return '保存中…'
  if (props.dirty) return '有未保存改动'
  return props.savedAt ? `已保存 ${props.savedAt}` : '本次尚未保存'
})
</script>

<style scoped>
.review-workspace-header {
  padding: 14px 16px 4px;
  border: 1px solid var(--border-light);
  border-radius: 10px;
  background: var(--bg-card, #fff);
}

.review-workspace-header__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.review-workspace-header__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.review-workspace-header__title h2 {
  margin: 0;
  font-size: 20px;
  color: var(--text-primary);
}

.review-workspace-header__code {
  color: var(--text-tertiary);
  font-family: var(--font-mono);
}

.review-workspace-header__meta {
  display: flex;
  gap: 16px;
  margin-top: 6px;
  color: var(--text-secondary);
  font-size: 12px;
}

.review-workspace-header__progress {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
}

.review-workspace-header__progress-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 64px;
  color: var(--text-secondary);
  font-size: 12px;
}

.review-workspace-header__progress-item strong {
  color: var(--text-primary);
  font-size: 17px;
}

.review-workspace-header__progress-item strong.is-warn {
  color: var(--warning);
}

@media (max-width: 760px) {
  .review-workspace-header__top {
    flex-direction: column;
  }

  .review-workspace-header__progress {
    width: 100%;
    justify-content: space-between;
  }
}
</style>
