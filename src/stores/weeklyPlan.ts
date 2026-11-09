import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getWeeklyPlans, createWeeklyPlan as createPlanApi, updatePlanStatus as updateStatusApi, reviewWeeklyPlan as reviewPlanApi, deleteWeeklyPlan as deletePlanApi, updateWeeklyPlan as updatePlanApi, generateReminderPlans as generateReminderPlansApi, getCalendarOverview } from '@/api/weeklyPlan'
import type { WeeklyPlan, WeeklyPlanDto, ReviewPlanDto, PaginatedData, DeliveryDateInfo } from '@/types'
import { formatDate } from '@/utils/format'

export const useWeeklyPlanStore = defineStore('weeklyPlan', () => {
  const plans = ref<WeeklyPlan[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(100)
  const now = new Date()
  const currentMonth = ref({ planYear: now.getFullYear(), planMonth: now.getMonth() + 1 })
  const statusFilter = ref<string>('')
  const loading = ref(false)

  /** 本月交割日列表（由日历总览接口提供） */
  const deliveryDates = ref<DeliveryDateInfo[]>([])
  /** 交割日前2天的控制仓位计划（POS_CTRL，由日历总览接口提供） */
  const positionControlPlans = ref<WeeklyPlan[]>([])

  const stats = ref({ total: 0, pending: 0, executed: 0, cancelled: 0, skipped: 0, reviewed: 0 })

  async function fetchPlans() {
    loading.value = true
    try {
      const params: Record<string, any> = {
        planYear: currentMonth.value.planYear,
        planMonth: currentMonth.value.planMonth,
        page: page.value,
        pageSize: pageSize.value,
      }
      if (statusFilter.value) params.status = statusFilter.value
      const res = await getWeeklyPlans(params)
      plans.value = res.data?.list ?? []
      total.value = res.data?.total ?? 0
      page.value = res.data?.page ?? 1
      updateStats()
    } finally {
      loading.value = false
    }
  }

  /**
   * 加载日历总览：本月完整计划 + 交割日 + 交割日前2天控制仓位计划
   * 后端内部幂等确保提醒计划存在，前端无需再单独调用生成接口
   * 业务失败时抛出 Error（含 message），由调用方捕获提示
   */
  async function fetchOverview() {
    loading.value = true
    try {
      const { planYear, planMonth } = currentMonth.value
      const res = await getCalendarOverview({
        year: planYear,
        month: planMonth,
        status: statusFilter.value || undefined,
      })
      if (res.code !== 0 || !res.data) throw new Error(res.message || '加载日历数据失败')
      plans.value = res.data.plans ?? []
      deliveryDates.value = res.data.deliveryDates ?? []
      positionControlPlans.value = res.data.positionControlPlans ?? []
      total.value = plans.value.length
      updateStats()
    } finally {
      loading.value = false
    }
  }

  async function createPlan(dto: WeeklyPlanDto) {
    await createPlanApi(dto)
    await fetchPlans()
  }

  async function updatePlan(id: number, dto: Partial<WeeklyPlanDto>) {
    await updatePlanApi(id, dto)
    await fetchPlans()
  }

  async function deletePlan(id: number) {
    await deletePlanApi(id)
    await fetchPlans()
  }

  async function updatePlanStatus(id: number, status: string, tradeId?: number) {
    await updateStatusApi(id, status, tradeId)
    await fetchPlans()
  }

  async function reviewPlan(id: number, dto: ReviewPlanDto) {
    await reviewPlanApi(id, dto)
    await fetchPlans()
  }

  function updateStats() {
    stats.value = {
      total: plans.value.length,
      pending: plans.value.filter(p => p.status === 'PENDING').length,
      executed: plans.value.filter(p => p.status === 'EXECUTED').length,
      cancelled: plans.value.filter(p => p.status === 'CANCELLED').length,
      skipped: plans.value.filter(p => p.status === 'SKIPPED').length,
      reviewed: plans.value.filter(p => p.status === 'REVIEWED').length,
    }
  }

  function setMonth(year: number, month: number) {
    currentMonth.value = { planYear: year, planMonth: month }
  }

  /** 生成指定月的交割日提醒计划，完成后通过总览接口刷新（同步交割日/控制仓位数据） */
  async function generateReminders(year: number, month: number) {
    await generateReminderPlansApi(year, month)
    await fetchOverview()
  }

  /** 根据日期获取计划列表（用 formatDate 归一化，兼容 Date/ISO 与本地时区） */
  function getPlansByDate(dateStr: string) {
    return plans.value.filter(p => p.planDate && formatDate(p.planDate) === dateStr)
  }

  return {
    plans, total, page, pageSize, currentMonth, statusFilter, loading, stats,
    deliveryDates, positionControlPlans,
    fetchPlans, fetchOverview, createPlan, updatePlan, deletePlan, updatePlanStatus, reviewPlan,
    setMonth, getPlansByDate, updateStats, generateReminders
  }
})
