import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getWeeklyPlans, createWeeklyPlan as createPlanApi, updatePlanStatus as updateStatusApi } from '@/api/weeklyPlan'
import type { WeeklyPlan, WeeklyPlanDto, PaginatedData } from '@/types'

export const useWeeklyPlanStore = defineStore('weeklyPlan', () => {
  const plans = ref<WeeklyPlan[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)
  const now = new Date()
  const currentMonth = ref({ planYear: now.getFullYear(), planMonth: now.getMonth() + 1 })
  const statusFilter = ref<string>('')
  const loading = ref(false)

  const stats = ref({ total: 0, pending: 0, executed: 0, cancelled: 0 })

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
      plans.value = res.data.list
      total.value = res.data.total
      page.value = res.data.page
      updateStats()
    } finally {
      loading.value = false
    }
  }

  async function createPlan(dto: WeeklyPlanDto) {
    await createPlanApi(dto)
    await fetchPlans()
  }

  async function updatePlanStatus(id: number, status: string, tradeId?: number) {
    await updateStatusApi(id, status, tradeId)
    await fetchPlans()
  }

  function updateStats() {
    stats.value = {
      total: plans.value.length,
      pending: plans.value.filter(p => p.status === 'PENDING').length,
      executed: plans.value.filter(p => p.status === 'EXECUTED').length,
      cancelled: plans.value.filter(p => p.status === 'CANCELLED').length,
    }
  }

  function setMonth(year: number, month: number) {
    currentMonth.value = { planYear: year, planMonth: month }
  }

  return { plans, total, page, pageSize, currentMonth, statusFilter, loading, stats, fetchPlans, createPlan, updatePlanStatus, setMonth }
})
