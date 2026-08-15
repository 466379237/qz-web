/**
 * 股池管理 Store
 */
import { ref } from 'vue'
import { defineStore } from 'pinia'
import { getStockPoolList, createStockPool, updateStockPool, deleteStockPool } from '@/api/stockPool'
import type { StockPoolItem, StockPoolDto } from '@/types'

export const useStockPoolStore = defineStore('stockPool', () => {
  const list = ref<StockPoolItem[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(10)
  const loading = ref(false)
  // 排序状态
  const sortField = ref('')
  const sortOrder = ref('')
  /** 最近一次列表查询条件（排序/翻页时复用，含锁定的 securityType） */
  const lastFilters = ref<Record<string, any>>({})

  async function fetchList(params?: Record<string, any>) {
    loading.value = true
    try {
      if (params) {
        lastFilters.value = { ...params }
      }
      const mergedParams: Record<string, any> = {
        page: page.value,
        pageSize: pageSize.value,
        ...lastFilters.value,
      }
      // 附加排序参数
      if (sortField.value) {
        mergedParams.sortField = sortField.value
        mergedParams.sortOrder = sortOrder.value
      }
      const res = await getStockPoolList(mergedParams)
      list.value = res.data.list || []
      total.value = res.data.total || 0
      page.value = res.data.page || 1
      pageSize.value = res.data.pageSize || 20
    } catch {
      list.value = []
      total.value = 0
    } finally {
      loading.value = false
    }
  }

  /** 设置排序并重新拉取 */
  function setSort(sort: { prop: string; order: string | null }) {
    sortField.value = sort.order ? sort.prop : ''
    sortOrder.value = sort.order ?? ''
    page.value = 1
    fetchList()
  }

  async function createItem(dto: StockPoolDto) {
    await createStockPool(dto)
    await fetchList()
  }

  async function updateItem(id: number, dto: Partial<StockPoolDto>) {
    await updateStockPool(id, dto)
    await fetchList()
  }

  async function deleteItem(id: number) {
    await deleteStockPool(id)
    await fetchList()
  }

  return {
    list,
    total,
    page,
    pageSize,
    loading,
    sortField,
    sortOrder,
    lastFilters,
    fetchList,
    setSort,
    createItem,
    updateItem,
    deleteItem,
  }
})
