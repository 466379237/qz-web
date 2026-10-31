import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  addDoTFill,
  closeDoTRecord,
  createDoTRecord,
  deleteDoTRecord,
  getDoTRecordDetail,
  getDoTRecords,
  getDoTStats,
  markDoTConditionOrder,
  removeDoTFill,
  updateDoTRecord,
} from '@/api/doT'
import { doTErrorMessage } from '@/utils/doT'
import type { ApiResponse } from '@/types'
import type {
  DoTAddFillPayload,
  DoTCreatePayload,
  DoTListQuery,
  DoTMarkConditionOutcome,
  DoTMarkConditionPayload,
  DoTRecord,
  DoTRecordDetail,
  DoTStats,
} from '@/types/doT'

/**
 * 日内做T 数据组合式函数
 * 统一处理「请求 → 业务错误码提示 → 数据落位」，组件里不再重复写 try/catch 与文案映射。
 */

/** 业务失败时提示并返回 null；成功返回 data */
function handleFail(res: ApiResponse<unknown> | null | undefined, fallback: string): null {
  ElMessage.warning(doTErrorMessage(Number(res?.code ?? 5000), res?.message || fallback))
  return null
}

export function useDoTRecords() {
  const loadingRef = ref(false)
  const recordsRef = ref<DoTRecord[]>([])
  const totalRef = ref(0)
  const detailRef = ref<DoTRecordDetail | null>(null)
  const detailLoadingRef = ref(false)

  /** 拉取列表；成功返回 true（失败时拦截器/本地提示已处理） */
  async function loadList(query: DoTListQuery): Promise<boolean> {
    loadingRef.value = true
    try {
      const res = await getDoTRecords(query)
      if (res.code !== 0) {
        handleFail(res, '做T 记录加载失败')
        return false
      }
      recordsRef.value = res.data?.list || []
      totalRef.value = res.data?.total || 0
      return true
    } catch {
      return false
    } finally {
      loadingRef.value = false
    }
  }

  /** 拉取详情 */
  async function loadDetail(id: number): Promise<DoTRecordDetail | null> {
    detailLoadingRef.value = true
    try {
      const res = await getDoTRecordDetail(id)
      if (res.code !== 0) return handleFail(res, '做T 详情加载失败')
      detailRef.value = res.data
      return res.data
    } catch {
      return null
    } finally {
      detailLoadingRef.value = false
    }
  }

  /** 创建首腿；duplicated 时为幂等命中，仍返回原记录 */
  async function createRecord(payload: DoTCreatePayload): Promise<DoTRecordDetail | null> {
    try {
      const res = await createDoTRecord(payload)
      if (res.code !== 0) return handleFail(res, '创建做T 记录失败')
      if (res.data?.duplicated) ElMessage.info('已存在相同成交，返回原记录（未重复落库）')
      detailRef.value = res.data
      return res.data
    } catch {
      return null
    }
  }

  async function updateRecord(id: number, payload: DoTCreatePayload): Promise<DoTRecordDetail | null> {
    try {
      const res = await updateDoTRecord(id, payload)
      if (res.code !== 0) return handleFail(res, '保存做T 记录失败')
      detailRef.value = res.data
      return res.data
    } catch {
      return null
    }
  }

  /** 登记第二腿 */
  async function addFill(id: number, payload: DoTAddFillPayload): Promise<DoTRecordDetail | null> {
    try {
      const res = await addDoTFill(id, payload)
      if (res.code !== 0) return handleFail(res, '登记第二腿失败')
      detailRef.value = res.data
      return res.data
    } catch {
      return null
    }
  }

  /** 删除某笔第二腿 */
  async function removeFill(id: number, fillId: number): Promise<DoTRecordDetail | null> {
    try {
      const res = await removeDoTFill(id, fillId)
      if (res.code !== 0) return handleFail(res, '删除成交明细失败')
      detailRef.value = res.data
      return res.data
    } catch {
      return null
    }
  }

  /** 结束未完成记录 */
  async function closeRecord(id: number, price?: number): Promise<DoTRecordDetail | null> {
    try {
      const res = await closeDoTRecord(id, price === undefined ? { mode: 'ABANDONED' } : { mode: 'ABANDONED', price })
      if (res.code !== 0) return handleFail(res, '结束做T 记录失败')
      detailRef.value = res.data
      return res.data
    } catch {
      return null
    }
  }

  /** 软删除记录 */
  async function removeRecord(id: number): Promise<boolean> {
    try {
      const res = await deleteDoTRecord(id)
      if (res.code !== 0) {
        handleFail(res, '删除做T 记录失败')
        return false
      }
      return true
    } catch {
      return false
    }
  }

  /** 统计摘要 */
  async function loadStats(query?: DoTListQuery): Promise<DoTStats | null> {
    try {
      const res = await getDoTStats(query)
      if (res.code !== 0) return handleFail(res, '做T 统计加载失败')
      return res.data
    } catch {
      return null
    }
  }

  /**
   * 标记条件单（整批事务，任一条失败由后端整体回滚）
   * 失败时保留 code / message / missingIds，由弹窗展示「哪些 ID 未处理、整批未生效」。
   */
  async function markCondition(payload: DoTMarkConditionPayload): Promise<DoTMarkConditionOutcome> {
    try {
      const res = await markDoTConditionOrder(payload)
      if (res.code !== 0) {
        const details = res.data as { missingIds?: unknown } | null | undefined
        const missingIds = Array.isArray(details?.missingIds) ? (details?.missingIds as number[]) : []
        return {
          ok: false,
          data: null,
          code: Number(res.code ?? 5000),
          message: doTErrorMessage(Number(res.code ?? 5000), res.message),
          missingIds,
        }
      }
      return { ok: true, data: res.data, code: 0, message: '', missingIds: [] }
    } catch {
      return { ok: false, data: null, code: 5000, message: '网络异常，请稍后重试', missingIds: [] }
    }
  }

  return {
    loadingRef,
    recordsRef,
    totalRef,
    detailRef,
    detailLoadingRef,
    loadList,
    loadDetail,
    createRecord,
    updateRecord,
    addFill,
    removeFill,
    closeRecord,
    removeRecord,
    loadStats,
    markCondition,
  }
}
