<!--
 * 首页-待办计划模块
 * 展示本周 status=PENDING 的周计划（操作方向/股票/目标价/优先级）
-->
<template>
  <BaseCard title="待办计划" body-padding="0">
    <template #header>
      <el-tag size="small" :type="plans.length ? 'danger' : 'info'" effect="plain">共 {{ plans.length }} 项</el-tag>
      <el-button link type="primary" class="action-link" @click="goCalendar">去计划日历</el-button>
    </template>

    <div v-if="plans.length" class="plan-list">
      <div v-for="plan in plans" :key="plan.id" class="plan-item">
        <el-tag size="small" :type="actionTagType(plan.action)" effect="light">
          {{ actionLabel(plan.action) }}
        </el-tag>
        <div class="plan-item__info">
          <div class="plan-item__name">
            <!-- 优先显示 title -->
            <span class="plan-item__stock">{{ plan.title || plan.stockName || '-' }}</span>
            <!-- 只有当有股票代码且不是 POS_CTRL 时才显示 -->
            <span v-if="plan.stockCode && plan.stockCode !== 'POS_CTRL'" class="plan-item__code">{{ plan.stockCode }}</span>
          </div>
          <!-- 计划内容：content 优先，无则回退 note，单行省略展示部分内容 -->
          <div class="plan-item__content" v-if="plan.content || plan.note">
            {{ plan.content || plan.note }}
          </div>
          <div class="plan-item__meta">
            <span v-if="plan.targetPrice != null">目标价 {{ plan.targetPrice }}</span>
            <span v-if="plan.planDate">{{ formatDate(plan.planDate) }}</span>
          </div>
        </div>
        <span class="plan-item__priority" :class="priorityClass(plan.priority)">{{ priorityLabel(plan.priority) }}</span>
      </div>
    </div>
    <el-empty v-else description="未来7天暂无待办计划" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'PendingPlansCard' })

import { useRouter } from 'vue-router'
import { BaseCard } from '@/components/base'
import { formatDate } from '@/utils/format'
import type { WeeklyPlan } from '@/types'

const props = defineProps<{
  /** 本周待办计划（PENDING） */
  plans: WeeklyPlan[]
}>()

const router = useRouter()

/** 操作方向文案 */
function actionLabel(action: WeeklyPlan['action']): string {
  return { BUY: '买入', SELL: '卖出', WATCH: '关注' }[action] || action
}

/** 操作方向标签类型（A股红涨绿跌：买入红 / 卖出绿 / 关注蓝） */
function actionTagType(action: WeeklyPlan['action']): 'danger' | 'success' | 'primary' {
  const map: Record<WeeklyPlan['action'], 'danger' | 'success' | 'primary'> = {
    BUY: 'danger',
    SELL: 'success',
    WATCH: 'primary',
  }
  return map[action] || 'primary'
}

/** 优先级文案 */
function priorityLabel(priority?: number): string {
  return { 1: '高', 2: '中', 3: '低' }[priority || 2] || '中'
}

/** 优先级样式：高=红、中=橙、低=灰 */
function priorityClass(priority?: number): string {
  return { 1: 'priority-high', 2: 'priority-mid', 3: 'priority-low' }[priority || 2] || 'priority-mid'
}

/** 跳转计划日历 */
function goCalendar() {
  router.push('/plans/calendar')
}
</script>

<style scoped>
.plan-list {
  padding: 4px 0;
}

.plan-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 10px;
  border-bottom: 1px solid var(--border-light);
}

.plan-item:last-child {
  border-bottom: none;
}

.plan-item__info {
  flex: 1;
  min-width: 0;
}

.plan-item__name {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.plan-item__stock {
  font-weight: 500;
}

.plan-item__code {
  font-size: 12px;
  color: var(--text-secondary);
}

.plan-item__content {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plan-item__meta {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary);
}

.plan-item__meta span + span::before {
  content: '·';
  margin: 0 4px;
}

.plan-item__priority {
  font-size: 12px;
}

.priority-high {
  color: var(--rise);
}

.priority-mid {
  color: #f59e0b;
}

.priority-low {
  color: var(--text-tertiary);
}
</style>
