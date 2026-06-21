import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getWeeklyPlans, createWeeklyPlan as createPlanApi, updatePlanStatus as updateStatusApi } from '@/api/weeklyPlan'
import { getCurrentWeekNumber } from '@/utils/format'
import type { WeeklyPlan, WeeklyPlanDto, PaginatedData } from '@/types'

export const useWeeklyPlanStore = defineStore('weeklyPlan', () => {
  const plans = ref<WeeklyPlan[]>([])
  const total = ref(0)
  const currentWeek = ref(getCurrentWeekNumber())
  const statusFilter = ref<string>('')
  const loading = ref(false)

  const stats = ref({ total: 0, pending: 0, executed: 0, cancelled: 0 })

  async function fetchPlans() {
    loading.value = true
    try {
      const params: Record<string, any> = {
        weekYear: currentWeek.value.weekYear,
        weekNumber: currentWeek.value.weekNumber,
      }
      if (statusFilter.value) params.status = statusFilter.value
      const res = await getWeeklyPlans(params)
      plans.value = res.data.list
      total.value = res.data.total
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

  function setWeek(year: number, week: number) {
    currentWeek.value = { weekYear: year, weekNumber: week }
  }

  return { plans, total, currentWeek, statusFilter, loading, stats, fetchPlans, createPlan, updatePlanStatus, setWeek }
})
