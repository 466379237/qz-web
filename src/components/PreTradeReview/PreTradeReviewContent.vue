<!--
 * 交易前复习内容（遮罩内只读渲染）
 * 分「惨案教训 / 交易规则」两段展示；内容为纯文本，用 white-space: pre-wrap 保留换行，
 * 不使用 v-html，避免管理员录入内容带来的 XSS 风险。
-->
<template>
  <div class="ptr-content">
    <section v-if="lessonItems.length" class="ptr-content__group">
      <h3 class="ptr-content__heading ptr-content__heading--lesson">惨案教训</h3>
      <article v-for="item in lessonItems" :key="item.id" class="ptr-content__item">
        <h4 class="ptr-content__title">{{ item.title }}</h4>
        <p class="ptr-content__text">{{ item.content }}</p>
      </article>
    </section>

    <section v-if="ruleItems.length" class="ptr-content__group">
      <h3 class="ptr-content__heading ptr-content__heading--rule">交易规则</h3>
      <article v-for="item in ruleItems" :key="item.id" class="ptr-content__item">
        <h4 class="ptr-content__title">{{ item.title }}</h4>
        <p class="ptr-content__text">{{ item.content }}</p>
      </article>
    </section>

    <p v-if="!lessonItems.length && !ruleItems.length" class="ptr-content__empty">暂无复习内容</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PreTradeReviewContentItem } from '@/types/preTradeReview'

defineOptions({ name: 'PreTradeReviewContent' })

const props = defineProps<{
  items: PreTradeReviewContentItem[]
}>()

/** 统一按 sortOrder 升序；后端已排序，这里兜底避免维护页拖拽/并发写入后顺序错乱 */
function sortByOrder(list: PreTradeReviewContentItem[]) {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder)
}

const lessonItems = computed(() => sortByOrder(props.items.filter((item) => item.category === 'LESSON')))
const ruleItems = computed(() => sortByOrder(props.items.filter((item) => item.category === 'RULE')))
</script>

<style scoped>
.ptr-content {
  color: var(--text-primary);
}

.ptr-content__group + .ptr-content__group {
  margin-top: 16px;
}

.ptr-content__heading {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}

.ptr-content__heading::before {
  content: '';
  width: 3px;
  height: 14px;
  border-radius: 2px;
}

.ptr-content__heading--lesson::before {
  background: var(--danger);
}

.ptr-content__heading--rule::before {
  background: var(--success);
}

.ptr-content__item {
  padding: 10px 12px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius);
  background: var(--bg-main);
}

.ptr-content__item + .ptr-content__item {
  margin-top: 8px;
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
