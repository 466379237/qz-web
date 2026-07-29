import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getWeeklyPlans, createWeeklyPlan as createPlanApi, updatePlanStatus as updateStatusApi, reviewWeeklyPlan as reviewPlanApi, deleteWeeklyPlan as deletePlanApi, updateWeeklyPlan as updatePlanApi, generateReminderPlans as generateReminderPlansApi } from '@/api/weeklyPlan'
import type { WeeklyPlan, WeeklyPlanDto, ReviewPlanDto, PaginatedData } from '@/types'

export const useWeeklyPlanStore = defineStore('weeklyPlan', () => {
  const plans = ref<WeeklyPlan[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(100)
  const now = new Date()
  const currentMonth = ref({ planYear: now.getFullYear(), planMonth: now.getMonth() + 1 })
  const statusFilter = ref<string>('')
  const loading = ref(false)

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

  /** 生成指定月的交割日提醒计划，完成后刷新列表 */
  async function generateReminders(year: number, month: number) {
    await generateReminderPlansApi(year, month)
    await fetchPlans()
  }

  /** 根据日期获取计划列表（标准化日期 key，兼容 ISO 格式） */
  function getPlansByDate(dateStr: string) {
    return plans.value.filter(p => p.planDate?.slice(0, 10) === dateStr)
  }

  return {
    plans, total, page, pageSize, currentMonth, statusFilter, loading, stats,
    fetchPlans, createPlan, updatePlan, deletePlan, updatePlanStatus, reviewPlan,
    setMonth, getPlansByDate, updateStats, generateReminders
  }
})
