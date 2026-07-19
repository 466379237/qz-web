<!--
 * 计划管理模块
 * 支持翻月查看、状态筛选、CRUD、状态流转、复盘功能
 * 使用 el-calendar 显示当月日历，单击日期查看/管理计划，双击管理事件
-->
<template>
  <div>
    <BaseCard body-padding="20px" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 16px;">
          <el-button @click="prevMonth" text><</el-button>
          <span style="font-size: 14px; font-weight: 500;">
            {{ store.currentMonth.planYear }}年{{ store.currentMonth.planMonth }}月
          </span>
          <el-button @click="nextMonth" text>></el-button>
          <el-button @click="goToday" text size="small">今天</el-button>
          <el-select v-model="store.statusFilter" placeholder="全部状态" clearable size="small" style="width: 110px;" @change="store.fetchPlans()">
            <el-option label="待执行" value="PENDING" />
            <el-option label="已执行" value="EXECUTED" />
            <el-option label="已复盘" value="REVIEWED" />
            <el-option label="已取消" value="CANCELLED" />
            <el-option label="已跳过" value="SKIPPED" />
          </el-select>
        </div>
        <el-button type="primary" size="small" @click="openAddDialog()">
          新增计划
        </el-button>
      </div>
    </BaseCard>

    <CalendarPanel
      v-model="calendarDate"
      :date-badges="badgeMap"
      :events="eventStore.eventMap"
      :plans="planMap"
      :delivery-map="deliveryWarnings.deliveryMap"
      :holiday-map="holidayMap"
      @click-date="handleDateClick"
      @dblclick-date="handleDblclickDate"
    />

    <div style="display: flex; gap: 16px; margin-bottom: 12px; font-size: 12px; color: var(--text-secondary); flex-wrap: wrap;">
      <span>本月计划: <strong>{{ store.stats.total }}</strong></span>
      <span>待执行: <strong style="color: var(--warning);">{{ store.stats.pending }}</strong></span>
      <span>已执行: <strong style="color: var(--success);">{{ store.stats.executed }}</strong></span>
      <span>已复盘: <strong style="color: var(--info);">{{ store.stats.reviewed }}</strong></span>
      <span>已取消: <strong style="color: var(--text-tertiary);">{{ store.stats.cancelled }}</strong></span>
      <span>已跳过: <strong style="color: var(--text-tertiary);">{{ store.stats.skipped }}</strong></span>
    </div>

    <div v-if="deliveryWarnings.warnings.length" class="delivery-warn">
      <span class="dt">&#9200; 本月交割日预警</span>
      <span v-for="(w, i) in deliveryWarnings.warnings" :key="i" style="margin-left: 12px;">
        {{ w.date }} {{ w.name }}
      </span>
      <span style="margin-left: 12px; color: var(--text-secondary);">建议交割日前2天降低仓位</span>
    </div>

    <EventDialog
      v-model="eventDialogVisible"
      :date="selectedDate"
      :events="eventStore.getEventsByDate(selectedDate)"
      @add="handleAddEvent"
      @delete="handleDeleteEvent"
    />

    <PlanListDialog
      v-model="planListVisible"
      :date="selectedDate"
      :plans="selectedDatePlans"
      @add="openAddDialog"
      @edit="openEditDialog"
      @delete="handleDeletePlan"
      @update-status="handleUpdateStatus"
      @review="openReviewDialog"
      @view-review="openViewReviewDialog"
    />

    <WeeklyPlanDialog
      v-model="planDialogVisible"
      :plan="editingPlan"
      :default-date="selectedDate"
      @confirm="handlePlanConfirm"
    />

    <ReviewPlanDialog
      v-model="reviewDialogVisible"
      :plan="reviewingPlan"
      @confirm="handleReviewConfirm"
    />

    <el-dialog
      v-model="viewReviewVisible"
      title="复盘详情"
      width="450px"
    >
      <div v-if="viewingPlan" class="review-detail">
        <el-descriptions :column="1" border size="small">
          <el-descriptions-item label="股票">
            {{ viewingPlan.stockName }} ({{ viewingPlan.stockCode }})
          </el-descriptions-item>
          <el-descriptions-item label="目标达成">
            <el-tag v-if="viewingPlan.targetReached" type="success" size="small">已达到目标</el-tag>
            <el-tag v-else type="danger" size="small">未达到目标</el-tag>
          </el-descriptions-item>
          <el-descriptions-item v-if="viewingPlan.targetPrice" label="目标价格">
            ¥{{ viewingPlan.targetPrice?.toFixed(3) }}
          </el-descriptions-item>
          <el-descriptions-item v-if="viewingPlan.actualPrice" label="实际价格">
            ¥{{ viewingPlan.actualPrice?.toFixed(3) }}
          </el-descriptions-item>
          <el-descriptions-item v-if="viewingPlan.reviewedAt" label="复盘时间">
            {{ formatDateTime(viewingPlan.reviewedAt) }}
          </el-descriptions-item>
        </el-descriptions>
        <div v-if="viewingPlan.reviewNote" class="review-note">
          <div style="font-weight: 500; margin-bottom: 6px;">复盘备注：</div>
          <div>{{ viewingPlan.reviewNote }}</div>
        </div>
      </div>
      <template #footer>
        <el-button type="primary" @click="viewReviewVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { BaseCard, CalendarPanel } from '@/components/base'
import { useWeeklyPlanStore } from '@/stores/weeklyPlan'
import type { WeeklyPlan, WeeklyPlanDto, ReviewPlanDto, CalendarEvent } from '@/types'
import { useCalendarEventStore } from '@/stores/calendarEvent'
import EventDialog from '@/components/EventDialog.vue'
import WeeklyPlanDialog from './WeeklyPlanDialog.vue'
import PlanListDialog from './PlanListDialog.vue'
import ReviewPlanDialog from './ReviewPlanDialog.vue'
// @ts-ignore - holidays.js 无类型声明
import { getHolidayMap } from '@/utils/holidays'

const store = useWeeklyPlanStore()
const eventStore = useCalendarEventStore()

const eventDialogVisible = ref(false)
const planListVisible = ref(false)
const planDialogVisible = ref(false)
const reviewDialogVisible = ref(false)
const viewReviewVisible = ref(false)
const selectedDate = ref('')
const editingPlan = ref<WeeklyPlan | null>(null)
const reviewingPlan = ref<WeeklyPlan | null>(null)
const viewingPlan = ref<WeeklyPlan | null>(null)

const calendarDate = ref(new Date())

watch(calendarDate, (newVal) => {
  const year = newVal.getFullYear()
  const month = newVal.getMonth() + 1
  store.setMonth(year, month)
  store.fetchPlans()
  eventStore.fetchEvents(year, month)
})

const planMap = computed<Record<string, WeeklyPlan[]>>(() => {
  const map: Record<string, WeeklyPlan[]> = {}
  for (const plan of store.plans) {
    if (plan.planDate) {
      // 标准化日期 key：后端返回的 planDate 可能是 ISO 格式 "2026-07-20T00:00:00.000Z"
      // 需截取前 10 位变为 "2026-07-20" 以匹配 el-calendar 的 data.day 格式
      const dateKey = plan.planDate.slice(0, 10)
      if (!map[dateKey]) map[dateKey] = []
      map[dateKey].push(plan)
    }
  }
  return map
})

const badgeMap = computed<Record<string, number>>(() => {
  const map: Record<string, number> = {}
  for (const date in planMap.value) {
    map[date] = planMap.value[date].length
  }
  return map
})

const selectedDatePlans = computed(() => {
  return planMap.value[selectedDate.value] || []
})

const holidayMap = getHolidayMap(2025, 2027)

function handleDateClick(dateStr: string) {
  selectedDate.value = dateStr
  planListVisible.value = true
}

const deliveryWarnings = computed(() => {
  const year = store.currentMonth.planYear
  const month = store.currentMonth.planMonth - 1
  const warnings: { date: string; name: string }[] = []
  const deliveryMap = new Map<string, string>()

  const indexFutures = getIndexFuturesDate(year, month)
  if (indexFutures) {
    warnings.push({ date: formatDateShort(indexFutures), name: '股指期货交割日' })
    addDeliveryDates(indexFutures, '股指期货', deliveryMap)
  }

  const etfOptions = getEtfOptionsDate(year, month)
  if (etfOptions) {
    warnings.push({ date: formatDateShort(etfOptions), name: 'ETF期权交割日' })
    addDeliveryDates(etfOptions, 'ETF期权', deliveryMap)
  }

  const a50 = getA50Date(year, month)
  if (a50) {
    warnings.push({ date: formatDateShort(a50), name: '富时A50交割日' })
    addDeliveryDates(a50, '富时A50', deliveryMap)
  }

  warnings.sort((a, b) => a.date.localeCompare(b.date))
  return { warnings, deliveryMap }
})

function getIndexFuturesDate(year: number, month: number): Date | null {
  for (let day = 15; day <= 21; day++) {
    const date = new Date(year, month, day)
    if (date.getDay() === 5) return date
  }
  return null
}

function getEtfOptionsDate(year: number, month: number): Date | null {
  for (let day = 22; day <= 28; day++) {
    const date = new Date(year, month, day)
    if (date.getDay() === 3) return date
  }
  return null
}

function getA50Date(year: number, month: number): Date | null {
  const lastDay = new Date(year, month + 1, 0)
  let lastTradeDay = new Date(lastDay)
  while (lastTradeDay.getDay() === 0 || lastTradeDay.getDay() === 6) {
    lastTradeDay.setDate(lastTradeDay.getDate() - 1)
  }
  lastTradeDay.setDate(lastTradeDay.getDate() - 1)
  while (lastTradeDay.getDay() === 0 || lastTradeDay.getDay() === 6) {
    lastTradeDay.setDate(lastTradeDay.getDate() - 1)
  }
  return lastTradeDay
}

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

function formatDateTime(dateStr: string): string {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

onMounted(() => {
  store.fetchPlans()
  const now = new Date()
  eventStore.fetchEvents(now.getFullYear(), now.getMonth() + 1)
})

function handleDblclickDate(dateStr: string) {
  selectedDate.value = dateStr
  eventDialogVisible.value = true
}

function handleAddEvent(data: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>) {
  eventStore.addEvent(data)
}

function handleDeleteEvent(id: number) {
  eventStore.deleteEvent(id)
}

function openAddDialog(date?: string) {
  editingPlan.value = null
  if (date) selectedDate.value = date
  planListVisible.value = false
  planDialogVisible.value = true
}

function openEditDialog(plan: WeeklyPlan) {
  editingPlan.value = plan
  planListVisible.value = false
  planDialogVisible.value = true
}

async function handlePlanConfirm(data: WeeklyPlanDto) {
  try {
    if (editingPlan.value) {
      await store.updatePlan(editingPlan.value.id, data)
      ElMessage.success('计划更新成功')
    } else {
      await store.createPlan(data)
      ElMessage.success('计划创建成功')
    }
    planDialogVisible.value = false
    editingPlan.value = null
  } catch (e: any) {
    ElMessage.error(e.message || '操作失败')
  }
}

async function handleDeletePlan(planId: number) {
  try {
    await store.deletePlan(planId)
    ElMessage.success('计划已删除')
  } catch (e: any) {
    ElMessage.error(e.message || '删除失败')
  }
}

async function handleUpdateStatus(planId: number, status: string) {
  try {
    await store.updatePlanStatus(planId, status)
    ElMessage.success('状态已更新')
  } catch (e: any) {
    ElMessage.error(e.message || '更新失败')
  }
}

function openReviewDialog(plan: WeeklyPlan) {
  reviewingPlan.value = plan
  reviewDialogVisible.value = true
}

async function handleReviewConfirm(planId: number, data: ReviewPlanDto) {
  try {
    await store.reviewPlan(planId, data)
    ElMessage.success('复盘保存成功')
    reviewDialogVisible.value = false
    reviewingPlan.value = null
  } catch (e: any) {
    ElMessage.error(e.message || '复盘失败')
  }
}

function openViewReviewDialog(plan: WeeklyPlan) {
  viewingPlan.value = plan
  viewReviewVisible.value = true
}

function prevMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth <= 1) {
    store.setMonth(planYear - 1, 12)
    calendarDate.value = new Date(planYear - 1, 11, 1)
  } else {
    store.setMonth(planYear, planMonth - 1)
    calendarDate.value = new Date(planYear, planMonth - 2, 1)
  }
  store.fetchPlans()
}

function nextMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth >= 12) {
    store.setMonth(planYear + 1, 1)
    calendarDate.value = new Date(planYear + 1, 0, 1)
  } else {
    store.setMonth(planYear, planMonth + 1)
    calendarDate.value = new Date(planYear, planMonth, 1)
  }
  store.fetchPlans()
}

function goToday() {
  const now = new Date()
  store.setMonth(now.getFullYear(), now.getMonth() + 1)
  calendarDate.value = now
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
.review-detail {
  font-size: 13px;
}
.review-note {
  margin-top: 12px;
  padding: 10px;
  background: var(--warning-light);
  border-radius: 4px;
  font-size: 13px;
  line-height: 1.6;
}
</style>
