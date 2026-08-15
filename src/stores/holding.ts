import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getHoldings, getDashboardSummary, getSnapshotHistory, getSourceStats } from '@/api/holding'
import type { HoldingItem, DashboardSummary, HoldingSnapshot, SourceStatsItem } from '@/types'

export const useHoldingStore = defineStore('holding', () => {
  const holdings = ref<HoldingItem[]>([])
  const summary = ref<DashboardSummary | null>(null)
  const loading = ref(false)

  /** 详情页：当前股票的历史快照 */
  const snapshotHistory = ref<HoldingSnapshot[]>([])
  const snapshotHistoryLoading = ref(false)
  /** 详情页：当前轮开仓日期（YYYY-MM-DD，快照接口下发，供盈亏趋势图只显示本轮数据） */
  const snapshotRoundStartDate = ref<string | null>(null)

  /** 按来源聚合的盈亏统计（本轮 + 历史结束轮） */
  const sourceStats = ref<SourceStatsItem[]>([])
  const sourceStatsLoading = ref(false)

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

  /** 加载单只股票的历史快照（同时记录当前轮开仓日期） */
  async function fetchSnapshotHistory(stockCode: string) {
    snapshotHistoryLoading.value = true
    try {
      const res = await getSnapshotHistory(stockCode)
      snapshotHistory.value = res.data.records
      snapshotRoundStartDate.value = res.data.roundStartDate ?? null
    } catch { /* ignore */ }
    finally {
      snapshotHistoryLoading.value = false
    }
  }

  /** 拉取按来源聚合的盈亏统计（本轮 + 历史结束轮） */
  async function fetchSourceStats() {
    sourceStatsLoading.value = true
    try {
      const res = await getSourceStats()
      sourceStats.value = res.data
    } catch { /* ignore */ }
    finally {
      sourceStatsLoading.value = false
    }
  }

  return {
    holdings, summary, loading,
    snapshotHistory, snapshotHistoryLoading, snapshotRoundStartDate,
    sourceStats, sourceStatsLoading,
    fetchHoldings, fetchSummary, fetchSnapshotHistory, fetchSourceStats,
  }
})
