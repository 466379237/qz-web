<!--
 * CalendarPanel 日历面板组件
 * 基于 el-calendar 封装，支持 v-model 双向绑定日期
 * 支持 dateBadges 属性传递日期角标数据
 * 支持 events 属性按优先级显示事件，带颜色和悬浮提示
 * 支持 plans 属性显示股票计划，支持状态标签和操作提示
 * 支持 #date-cell 插槽自定义日期单元格内容
 * 双击日期触发 dblclick-date 事件，单击触发 click-date 事件
-->
<template>
  <el-card shadow="never" class="calendar-panel">
    <el-calendar v-model="currentDate">
      <template #date-cell="{ data }">
        <slot name="date-cell" :data="data">
          <div
            class="calendar-cell"
            :class="{
              'calendar-cell--has-plans': datePlans[data.day]?.length,
              'is-today': isToday(data.day),
            }"
            @click.stop="handleClick(data.day)"
            @dblclick.stop="handleDblclick(data.day)"
          >
            <template v-if="deliveryMap?.has(data.day)">
              <span class="date-num date-num--delivery">{{ data.day.split('-')[2] }}</span>
              <span class="date-label date-label--delivery">{{ deliveryMap.get(data.day) }}</span>
            </template>
            <template v-else-if="holidayMap?.has(data.day)">
              <span class="date-num date-num--holiday">{{ data.day.split('-')[2] }}</span>
              <span class="date-label date-label--holiday">{{ holidayMap.get(data.day) }}</span>
            </template>
            <template v-else>
              <span class="date-num">{{ data.day.split('-')[2] }}</span>
            </template>

            <div v-if="datePlans[data.day]?.length" class="plan-list">
              <el-tooltip
                v-for="plan in visiblePlans(data.day)"
                :key="plan.id"
                placement="right"
                :show-after="300"
              >
                <template #content>
                  <div class="plan-tooltip">
                    <div><strong>{{ plan.title || plan.stockName }}</strong>{{ plan.stockCode && plan.stockCode !== 'POS_CTRL' ? ` (${plan.stockCode})` : '' }}</div>
                    <div>{{ actionLabel(plan.action) }}{{ plan.targetPrice ? ' @ ¥' + formatPrice(plan.targetPrice, plan.stockCode) : '' }}</div>
                    <div>状态：{{ statusLabel(plan.status) }}</div>
                    <div v-if="plan.note">备注：{{ plan.note }}</div>
                  </div>
                </template>
                <div
                  class="plan-item"
                  :class="[
                    `plan-item--${plan.action.toLowerCase()}`,
                    `plan-item--${plan.status.toLowerCase()}`
                  ]"
                >
                  <span class="plan-stock">{{ plan.title || plan.stockName }}</span>
                </div>
              </el-tooltip>
              <div v-if="datePlans[data.day]?.length > MAX_VISIBLE_PLANS" class="plan-more">
                +{{ datePlans[data.day].length - MAX_VISIBLE_PLANS }}
              </div>
            </div>

            <div v-if="dateEvents[data.day]?.length" class="event-list">
              <el-tooltip
                v-for="evt in visibleEvents(data.day)"
                :key="evt.id"
                placement="right"
                :show-after="300"
                :content="evt.title"
              >
                <div
                  class="event-item"
                  :style="{ color: evt.color || 'inherit' }"
                >
                  {{ evt.title }}
                </div>
              </el-tooltip>
            </div>

            <span v-if="dateBadges[data.day]" class="plan-badge">
              {{ dateBadges[data.day] }}
            </span>
          </div>
        </slot>
      </template>
    </el-calendar>
  </el-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CalendarEvent, WeeklyPlan } from '@/types'
import { formatPrice } from '@/utils/format'

const MAX_VISIBLE_EVENTS = 2
const MAX_VISIBLE_PLANS = 2

const props = withDefaults(defineProps<{
  modelValue: Date
  dateBadges?: Record<string, number>
  events?: Record<string, CalendarEvent[]>
  plans?: Record<string, WeeklyPlan[]>
  deliveryMap?: Map<string, string>
  holidayMap?: Map<string, string>
}>(), {
  dateBadges: () => ({}),
  events: () => ({}),
  plans: () => ({}),
})

const emit = defineEmits<{
  'update:modelValue': [date: Date]
  'click-date': [dateStr: string]
  'dblclick-date': [dateStr: string]
}>()

const currentDate = computed({
  get: () => props.modelValue,
  set: (val: Date) => emit('update:modelValue', val),
})

const dateEvents = computed(() => props.events)
const datePlans = computed(() => props.plans)

function visibleEvents(dateStr: string): CalendarEvent[] {
  const list = dateEvents.value[dateStr]
  if (!list) return []
  return list.slice(0, MAX_VISIBLE_EVENTS)
}

function visiblePlans(dateStr: string): WeeklyPlan[] {
  const list = datePlans.value[dateStr]
  if (!list) return []
  return list.slice(0, MAX_VISIBLE_PLANS)
}

/** 判断日期是否今天（本地 YYYY-MM-DD），用于橙底高亮，与计划浅蓝背景区分 */
function isToday(dateStr: string): boolean {
  const d = new Date()
  const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return dateStr === s
}

function actionLabel(action: string) {
  const map: Record<string, string> = { BUY: '买入', SELL: '卖出', WATCH: '关注' }
  return map[action] || action
}

function statusLabel(status: string) {
  const map: Record<string, string> = {
    PENDING: '待执行',
    EXECUTED: '已执行',
    CANCELLED: '已取消',
    SKIPPED: '已跳过',
    REVIEWED: '已复盘',
  }
  return map[status] || status
}

let clickTimer: ReturnType<typeof setTimeout> | null = null

function handleClick(dateStr: string) {
  if (clickTimer) clearTimeout(clickTimer)
  clickTimer = setTimeout(() => {
    emit('click-date', dateStr)
    clickTimer = null
  }, 200)
}

function handleDblclick(dateStr: string) {
  if (clickTimer) {
    clearTimeout(clickTimer)
    clickTimer = null
  }
  emit('dblclick-date', dateStr)
}
</script>

<style scoped>
/* ========== 日历面板容器 ========== */
.calendar-panel {
  margin-bottom: 8px;
  border-radius: var(--radius-lg);
}
/* 隐藏 el-calendar 默认头部（月份标题+翻页按钮），Calendar.vue 已有自定义工具栏 */
.calendar-panel :deep(.el-calendar__header) {
  display: none;
}
/* 星期表头样式 */
.calendar-panel :deep(.el-calendar-day) {
  height: auto;
  padding: 4px 0;
}
.calendar-panel :deep(.el-calendar__body) {
  padding: 8px 6px 6px;
}

/* ========== 单元格 ========== */
.calendar-cell {
  position: relative;
  height: 100%;
  min-height: 72px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding-top: 4px;
  cursor: pointer;
  border-radius: 6px;
  transition: background 0.2s;
}
.calendar-cell:hover {
  background: var(--bg-color-light);
}
.calendar-cell--has-plans {
  background: var(--info-light);
}
/* 当天高亮：白底 + 橙色内描边（box-shadow 替代 outline，渲染更一致），橙字数字加粗 */
.calendar-cell.is-today {
  background: #ffffff;
  box-shadow: inset 0 0 0 2px var(--warning);
}
.calendar-cell.is-today .date-num {
  color: var(--warning);
  font-weight: 700;
}

/* ========== 日期数字与标签 ========== */
.date-num {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
}
.date-num--delivery {
  color: var(--danger);
  font-weight: 700;
}
.date-num--holiday {
  color: var(--warning);
  font-weight: 700;
}
/* 交割日/节假日标签：浅色背景胶囊，提升可读性 */
.date-label {
  font-size: 10px;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  padding: 1px 4px;
  border-radius: 3px;
  margin-top: 1px;
}
.date-label--delivery {
  color: var(--danger);
  font-weight: 600;
  background: var(--danger-light);
}
.date-label--holiday {
  color: var(--warning);
  font-weight: 600;
  background: var(--warning-light);
}

/* ========== 计划数量角标 ========== */
.plan-badge {
  position: absolute;
  top: 4px;
  right: 4px;
  background: var(--info);
  color: white;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 10px;
  min-width: 16px;
  text-align: center;
  box-shadow: 0 1px 3px rgba(var(--primary-rgb), 0.3);
}

/* ========== 计划列表 ========== */
.plan-list {
  width: 100%;
  padding: 2px 2px;
  box-sizing: border-box;
}
.plan-item {
  display: flex;
  align-items: center;
  font-size: 11px;
  line-height: 1.5;
  padding: 1px 4px;
  border-radius: 4px;
  margin-bottom: 1px;
  overflow: hidden;
  border-left: 2px solid transparent;
}
.plan-stock {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 左侧色条替代纯背景，提升辨识度 */
.plan-item--buy {
  background: rgba(245, 108, 108, 0.08);
  color: var(--danger);
  border-left-color: var(--danger);
}
.plan-item--sell {
  background: rgba(103, 194, 58, 0.08);
  color: var(--success);
  border-left-color: var(--success);
}
.plan-item--watch {
  background: rgba(64, 158, 255, 0.08);
  color: var(--info);
  border-left-color: var(--info);
}
.plan-item--executed {
  opacity: 0.7;
}
.plan-item--cancelled,
.plan-item--skipped {
  opacity: 0.5;
  text-decoration: line-through;
}
.plan-item--reviewed {
  opacity: 0.8;
}
/* +N 更多指示器：居中胶囊 */
.plan-more {
  font-size: 10px;
  color: var(--text-tertiary);
  line-height: 1.4;
  text-align: center;
  padding: 0 6px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.04);
  align-self: center;
  transition: background 0.2s;
}
.plan-more:hover {
  background: rgba(0, 0, 0, 0.08);
}

/* ========== 事件列表 ========== */
.event-list {
  width: 100%;
  padding: 0 4px;
  box-sizing: border-box;
}
.event-item {
  font-size: 10px;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

/* ========== 悬浮提示 ========== */
.plan-tooltip {
  font-size: 12px;
  line-height: 1.6;
}
</style>
