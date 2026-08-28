/**
 * 个人复盘 - 上一条复盘记录域
 * 从 usePersonalReview.js 抽离（拆分计划步骤 2）：
 * 当前股票的历史复盘记录列表与展示切换。
 */
import { ref } from 'vue'
import { getPreviousHoldingReviewList } from '@/api/review'

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef} deps.currentHolding 当前股票
 * @param {import('vue').Ref} deps.review 复盘主记录
 */
export function useReviewPreviousRecord({ currentHolding, review }) {
  /** 上一条复盘记录（该股票的历史复盘记录） */
  const previousRecord = ref(null)
  const previousRecordLoading = ref(false)
  /** 该股票的全部历史复盘记录列表（按复盘时间倒序，供时间下拉切换） */
  const previousRecordList = ref([])
  /** 当前展示的历史复盘记录在列表中的下标 */
  const currentPreviousIndex = ref(0)

  /** 查询当前股票的历史复盘记录列表（默认展示最新一条） */
  async function fetchPreviousRecord() {
    const holding = currentHolding.value
    if (!holding?.stockCode || !review.value?.id) {
      previousRecord.value = null
      previousRecordList.value = []
      currentPreviousIndex.value = 0
      return
    }
    try {
      previousRecordLoading.value = true
      const res = await getPreviousHoldingReviewList(holding.stockCode, review.value.id)
      previousRecordList.value = res.data || []
      // 默认展示最新一条（列表按时间倒序），保持原「上一条」行为
      previousRecord.value = previousRecordList.value[0] || null
      currentPreviousIndex.value = 0
    } catch {
      previousRecord.value = null
      previousRecordList.value = []
      currentPreviousIndex.value = 0
    } finally {
      previousRecordLoading.value = false
    }
  }

  /** 切换展示的历史复盘记录（通过时间下拉选择下标） */
  function handleSwitchPreviousRecord(index) {
    const target = previousRecordList.value[index]
    if (!target) return
    currentPreviousIndex.value = index
    previousRecord.value = target
  }

  return {
    previousRecord, previousRecordLoading, previousRecordList, currentPreviousIndex,
    fetchPreviousRecord, handleSwitchPreviousRecord,
  }
}
