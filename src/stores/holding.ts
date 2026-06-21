import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getHoldings, getDashboardSummary } from '@/api/holding'
import type { HoldingItem, DashboardSummary } from '@/types'

export const useHoldingStore = defineStore('holding', () => {
  const holdings = ref<HoldingItem[]>([])
  const summary = ref<DashboardSummary | null>(null)
  const loading = ref(false)

  async function fetchHoldings() {
    loading.value = true
    try {
      const res = await getHoldings()
      holdings.value = res.data
    } finally {
      loading.value = false
    }
  }

  async function fetchSummary() {
    try {
      const res = await getDashboardSummary()
      summary.value = res.data
    } catch { /* ignore */ }
  }

  return { holdings, summary, loading, fetchHoldings, fetchSummary }
})
