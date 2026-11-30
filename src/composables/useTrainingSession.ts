import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  abandonTrainingSession,
  advanceTrainingSession,
  cancelTrainingOrder,
  createTrainingOrder,
  extendTrainingOrder,
  getTrainingSession,
  resumeTrainingOrderBuy,
  submitManualTrade,
} from '@/api/training'
import type { ApiResponse } from '@/types'
import type { CreateTrainingOrderDto, TrainingSessionView } from '@/types'

/**
 * 训练会话状态与指令下发
 *
 * 为什么撮合不放在前端：所有规则（T+1、预留、同日冲突、重复武装）都在服务端，
 * 前端只负责把服务端返回的 TrainingSessionView 整体替换，避免两套实现在界面上打架。
 * 播放节拍已抽到 useTrainingPlayback（分时揭示 + 两场节奏），这里只保留数据与交易动作。
 */
export function useTrainingSession() {
  const view = ref<TrainingSessionView | null>(null)
  const loading = ref(false)
  /** 结束报告弹窗（用户点「留在盘面」后不自动再弹） */
  const endDialogVisible = ref(false)

  const session = computed(() => view.value?.session ?? null)
  const ended = computed(() => session.value?.status === 'ENDED')

  function applyView(res: ApiResponse<TrainingSessionView>): void {
    if (res.code !== 0 || !res.data) throw new Error(res.message || '操作失败')
    view.value = res.data
    if (res.data.session.status === 'ENDED') endDialogVisible.value = true
  }

  /** 载入会话（刷新页面/从历史列表进入） */
  async function load(uuid: string): Promise<void> {
    loading.value = true
    try {
      applyView(await getTrainingSession(uuid))
    } catch (error: any) {
      ElMessage.error(error?.message || '加载训练失败')
      throw error
    } finally {
      loading.value = false
    }
  }

  /** 外部（创建会话/历史列表）直接注入视图 */
  function setView(next: TrainingSessionView | null): void {
    view.value = next
    endDialogVisible.value = false
  }

  async function advance(days: 1 | 5): Promise<void> {
    if (!view.value || loading.value) return
    if (ended.value) return
    loading.value = true
    try {
      applyView(await advanceTrainingSession(view.value.session.uuid, days))
    } catch (error: any) {
      ElMessage.error(error?.message || '推进失败')
    } finally {
      loading.value = false
    }
  }

  async function trade(side: 'buy' | 'sell', qty: number): Promise<void> {
    if (!view.value || loading.value) return
    loading.value = true
    try {
      applyView(await submitManualTrade(view.value.session.uuid, { side, qty }))
    } catch (error: any) {
      ElMessage.error(error?.message || '交易失败')
    } finally {
      loading.value = false
    }
  }

  async function submitOrder(dto: CreateTrainingOrderDto): Promise<boolean> {
    if (!view.value || loading.value) return false
    loading.value = true
    try {
      applyView(await createTrainingOrder(view.value.session.uuid, dto))
      return true
    } catch (error: any) {
      ElMessage.error(error?.message || '创建条件单失败')
      return false
    } finally {
      loading.value = false
    }
  }

  async function cancelOrder(orderId: number): Promise<void> {
    if (!view.value || loading.value) return
    loading.value = true
    try {
      applyView(await cancelTrainingOrder(view.value.session.uuid, orderId))
      ElMessage.success('已撤单')
    } catch (error: any) {
      ElMessage.error(error?.message || '撤单失败')
    } finally {
      loading.value = false
    }
  }

  /** 条件单延期：已过期单会重新激活为待触发 */
  async function extendOrder(orderId: number, days: number): Promise<void> {
    if (!view.value || loading.value) return
    loading.value = true
    try {
      applyView(await extendTrainingOrder(view.value.session.uuid, orderId, days))
      ElMessage.success(`已延期 ${days} 个交易日`)
    } catch (error: any) {
      ElMessage.error(error?.message || '延期失败')
    } finally {
      loading.value = false
    }
  }

  /** 网格买入暂停后手动恢复（仅清除暂停标记，下次触发重新校验资金） */
  async function resumeBuy(orderId: number): Promise<void> {
    if (!view.value || loading.value) return
    loading.value = true
    try {
      applyView(await resumeTrainingOrderBuy(view.value.session.uuid, orderId))
      ElMessage.success('已恢复买入')
    } catch (error: any) {
      ElMessage.error(error?.message || '恢复买入失败')
    } finally {
      loading.value = false
    }
  }

  /** 放弃训练（新训练前调用） */
  async function abandon(): Promise<boolean> {
    if (!view.value) return true
    if (ended.value) return true
    loading.value = true
    try {
      const res = await abandonTrainingSession(view.value.session.uuid)
      if (res.code !== 0) throw new Error(res.message || '放弃训练失败')
      view.value = null
      return true
    } catch (error: any) {
      ElMessage.error(error?.message || '放弃训练失败')
      return false
    } finally {
      loading.value = false
    }
  }

  return {
    view,
    session,
    loading,
    ended,
    endDialogVisible,
    load,
    setView,
    advance,
    trade,
    submitOrder,
    cancelOrder,
    extendOrder,
    resumeBuy,
    abandon,
  }
}
