import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getStocks, createStock as createStockApi, updateStock as updateStockApi, deleteStock as deleteStockApi } from '@/api/stock'
import type { StockItem, StockDto } from '@/types'

/**
 * stockStore 股票管理状态
 * 管理股票列表的增删改查和分页筛选
 */
export const useStockStore = defineStore('stock', () => {
  const stocks = ref<StockItem[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)
  const loading = ref(false)
  const filters = ref<Record<string, any>>({})

  async function fetchStocks(params?: Record<string, any>) {
    loading.value = true
    try {
      if (params) Object.assign(filters.value, params)
      const res = await getStocks({ ...filters.value, page: page.value, pageSize: pageSize.value })
      stocks.value = res.data.list
      total.value = res.data.total
      page.value = res.data.page
    } finally {
      loading.value = false
    }
  }

  async function createStock(dto: StockDto) {
    await createStockApi(dto)
    await fetchStocks()
  }

  async function updateStock(id: number, dto: Partial<StockDto>) {
    await updateStockApi(id, dto)
    await fetchStocks()
  }

  async function deleteStock(id: number) {
    await deleteStockApi(id)
    await fetchStocks()
  }

  function setFilters(f: Record<string, any>) {
    filters.value = { ...filters.value, ...f }
    page.value = 1
  }

  return { stocks, total, page, pageSize, loading, filters, fetchStocks, createStock, updateStock, deleteStock, setFilters }
})
