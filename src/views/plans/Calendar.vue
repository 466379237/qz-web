<!--
 * 计划日历模块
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
        <el-button size="small" @click="handleGenerateReminders" :disabled="generatingReminders">
          {{ generatingReminders ? '生成中...' : '生成提醒计划' }}
        </el-button>
        <el-button size="small" @click="handleExportNextWorkday">
          导出下个工作日计划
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
      <div style="margin-top: 6px; font-size: 12px;">
        <span v-if="deliveryWarnings.reminderDays.length" style="color: var(--warning);">仓位控制提醒：</span>
        <template v-for="(rd, i) in deliveryWarnings.reminderDays" :key="i">
          <el-tag
            :type="rd.dayOffset === -1 ? 'danger' : 'warning'"
            size="small"
            style="margin-left: 6px;"
          >
            {{ rd.date }} {{ rd.dayOffset === -1 ? '减仓至70%以下' : '减仓至80%以下' }}
          </el-tag>
        </template>
      </div>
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
      @edit-group="handleEditGroup"
      @delete="handleDeletePlan"
      @delete-batch="handleDeleteBatch"
      @update-status="handleUpdateStatus"
      @review="openReviewDialog"
      @view-review="openViewReviewDialog"
    />

    <WeeklyPlanDialog
      v-model="planDialogVisible"
      :plan="editingPlan"
      :plan-group="editingPlanGroup"
      :default-date="selectedDate"
      @confirm="handlePlanConfirm"
      @confirm-group="handlePlanConfirmGroup"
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
      draggable
      resizable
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
          <el-descriptions-item
            v-if="!viewingPlan.targetReached && viewingPlan.completionRate != null"
            label="完成度"
          >
            <el-tag type="warning" size="small">{{ viewingPlan.completionRate }}%</el-tag>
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

    <!-- 导出下个工作日计划弹窗 -->
    <el-dialog
      v-model="exportDialogVisible"
      :title="`下个工作日计划（${exportPlanDate}）`"
      width="600px"
      draggable
      resizable
    >
      <el-input
        v-model="exportPlanText"
        type="textarea"
        :rows="12"
        readonly
        placeholder="暂无计划"
        style="font-family: monospace;"
      />
      <template #footer>
        <el-button @click="copyExportText" :disabled="!exportPlanText">
          复制到剪贴板
        </el-button>
        <el-button type="primary" @click="exportDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'PlanCalendar' })

import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { BaseCard, CalendarPanel } from '@/components/base'
import { useWeeklyPlanStore } from '@/stores/weeklyPlan'
import type { WeeklyPlan, WeeklyPlanDto, ReviewPlanDto, CalendarEvent } from '@/types'
import { useCalendarEventStore } from '@/stores/calendarEvent'
import { getWeeklyPlans, generateReminderPlans as generateReminderPlansApi, createBatchPlans, updateBatchPlans, deleteBatchPlans, getPlansByGroup } from '@/api/weeklyPlan'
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
/** 编辑组计划时传入的组内所有计划（用于回显日期范围和组内记录数） */
const editingPlanGroup = ref<WeeklyPlan[] | null>(null)
const reviewingPlan = ref<WeeklyPlan | null>(null)
const viewingPlan = ref<WeeklyPlan | null>(null)

/** 生成提醒计划加载状态 */
const generatingReminders = ref(false)

/** 导出下个工作日计划弹窗 */
const exportDialogVisible = ref(false)
const exportPlanDate = ref('')
const exportPlanText = ref('')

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
  const reminderDays: { date: string; dayOffset: number; label: string }[] = []

  const indexFutures = getIndexFuturesDate(year, month)
  if (indexFutures) {
    warnings.push({ date: formatDateShort(indexFutures), name: '股指期货交割日' })
    addDeliveryDates(indexFutures, '股指期货', deliveryMap, reminderDays)
  }

  const etfOptions = getEtfOptionsDate(year, month)
  if (etfOptions) {
    warnings.push({ date: formatDateShort(etfOptions), name: 'ETF期权交割日' })
    addDeliveryDates(etfOptions, 'ETF期权', deliveryMap, reminderDays)
  }

  const a50 = getA50Date(year, month)
  if (a50) {
    warnings.push({ date: formatDateShort(a50), name: '富时A50交割日' })
    addDeliveryDates(a50, '富时A50', deliveryMap, reminderDays)
  }

  warnings.sort((a, b) => a.date.localeCompare(b.date))
  return { warnings, deliveryMap, reminderDays }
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

function addDeliveryDates(
  deliveryDate: Date,
  name: string,
  map: Map<string, string>,
  reminderDays: { date: string; dayOffset: number; label: string }[]
) {
  const d = new Date(deliveryDate)
  for (let i = 2; i >= 0; i--) {
    const copy = new Date(d)
    copy.setDate(d.getDate() - i)
    const y = copy.getFullYear()
    const m = String(copy.getMonth() + 1).padStart(2, '0')
    const day = String(copy.getDate()).padStart(2, '0')
    const dateKey = `${y}-${m}-${day}`
    if (i === 0) {
      map.set(dateKey, name) // 交割日本身
    } else if (i === 1) {
      map.set(dateKey, '≤70%') // T-1：仓位控制70%以下
      reminderDays.push({ date: `${m}/${day}`, dayOffset: -1, label: '减仓至70%以下' })
    } else {
      map.set(dateKey, '≤80%') // T-2：仓位控制80%以下
      reminderDays.push({ date: `${m}/${day}`, dayOffset: -2, label: '减仓至80%以下' })
    }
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

/** 静默自动生成当前月的交割日提醒计划 */
async function autoGenerateReminders() {
  try {
    const { planYear, planMonth } = store.currentMonth
    await generateReminderPlansApi(planYear, planMonth)
    await store.fetchPlans()
  } catch {
    // 静默失败，不影响页面显示
  }
}

/** 手动生成当前月的交割日提醒计划 */
async function handleGenerateReminders() {
  generatingReminders.value = true
  try {
    const { planYear, planMonth } = store.currentMonth
    await store.generateReminders(planYear, planMonth)
    ElMessage.success('提醒计划已生成')
  } catch (e: any) {
    ElMessage.error(e.message || '生成失败')
  } finally {
    generatingReminders.value = false
  }
}

onMounted(async () => {
  await store.fetchPlans()
  // 加载后自动生成提醒计划（静默执行）
  autoGenerateReminders()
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
  editingPlanGroup.value = null
  if (date) selectedDate.value = date
  planListVisible.value = false
  planDialogVisible.value = true
}

function openEditDialog(plan: WeeklyPlan) {
  editingPlan.value = plan
  editingPlanGroup.value = null
  planListVisible.value = false
  planDialogVisible.value = true
}

/** 编辑组计划：先查询组内所有计划，再回显到弹窗 */
async function handleEditGroup(groupId: string) {
  try {
    const res = await getPlansByGroup(groupId)
    const plans = res.data || []
    if (plans.length === 0) {
      ElMessage.warning('组计划不存在或已删除')
      return
    }
    // 取首条作为编辑基准，传入组标识；组内所有计划传给弹窗用于回显日期范围
    editingPlan.value = plans[0]
    editingPlanGroup.value = plans
    planListVisible.value = false
    planDialogVisible.value = true
  } catch (e: any) {
    ElMessage.error(e.message || '查询组计划失败')
  }
}

/** 批量删除组计划 */
async function handleDeleteBatch(payload: { groupId?: string; ids?: number[] }) {
  try {
    await deleteBatchPlans(payload)
    ElMessage.success('批量删除成功')
    await store.fetchPlans()
  } catch (e: any) {
    ElMessage.error(e.message || '批量删除失败')
  }
}

async function handlePlanConfirm(data: WeeklyPlanDto) {
  try {
    if (editingPlan.value) {
      // 编辑单条计划
      await store.updatePlan(editingPlan.value.id, data)
      ElMessage.success('计划更新成功')
    } else if (data.planEndDate) {
      // 新建多天计划（日期范围）
      await createBatchPlans(data)
      await store.fetchPlans()
      ElMessage.success('多天计划已创建')
    } else {
      // 新建单日计划
      await store.createPlan(data)
      ElMessage.success('计划创建成功')
    }
    planDialogVisible.value = false
    editingPlan.value = null
    editingPlanGroup.value = null
  } catch (e: any) {
    ElMessage.error(e.message || '操作失败')
  }
}

/** 组计划同步更新：调用 PUT /weeklyPlans/group/:groupId */
async function handlePlanConfirmGroup(groupId: string, data: WeeklyPlanDto) {
  try {
    await updateBatchPlans(groupId, data)
    await store.fetchPlans()
    ElMessage.success('组计划已同步更新')
    planDialogVisible.value = false
    editingPlan.value = null
    editingPlanGroup.value = null
  } catch (e: any) {
    ElMessage.error(e.message || '组计划更新失败')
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

/** 格式化日期为 YYYY-MM-DD */
function formatDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * 查找下一个工作日（跳过周末和节假日）
 */
function findNextWorkingDay(): string {
  const today = new Date()
  const next = new Date(today)
  next.setDate(next.getDate() + 1)
  // 连续查找，直到找到非周末、非节假日的工作日
  while (next.getDay() === 0 || next.getDay() === 6 || holidayMap.has(formatDateKey(next))) {
    next.setDate(next.getDate() + 1)
  }
  return formatDateKey(next)
}

/**
 * 获取操作类型中文标签
 */
function actionLabel(action: string): string {
  const map: Record<string, string> = { BUY: '买入', SELL: '卖出', WATCH: '关注' }
  return map[action] || action
}

/**
 * 获取状态中文标签
 */
function statusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING: '待执行', EXECUTED: '已执行', CANCELLED: '已取消',
    SKIPPED: '已跳过', REVIEWED: '已复盘',
  }
  return map[status] || status
}

/**
 * 导出下个工作日计划
 * 查询 API 获取下个工作日的计划列表，按行显示在文本域中
 */
async function handleExportNextWorkday() {
  const dateStr = findNextWorkingDay()
  exportPlanDate.value = dateStr
  exportPlanText.value = ''
  exportDialogVisible.value = true

  try {
    // 直接通过 API 查询指定日期的计划（确保跨月也能查到）
    const res = await getWeeklyPlans({ planDate: dateStr })
    const plans: WeeklyPlan[] = res.data?.list ?? []
    if (plans.length === 0) {
      exportPlanText.value = `【${dateStr}】暂无计划`
      return
    }

    // 按行格式化：操作 股票名(代码) @ 目标价 | 状态 | 备注
    const lines = plans.map((p) => {
      const action = actionLabel(p.action)
      const status = statusLabel(p.status)
      const priceStr = p.targetPrice != null ? ` @ ¥${p.targetPrice.toFixed(3)}` : ''
      const noteStr = p.note ? ` | ${p.note}` : ''
      return `${action} ${p.stockName}(${p.stockCode})${priceStr} | ${status}${noteStr}`
    })
    exportPlanText.value = lines.join('\n')
  } catch {
    exportPlanText.value = '查询计划失败，请稍后重试'
  }
}

/** 复制导出文本到剪贴板 */
async function copyExportText() {
  try {
    await navigator.clipboard.writeText(exportPlanText.value)
    ElMessage.success('已复制到剪贴板')
  } catch {
    ElMessage.error('复制失败，请手动选择复制')
  }
}

async function prevMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth <= 1) {
    store.setMonth(planYear - 1, 12)
    calendarDate.value = new Date(planYear - 1, 11, 1)
  } else {
    store.setMonth(planYear, planMonth - 1)
    calendarDate.value = new Date(planYear, planMonth - 2, 1)
  }
  await store.fetchPlans()
  // 切换月份后自动生成提醒计划
  autoGenerateReminders()
}

async function nextMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth >= 12) {
    store.setMonth(planYear + 1, 1)
    calendarDate.value = new Date(planYear + 1, 0, 1)
  } else {
    store.setMonth(planYear, planMonth + 1)
    calendarDate.value = new Date(planYear, planMonth, 1)
  }
  await store.fetchPlans()
  // 切换月份后自动生成提醒计划
  autoGenerateReminders()
}

async function goToday() {
  const now = new Date()
  store.setMonth(now.getFullYear(), now.getMonth() + 1)
  calendarDate.value = now
  await store.fetchPlans()
  autoGenerateReminders()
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
