<template>
  <!-- 关联计划卡片：放在持仓卡片末尾 -->
  <div class="collapse-card plan-review-card" data-toc-key="planReview">
    <div class="collapse-card__header" @click="toggleSection('planReview')">
      <span class="collapse-card__title">
        关联计划
        <el-badge
          v-if="pendingReviewPlans.length > 0"
          :value="pendingReviewPlans.length"
          type="danger"
          class="plan-badge"
        />
      </span>
      <div class="collapse-card__actions">
        <el-button size="small" type="primary" @click.stop="handleAddPlan">
          <el-icon><Plus /></el-icon> 添加计划
        </el-button>
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.planReview }">
          <ArrowDown />
        </el-icon>
      </div>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.planReview" class="collapse-card__body">
        <!-- 加载中 -->
        <div v-if="stockPlansLoading" class="plan-loading">
          <el-skeleton :rows="3" animated />
        </div>

        <!-- 空状态 -->
        <el-empty
          v-else-if="currentStockPlans.length === 0"
          description="该股票暂无关联计划"
          :image-size="60"
        >
          <el-button type="primary" size="small" @click="handleAddPlan">添加计划</el-button>
        </el-empty>

        <template v-else>
          <!-- 待复盘组 -->
          <div v-if="pendingReviewPlans.length > 0" class="plan-group">
            <div class="plan-group__title">待复盘（{{ pendingReviewPlans.length }}）</div>
            <div
              v-for="plan in pendingReviewPlans"
              :key="plan.id"
              class="plan-item"
            >
              <div class="plan-item__main">
                <div class="plan-item__header">
                  <el-tag :type="actionTagType(plan.action)" size="small" effect="light">
                    {{ actionLabel(plan.action) }}
                  </el-tag>
                  <span v-if="plan.targetPrice" class="plan-item__price">¥{{ formatPrice(plan.targetPrice, plan.stockCode || currentHolding?.stockCode) }} 目标价</span>
                  <span class="plan-item__date">📅 {{ normalizePlanDate(plan.planDate) }}</span>
                  <el-tag :type="planStatusTagType(plan.status)" size="small" effect="plain">
                    {{ planStatusLabel(plan.status) }}
                  </el-tag>
                </div>
                <div v-if="plan.content" class="plan-item__content">{{ plan.content }}</div>
              </div>
              <el-button size="small" type="primary" @click="handleReviewPlan(plan)">复盘</el-button>
            </div>
          </div>

          <!-- 已复盘组（默认折叠） -->
          <div v-if="reviewedPlans.length > 0" class="plan-group plan-group--reviewed">
            <el-collapse v-model="reviewedPlansCollapsed">
              <el-collapse-item name="reviewed">
                <template #title>
                  <span class="plan-group__title">已复盘（{{ reviewedPlans.length }}）</span>
                </template>
                <div
                  v-for="plan in reviewedPlans"
                  :key="plan.id"
                  class="plan-item plan-item--reviewed"
                >
                  <div class="plan-item__main">
                    <div class="plan-item__header">
                      <el-tag :type="actionTagType(plan.action)" size="small" effect="light">
                        {{ actionLabel(plan.action) }}
                      </el-tag>
                      <span class="plan-item__date">📅 {{ normalizePlanDate(plan.planDate) }}</span>
                      <el-tag type="success" size="small" effect="plain">已复盘</el-tag>
                      <el-tag :type="plan.targetReached ? 'success' : 'danger'" size="small">
                        {{ plan.targetReached ? '✓ 已达标' : '✗ 未达标' }}
                      </el-tag>
                      <span
                        v-if="!plan.targetReached && plan.completionRate != null"
                        class="plan-item__completion"
                      >
                        完成度 {{ plan.completionRate }}%
                      </span>
                    </div>
                    <div v-if="plan.reviewNote" class="plan-item__content">{{ plan.reviewNote }}</div>
                  </div>
                  <el-button size="small" link @click="handleViewReviewedPlan(plan)">查看详情</el-button>
                </div>
              </el-collapse-item>
            </el-collapse>
          </div>

          <!-- 引导提示：有待复盘计划时提醒先完成计划复盘 -->
          <div v-if="pendingReviewPlans.length > 0" class="plan-review-tip">
            请先完成待复盘计划后再进入下一只
          </div>
        </template>
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'PlanReviewCard' })

import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowDown, Plus } from '@element-plus/icons-vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import {
  actionLabel, actionTagType, planStatusLabel, planStatusTagType, formatPrice,
} from '../reviewFormatters'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, toggleSection,
  stockPlansLoading, currentStockPlans, pendingReviewPlans, reviewedPlans, normalizePlanDate,
  handleAddPlan, handleReviewPlan,
  currentHolding,
} = usePersonalReviewContext()

/** 已复盘组折叠状态（默认折叠） */
const reviewedPlansCollapsed = ref([])

/** 查看已复盘计划详情（只读提示，已复盘计划不可修改） */
function handleViewReviewedPlan(plan) {
  const completion = plan.completionRate != null ? `，完成度 ${plan.completionRate}%` : ''
  ElMessage.info(`已复盘计划不可修改：${plan.targetReached ? '已达标' : '未达标'}${completion}`)
}
</script>

<style scoped>
@import './collapseCard.css';

/* ===== 关联计划卡片 ===== */
.plan-review-card {
  margin-bottom: 6px;
}

.plan-badge {
  margin-left: 8px;
}

.plan-loading {
  padding: 8px;
}

.plan-group {
  margin-bottom: 6px;
}

.plan-group__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  margin-bottom: 8px;
  padding: 4px 0;
}

.plan-group--reviewed {
  border-top: 1px dashed var(--border-lighter, var(--border));
  padding-top: 8px;
}

.plan-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px;
  margin-bottom: 8px;
  background: var(--fill-color-light, #fafafa);
  border-radius: 4px;
  border: 1px solid var(--border-lighter, var(--border));
}

.plan-item--reviewed {
  background: var(--fill-color-lighter, #f9fafb);
  opacity: 0.85;
}

.plan-item__main {
  flex: 1;
  min-width: 0;
}

.plan-item__header {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.plan-item__price {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
}

.plan-item__date {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

.plan-item__completion {
  font-size: 12px;
  color: var(--el-color-warning, var(--warning));
  font-weight: 600;
}

.plan-item__content {
  font-size: 12px;
  color: var(--text-regular, var(--text-secondary));
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.plan-review-tip {
  margin-top: 8px;
  padding: 8px 6px;
  font-size: 12px;
  color: var(--el-color-warning, var(--warning));
  background: var(--el-color-warning-light-9, #fdf6ec);
  border-radius: 4px;
  text-align: center;
  font-style: italic;
}
</style>
