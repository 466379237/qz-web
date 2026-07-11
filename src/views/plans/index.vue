<!--
 * 计划管理模块
 * 支持翻月查看、状态筛选、CRUD、状态流转
 * 使用 el-calendar 显示当月日历
 * 前端用 planYear+planMonth 传参
-->
<template>
  <div>
    <!-- 顶部操作栏：BaseCard 替换 el-card -->
    <BaseCard body-padding="20px" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 16px;">
          <el-button @click="prevMonth" text><</el-button>
          <span style="font-size: 14px; font-weight: 500;">
            {{ store.currentMonth.planYear }}年{{ store.currentMonth.planMonth }}月
          </span>
          <el-button @click="nextMonth" text>></el-button>
          <el-select v-model="store.statusFilter" placeholder="全部状态" clearable size="small" style="width: 110px;" @change="store.fetchPlans()">
            <el-option label="待执行" value="PENDING" />
            <el-option label="已执行" value="EXECUTED" />
            <el-option label="已取消" value="CANCELLED" />
          </el-select>
        </div>
      </div>
    </BaseCard>

    <!-- 日历区域 -->
    <CalendarPanel
      v-model="calendarDate"
      :date-badges="badgeMap"
      :events="eventStore.eventMap"
      :delivery-map="deliveryWarnings.deliveryMap"
      :holiday-map="holidayMap"
      @dblclick-date="handleDblclickDate"
    />

    <!-- 统计栏 -->
    <div style="display: flex; gap: 16px; margin-bottom: 12px; font-size: 12px; color: var(--text-secondary);">
      <span>本月计划: <strong>{{ store.stats.total }}</strong></span>
      <span>待执行: <strong style="color: var(--info);">{{ store.stats.pending }}</strong></span>
      <span>已执行: <strong style="color: var(--success);">{{ store.stats.executed }}</strong></span>
      <span>已取消: <strong style="color: var(--text-tertiary);">{{ store.stats.cancelled }}</strong></span>
    </div>

    <!-- 交割日预警：计算当前月附近的交割日 -->
    <div v-if="deliveryWarnings.warnings.length" class="delivery-warn">
      <span class="dt">&#9200; 本月交割日预警</span>
      <span v-for="(w, i) in deliveryWarnings.warnings" :key="i" style="margin-left: 12px;">
        {{ w.date }} {{ w.name }}
      </span>
      <span style="margin-left: 12px; color: var(--text-secondary);">建议交割日前2天降低仓位</span>
    </div>


    <!-- 日历事件弹窗 -->
    <EventDialog
      v-model="eventDialogVisible"
      :date="selectedDate"
      :events="eventStore.getEventsByDate(selectedDate)"
      @add="handleAddEvent"
      @delete="handleDeleteEvent"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { BaseCard, CalendarPanel } from '@/components/base'
import { useWeeklyPlanStore } from '@/stores/weeklyPlan'
import type { CalendarEvent } from '@/types'
import { useCalendarEventStore } from '@/stores/calendarEvent'
import EventDialog from '@/components/EventDialog.vue'
import { getHolidayMap } from '@/utils/holidays'

const store = useWeeklyPlanStore()

/* 日历事件管理 */
const eventStore = useCalendarEventStore()
const eventDialogVisible = ref(false)
const selectedDate = ref('')

// 日历日期，默认选中今天
const calendarDate = ref(new Date())

// 监听日历日期变化，同步更新 store 的月份并加载事件
watch(calendarDate, (newVal) => {
  const year = newVal.getFullYear()
  const month = newVal.getMonth() + 1
  store.setMonth(year, month)
  store.fetchPlans()
  eventStore.fetchEvents(year, month)
})

/* 生成日历角标映射（预留扩展，后续可按日期统计计划数量） */
const badgeMap = computed<Record<string, number>>(() => ({}))

/* 法定节假日数据（2025-2027） */
const holidayMap = getHolidayMap(2025, 2027)

/* 点击日历日期 */
function handleDateClick(dateStr: string) {
  // 可选：实现日期点击后的筛选逻辑
}

/* 计算当前月附近的交割日 */
const deliveryWarnings = computed(() => {
  const year = store.currentMonth.planYear
  const month = store.currentMonth.planMonth - 1 // 0-based
  const warnings: { date: string; name: string }[] = []
  const deliveryMap = new Map<string, string>() // 交割日 Map：日期 → 交割类型名称

  // 股指期货：15~21 日之间的周五
  const indexFutures = getIndexFuturesDate(year, month)
  if (indexFutures) {
    warnings.push({ date: formatDateShort(indexFutures), name: '股指期货交割日' })
    addDeliveryDates(indexFutures, '股指期货', deliveryMap)
  }

  // ETF 期权：22~28 日之间的周三
  const etfOptions = getEtfOptionsDate(year, month)
  if (etfOptions) {
    warnings.push({ date: formatDateShort(etfOptions), name: 'ETF期权交割日' })
    addDeliveryDates(etfOptions, 'ETF期权', deliveryMap)
  }

  // 富时 A50：月末倒数第 2 个工作日
  const a50 = getA50Date(year, month)
  if (a50) {
    warnings.push({ date: formatDateShort(a50), name: '富时A50交割日' })
    addDeliveryDates(a50, '富时A50', deliveryMap)
  }

  warnings.sort((a, b) => a.date.localeCompare(b.date))
  return { warnings, deliveryMap }
})

/** 获取 15~21 日之间的周五 → 股指期货交割日 */
function getIndexFuturesDate(year: number, month: number): Date | null {
  for (let day = 15; day <= 21; day++) {
    const date = new Date(year, month, day)
    if (date.getDay() === 5) return date
  }
  return null
}

/** 获取 22~28 日之间的周三 → ETF 期权交割日 */
function getEtfOptionsDate(year: number, month: number): Date | null {
  for (let day = 22; day <= 28; day++) {
    const date = new Date(year, month, day)
    if (date.getDay() === 3) return date
  }
  return null
}

/** 获取当月倒数第 2 个工作日（跳过周末） */
function getA50Date(year: number, month: number): Date | null {
  const lastDay = new Date(year, month + 1, 0) // 月末最后一天
  let lastTradeDay = new Date(lastDay)
  // 找到月末最后一个交易日
  while (lastTradeDay.getDay() === 0 || lastTradeDay.getDay() === 6) {
    lastTradeDay.setDate(lastTradeDay.getDate() - 1)
  }
  // 往前推 1 个交易日
  lastTradeDay.setDate(lastTradeDay.getDate() - 1)
  while (lastTradeDay.getDay() === 0 || lastTradeDay.getDay() === 6) {
    lastTradeDay.setDate(lastTradeDay.getDate() - 1)
  }
  return lastTradeDay
}

/** 将交割日及前 2 天（共 3 天）加入 Map，键为 YYYY-MM-DD，值为交割类型名称 */
function addDeliveryDates(deliveryDate: Date, name: string, map: Map<string, string>) {
  const d = new Date(deliveryDate)
  for (let i = 2; i >= 0; i--) {
    const copy = new Date(d)
    copy.setDate(d.getDate() - i)
    const y = copy.getFullYear()
    const m = String(copy.getMonth() + 1).padStart(2, '0')
    const day = String(copy.getDate()).padStart(2, '0')
    map.set(`${y}-${m}-${day}`, name)
  }
}

function formatDateShort(date: Date): string {
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')
  return `${month}/${day} ${['日', '一', '二', '三', '四', '五', '六'][date.getDay()]}`
}

onMounted(() => {
  store.fetchPlans()
  const now = new Date()
  eventStore.fetchEvents(now.getFullYear(), now.getMonth() + 1)
})

/** 双击日历日期：打开事件管理弹窗 */
function handleDblclickDate(dateStr: string) {
  selectedDate.value = dateStr
  eventDialogVisible.value = true
}

/** 添加日历事件 */
function handleAddEvent(data: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>) {
  eventStore.addEvent(data)
}

/** 删除日历事件 */
function handleDeleteEvent(id: number) {
  eventStore.deleteEvent(id)
}

function prevMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth <= 1) {
    store.setMonth(planYear - 1, 12)
  } else {
    store.setMonth(planYear, planMonth - 1)
  }
  store.fetchPlans()
}

function nextMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth >= 12) {
    store.setMonth(planYear + 1, 1)
  } else {
    store.setMonth(planYear, planMonth + 1)
  }
  store.fetchPlans()
}
</script>

<style scoped>
.delivery-warn {
  border-left: 3px solid var(--warning);
  padding: 8px 12px;
  background: var(--warning-light);
  border-radius: 4px;
  margin-bottom: 12px;
  font-size: 12px;
}
.delivery-warn .dt {
  font-weight: 500;
  color: var(--warning);
}
.action-link {
  font-size: 12px;
  color: var(--info);
  cursor: pointer;
}

</style>
