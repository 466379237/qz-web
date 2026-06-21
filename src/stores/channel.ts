import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getChannelGrouped, createWatchlist, promoteToHolding as promoteApi, deleteWatchlist as deleteApi } from '@/api/channel'
import type { ChannelGrouped, WatchlistItem, PromoteDto } from '@/types'

export type ChannelTabType = 'WATCHING' | 'HOLDING' | 'PAST_HOLDING'

export const useChannelStore = defineStore('channel', () => {
  const grouped = ref<ChannelGrouped | null>(null)
  const activeTab = ref<ChannelTabType>('WATCHING')
  const loading = ref(false)

  const currentList = ref<WatchlistItem[]>([])

  async function fetchGrouped() {
    loading.value = true
    try {
      const res = await getChannelGrouped()
      grouped.value = res.data
      updateCurrentList()
    } finally {
      loading.value = false
    }
  }

  function setActiveTab(tab: ChannelTabType) {
    activeTab.value = tab
    updateCurrentList()
  }

  function updateCurrentList() {
    if (!grouped.value) return
    switch (activeTab.value) {
      case 'HOLDING':
        currentList.value = grouped.value.holding
        break
      case 'PAST_HOLDING':
        currentList.value = grouped.value.pastHolding
        break
      case 'WATCHING':
      default:
        currentList.value = grouped.value.watching
        break
    }
  }

  async function addWatch(data: Partial<WatchlistItem>) {
    await createWatchlist(data)
    await fetchGrouped()
  }

  async function promoteToHolding(id: number, data: PromoteDto) {
    await promoteApi(id, data)
    await fetchGrouped()
  }

  async function removeWatch(id: number) {
    await deleteApi(id)
    await fetchGrouped()
  }

  return { grouped, activeTab, loading, currentList, fetchGrouped, setActiveTab, addWatch, promoteToHolding, removeWatch }
})
