<!--
 * 首页-哪些股票需要关注模块
 * 展示关注列表 WATCHING 状态的股票（含 AI 测评摘要）
-->
<template>
  <BaseCard title="哪些股票需要关注" body-padding="0">
    <template #header>
      <el-button link type="primary" class="action-link" @click="goWatchlist">查看全部</el-button>
    </template>

    <div v-if="stocks.length" class="watch-list">
      <div v-for="stock in stocks" :key="stock.id" class="watch-item" @click="goWatchlist">
        <div class="watch-item__head">
          <span class="watch-item__name">{{ stock.stockName }}</span>
          <span class="watch-item__code">{{ stock.stockCode }}</span>
          <span v-if="stock.evaluatedAt" class="watch-item__time">测评 {{ formatDate(stock.evaluatedAt) }}</span>
        </div>
        <div v-if="stock.aiSummary" class="watch-item__summary" :title="stock.aiSummary">
          {{ stock.aiSummary }}
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无关注股票" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'WatchStocksCard' })

import { useRouter } from 'vue-router'
import { formatDate } from '@/utils/format'
import { BaseCard } from '@/components/base'
import type { HomeWatchStock } from '@/types'

const props = defineProps<{
  /** 关注股票（WATCHING） */
  stocks: HomeWatchStock[]
}>()

const router = useRouter()

/** 跳转关注股票页 */
function goWatchlist() {
  router.push('/investment/stocks')
}
</script>

<style scoped>
.watch-list {
  padding: 4px 0;
}

.watch-item {
  padding: 10px 10px;
  border-bottom: 1px solid var(--border-light);
  cursor: pointer;
}

.watch-item:last-child {
  border-bottom: none;
}

.watch-item:hover {
  background: var(--info-light);
}

.watch-item__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.watch-item__name {
  font-weight: 500;
}

.watch-item__code {
  font-size: 12px;
  color: var(--text-secondary);
}

.watch-item__time {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-tertiary);
}

.watch-item__summary {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
