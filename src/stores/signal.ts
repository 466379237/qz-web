import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getSignals, triggerSignal as triggerSignalApi, getSignalSources } from '@/api/signal'
import type { SignalItem, SignalSource, PaginatedData } from '@/types'

export const useSignalStore = defineStore('signal', () => {
  const signals = ref<SignalItem[]>([])
  const sources = ref<SignalSource[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)
  const loading = ref(false)

  async function fetchSignals(params?: Record<string, any>) {
    loading.value = true
    try {
      const res = await getSignals({ ...params, page: page.value, pageSize: pageSize.value })
      signals.value = res.data.list
      total.value = res.data.total
      page.value = res.data.page
    } finally {
      loading.value = false
    }
  }

  async function fetchSources() {
    try {
      const res = await getSignalSources()
      sources.value = res.data
    } catch { /* ignore */ }
  }

  async function triggerSignal(id: number, tradeId?: number) {
    await triggerSignalApi(id, tradeId)
    await fetchSignals()
  }

  return { signals, sources, total, page, pageSize, loading, fetchSignals, fetchSources, triggerSignal }
})
