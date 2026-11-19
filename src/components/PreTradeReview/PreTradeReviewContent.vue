<!--
 * 交易前复习内容（遮罩内只读渲染）
 * 一次只渲染一条，按「知道了」逐条推进；内容为纯文本，用 white-space: pre-wrap 保留换行，
 * 不使用 v-html，避免管理员录入内容带来的 XSS 风险。
-->
<template>
  <div class="ptr-content">
    <article v-if="item" class="ptr-content__item">
      <h3 class="ptr-content__category" :class="categoryClass">{{ categoryLabel }}</h3>
      <h4 class="ptr-content__title">{{ item.title }}</h4>
      <p class="ptr-content__text">{{ item.content }}</p>
    </article>

    <p v-else class="ptr-content__empty">暂无复习内容</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PreTradeReviewContentItem } from '@/types/preTradeReview'

defineOptions({ name: 'PreTradeReviewContent' })

const props = defineProps<{
  item: PreTradeReviewContentItem | null
}>()

const categoryLabel = computed(() => (props.item?.category === 'RULE' ? '交易规则' : '惨案教训'))
const categoryClass = computed(() =>
  props.item?.category === 'RULE' ? 'ptr-content__category--rule' : 'ptr-content__category--lesson',
)
</script>

<style scoped>
.ptr-content {
  color: var(--text-primary);
}

.ptr-content__category {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}

.ptr-content__category::before {
  content: '';
  width: 3px;
  height: 14px;
  border-radius: 2px;
}

.ptr-content__category--lesson::before {
  background: var(--danger);
}

.ptr-content__category--rule::before {
  background: var(--success);
}

.ptr-content__item {
  padding: 10px 12px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius);
  background: var(--bg-main);
}

.ptr-content__title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.ptr-content__text {
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}

.ptr-content__empty {
  padding: 24px 0;
  text-align: center;
  font-size: 13px;
  color: var(--text-tertiary);
}
</style>
