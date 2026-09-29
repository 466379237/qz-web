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
  /** 当前快照历史对应的股票代码（请求开始即置位，供消费方做归属校验，防止切股竞态串用旧股票数据） */
  const snapshotHistoryCode = ref<string | null>(null)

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

  /**
   * 加载单只股票的历史快照（同时记录当前轮开仓日期）
   * 请求开始即置位 snapshotHistoryCode 并清空旧开仓日：
   * 消费方据此判定「当前展示股票」与「已加载快照」是否同一只，切股竞态下不串用旧股票极值
   */
  async function fetchSnapshotHistory(stockCode: string) {
    snapshotHistoryLoading.value = true
    snapshotHistoryCode.value = stockCode
    snapshotRoundStartDate.value = null
    try {
      const res = await getSnapshotHistory(stockCode)
      // 归属校验：返回期间用户已切到别的股票，则丢弃本次过期响应，避免旧股快照污染新股
      if (snapshotHistoryCode.value !== stockCode) return
      snapshotHistory.value = res.data.records
      snapshotRoundStartDate.value = res.data.roundStartDate ?? null
    } catch {
      // 失败时清空旧快照（可能属于上一只股票），避免图表/极值提醒串用旧股票数据；图表自然显示空态
      if (snapshotHistoryCode.value === stockCode) {
        snapshotHistory.value = []
        snapshotRoundStartDate.value = null
      }
    }
    finally {
      // 仅当本次请求仍是最新请求时才解除 loading（旧请求不覆盖新请求状态）
      if (snapshotHistoryCode.value === stockCode) {
        snapshotHistoryLoading.value = false
      }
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
    snapshotHistory, snapshotHistoryLoading, snapshotRoundStartDate, snapshotHistoryCode,
    sourceStats, sourceStatsLoading,
    fetchHoldings, fetchSummary, fetchSnapshotHistory, fetchSourceStats,
  }
})
