<!--
 * 首页-本月主力板块模块
 * 当前月份主力板块标签 + 板块分析 + 传统板块提醒（数据来自静态 monthSectorPlan）
 * 高热度板块：与 /investment/month-sectors 同源（GET /monthly-sectors/heat），按热度降序前 10
-->
<template>
  <BaseCard title="本月主力板块" body-padding="8px">
    <template #header>
      <el-button link type="primary" class="action-link" @click="goSelect">去选择</el-button>
      <el-button link type="primary" class="action-link" @click="goHeat">查看板块热度</el-button>
    </template>

    <!-- 本月投资板块：用户按月选择（数据来自 /api/v1/monthly-sectors） -->
    <div class="plan-section">
      <div class="plan-section__label">本月投资板块</div>
      <div v-if="selections.length" class="plan-section__tags">
        <el-tag
          v-for="item in selections"
          :key="item.id"
          size="small"
          type="danger"
          effect="plain"
          class="plan-sector-tag"
        >
          {{ item.conceptName }}
        </el-tag>
      </div>
      <el-empty v-else description="本月尚未设置投资板块" :image-size="60">
        <el-button type="primary" size="small" @click="goSelect">立即设置</el-button>
      </el-empty>
    </div>

    <!-- 高热度板块：与 month-sectors 页同源热度积分，按热度降序前 10 -->
    <div class="plan-section">
      <div class="plan-section__label">高热度板块</div>
      <p class="hotspot-meta">板块热度积分 · 按热度降序前 10</p>
      <div v-if="heatRows.length" class="month-list">
        <div v-for="(row, idx) in heatRows" :key="row.conceptId" class="month-item">
          <span class="month-item__rank" :class="`rank-${idx + 1}`">{{ idx + 1 }}</span>
          <span class="month-item__name">{{ row.name }}</span>
          <div class="month-item__bar">
            <div
              class="month-item__bar-fill"
              :class="row.heat >= 0 ? 'bar-up' : 'bar-down'"
              :style="{ width: barWidth(row.heat) }"
            />
          </div>
          <span class="month-item__value" :class="row.heat >= 0 ? 'pct-up' : 'pct-down'">
            {{ formatHeat(row.heat) }}
          </span>
        </div>
      </div>
      <el-empty v-else description="暂无板块热度数据" :image-size="60" />
    </div>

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

import { ref, computed, onMounted, onActivated } from 'vue'
import { useRouter } from 'vue-router'
import { BaseCard } from '@/components/base'
import { getMonthSectorPlan } from '@/views/investment/monthSectorPlan'
import { getMonthlySectorSelections, getMonthlySectorHeat } from '@/api/monthlySector'
import type { MonthlySectorSelectionItem, SectorHeatItem } from '@/types'

const router = useRouter()

/** 当前月份板块策略（随系统时间自动切换） */
const plan = computed(() => getMonthSectorPlan(new Date().getMonth() + 1))

/** 本月已选投资板块（用户按月选择，合并自原「本月投资板块」卡片） */
const selections = ref<MonthlySectorSelectionItem[]>([])

/** 板块热度列表（与 month-sectors 页同一接口，保证数据同步） */
const heatList = ref<SectorHeatItem[]>([])

/** 高热度板块行：仅热度 > 0，按热度降序取前 10（映射后 heat 收窄为 number） */
const heatRows = computed(() =>
  heatList.value
    .filter((item): item is SectorHeatItem & { heat: number } => item.heat != null && item.heat > 0)
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 10)
    .map((item) => ({ conceptId: item.conceptId, name: item.name, heat: item.heat }))
)

/** 热度积分文案：保留 1 位小数带符号（与 month-sectors 页一致） */
function formatHeat(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}`
}

/** 条形宽度：按热度绝对值归一化到 10%~100%（以展示列表最大绝对值为基准） */
function barWidth(value: number): string {
  const maxAbs = Math.max(...heatRows.value.map((r) => Math.abs(r.heat ?? 0)), 1)
  const ratio = Math.abs(value) / maxAbs
  return `${Math.max(10, Math.min(100, ratio * 100))}%`
}

/** 拉取当月已选投资板块 */
async function fetchSelections() {
  const now = new Date()
  try {
    const res = await getMonthlySectorSelections({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
    })
    selections.value = res.data || []
  } catch {
    selections.value = []
  }
}

/** 拉取板块热度（失败置空，不阻断卡片其他区块） */
async function fetchHeat() {
  try {
    const res = await getMonthlySectorHeat()
    heatList.value = res.data || []
  } catch {
    heatList.value = []
  }
}

/** 加载卡片数据（投资板块 + 热度） */
function loadCardData() {
  fetchSelections()
  fetchHeat()
}

/** 跳转本月投资板块选择页 */
function goSelect() {
  router.push('/investment/month-sectors')
}

/** 跳转板块热度页（热度数据原生页面） */
function goHeat() {
  router.push('/investment/month-sectors')
}

onMounted(loadCardData)
// keep-alive 激活时刷新：从选择页保存返回后立即展示最新板块与热度
onActivated(loadCardData)
</script>

<style scoped>
.sector-plan {
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  padding-left: 7px;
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

/* ===== 高热度板块排行（复用原本月热点样式） ===== */
.hotspot-meta {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.month-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.month-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}

.month-item__rank {
  width: 18px;
  height: 18px;
  line-height: 18px;
  text-align: center;
  border-radius: 4px;
  font-size: 11px;
  color: #fff;
  background: var(--border);
  flex-shrink: 0;
}

.month-item__rank.rank-1 {
  background: var(--rise);
}

.month-item__rank.rank-2 {
  background: #f59e0b;
}

.month-item__rank.rank-3 {
  background: #3b82f6;
}

.month-item__name {
  width: 90px;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.month-item__bar {
  flex: 1;
  height: 10px;
  background: var(--border-light);
  border-radius: 5px;
  overflow: hidden;
}

.month-item__bar-fill {
  height: 100%;
  border-radius: 5px;
}

.bar-up {
  background: var(--rise);
}

.bar-down {
  background: var(--fall);
}

.month-item__value {
  width: 72px;
  text-align: right;
  flex-shrink: 0;
  font-weight: 500;
}

.pct-up {
  color: var(--rise);
}

.pct-down {
  color: var(--fall);
}
</style>
