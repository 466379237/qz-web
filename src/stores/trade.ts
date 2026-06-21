import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getTrades, createTrade as createTradeApi, updateTrade as updateTradeApi, deleteTrade as deleteTradeApi } from '@/api/trade'
import type { TradeItem, TradeDto, PaginatedData } from '@/types'

export const useTradeStore = defineStore('trade', () => {
  const trades = ref<TradeItem[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)
  const loading = ref(false)
  const filters = ref<Record<string, any>>({})

  async function fetchTrades(params?: Record<string, any>) {
    loading.value = true
    try {
      if (params) Object.assign(filters.value, params)
      const res = await getTrades({ ...filters.value, page: page.value, pageSize: pageSize.value })
      trades.value = res.data.list
      total.value = res.data.total
      page.value = res.data.page
    } finally {
      loading.value = false
    }
  }

  async function createTrade(dto: TradeDto) {
    await createTradeApi(dto)
    await fetchTrades()
  }

  async function updateTrade(id: number, dto: Partial<TradeDto>) {
    await updateTradeApi(id, dto)
    await fetchTrades()
  }

  async function deleteTrade(id: number) {
    await deleteTradeApi(id)
    await fetchTrades()
  }

  function setFilters(f: Record<string, any>) {
    filters.value = { ...filters.value, ...f }
    page.value = 1
  }

  return { trades, total, page, pageSize, loading, filters, fetchTrades, createTrade, updateTrade, deleteTrade, setFilters }
})
