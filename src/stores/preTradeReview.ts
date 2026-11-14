import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { confirmPreTradeReview, getPreTradeReviewStatus } from '@/api/preTradeReview'
import { toFriendlyMessage } from '@/utils/errorMessage'
import type {
  PreTradeReviewContentItem,
  PreTradeReviewSession,
  PreTradeReviewStatus,
} from '@/types/preTradeReview'

/** 已读确认的跨标签广播消息 */
export interface ReviewConfirmedMessage {
  type: 'confirmed'
  tradeDate: string
  session: PreTradeReviewSession
  contentVersion: number
}

const LOG_TAG = '[pre-trade-review]'

/**
 * 交易前复习状态
 *
 * 判定权威在后端：前端不落任何「是否已复习」的持久化标记，
 * 只保留内存状态 + 跨标签广播，刷新/多端都以 /status 为准。
 */
export const usePreTradeReviewStore = defineStore('preTradeReview', () => {
  const status = ref<PreTradeReviewStatus | null>(null)
  const loading = ref(false)
  const submitting = ref(false)
  /** 确认失败的内联提示（遮罩 z-index 高于 ElMessage，不能用全局提示） */
  const submitError = ref('')
  /** 服务端与本地时钟的偏差，供时段边界定时器复用，避免依赖本机时间 */
  const serverOffsetMs = ref(0)

  const visible = computed(() => status.value?.required === true && status.value.session !== null)
  const session = computed<PreTradeReviewSession | null>(() => status.value?.session ?? null)
  const tradeDate = computed(() => status.value?.tradeDate ?? '')
  const contentVersion = computed(() => status.value?.contentVersion ?? 0)
  const items = computed<PreTradeReviewContentItem[]>(() => status.value?.items ?? [])

  /**
   * 拉取状态
   * 失败策略按已定稿 Q3：查询失败一律放行（不显示遮罩），只留告警日志，
   * 避免后端抖动把交易入口锁死；下一次时段边界或页面刷新会自动重试。
   */
  async function fetchStatus(): Promise<PreTradeReviewStatus | null> {
    loading.value = true
    try {
      const res = await getPreTradeReviewStatus()
      if (res.code !== 0 || !res.data) {
        console.warn(LOG_TAG, '状态接口返回业务错误，按放行处理', res.code, res.message)
        status.value = null
        return null
      }
      serverOffsetMs.value = res.data.serverNowMs - Date.now()
      status.value = res.data
      return res.data
    } catch (err) {
      console.warn(LOG_TAG, '状态接口请求失败，按放行处理', err)
      status.value = null
      return null
    } finally {
      loading.value = false
    }
  }

  /**
   * 确认已复习
   * 失败时保持遮罩并给出内联文案：看到了内容就必须留下记录，不能静默放行。
   */
  async function confirmRead(): Promise<boolean> {
    const current = status.value
    if (!current || !current.session || submitting.value) return false
    submitting.value = true
    submitError.value = ''
    try {
      const res = await confirmPreTradeReview({
        tradeDate: current.tradeDate,
        session: current.session,
        contentVersion: current.contentVersion,
      })
      if (res.code !== 0 || !res.data) {
        submitError.value = res.message || '确认失败，请重试'
        return false
      }
      current.required = false
      return true
    } catch (err) {
      submitError.value = toFriendlyMessage(err, '确认失败，请检查网络后重试')
      return false
    } finally {
      submitting.value = false
    }
  }

  /**
   * 其他标签页已确认：本地正在展示同一 (交易日, 时段, 内容版本) 时直接关闭，
   * 版本/时段不一致说明不是同一份内容，保持遮罩不动。
   */
  function applyRemoteConfirmed(message: ReviewConfirmedMessage) {
    const current = status.value
    if (!current || !current.required) return
    if (current.tradeDate !== message.tradeDate) return
    if (current.session !== message.session) return
    if (current.contentVersion !== message.contentVersion) return
    current.required = false
  }

  return {
    status,
    loading,
    submitting,
    submitError,
    serverOffsetMs,
    visible,
    session,
    tradeDate,
    contentVersion,
    items,
    fetchStatus,
    confirmRead,
    applyRemoteConfirmed,
  }
})
