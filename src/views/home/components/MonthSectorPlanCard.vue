<!--
 * 首页-本月主力板块模块
 * 当前月份主力板块标签 + 板块分析 + 传统板块提醒（数据来自静态 monthSectorPlan）
-->
<template>
  <BaseCard title="本月主力板块" body-padding="16px">
    <template #header>
      <el-button link type="primary" class="action-link" @click="goHotspots">查看全部</el-button>
    </template>

    <div v-if="plan" class="sector-plan">
      <div class="plan-section">
        <div class="plan-section__label">主力板块</div>
        <div class="plan-section__tags">
          <el-tag
            v-for="sector in plan.sectors"
            :key="sector"
            size="small"
            type="danger"
            effect="plain"
            class="plan-sector-tag"
          >
            {{ sector }}
          </el-tag>
        </div>
      </div>

      <div class="plan-section">
        <div class="plan-section__label">板块分析</div>
        <p class="plan-section__analysis">{{ plan.analysis }}</p>
      </div>

      <div class="plan-section">
        <div class="plan-section__label">传统板块提醒</div>
        <ul class="plan-reminders">
          <li v-for="reminder in plan.reminders" :key="reminder" class="plan-reminders__item">
            {{ reminder }}
          </li>
        </ul>
      </div>
    </div>
    <el-empty v-else description="暂无本月板块策略数据" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'MonthSectorPlanCard' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { BaseCard } from '@/components/base'
import { getMonthSectorPlan } from '@/views/investment/monthSectorPlan'

const router = useRouter()

/** 当前月份板块策略（随系统时间自动切换） */
const plan = computed(() => getMonthSectorPlan(new Date().getMonth() + 1))

/** 跳转热点风向页 */
function goHotspots() {
  router.push('/investment/hotspots')
}
</script>

<style scoped>
.sector-plan {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.plan-section__label {
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
}

.plan-section__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.plan-sector-tag {
  font-size: 12px;
}

.plan-section__analysis {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-primary);
}

.plan-reminders {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.plan-reminders__item {
  position: relative;
  padding-left: 14px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

/* 提醒项左侧圆点标记 */
.plan-reminders__item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--warning);
}
</style>
