/**
 * useStrategyConfig 策略配置 Composable
 * 提供策略配置表单的完整生命周期管理，供所有页面共享使用
 *
 * 用法：
 *   const { form, fields, syncFromData, resetForm, getSaveData, setupWatchers } = useStrategyConfig()
 *   setupWatchers()  // 在 setup 中调用一次，设置 stockLock ↔ amountLock 互斥监听
 */
import { reactive, watch } from 'vue'
import { STRATEGY_CONFIG_FIELDS, STRATEGY_CONFIG_DEFAULTS } from '@/constants/strategyConfig'

/**
 * 创建策略配置表单模型
 * 返回表单模型、字段配置、同步/重置/保存方法
 */
export function useStrategyConfig() {
  /** 表单数据模型 */
  const form = reactive({ ...STRATEGY_CONFIG_DEFAULTS })

  /** 字段配置（引用常量，可外部追加额外字段） */
  const fields = STRATEGY_CONFIG_FIELDS

  /**
   * 从后端数据同步到表单
   * @param data 后端返回的股池数据对象
   */
  function syncFromData(data) {
    form.warningLine = data.warningLine
    form.withdrawalLine = data.withdrawalLine
    form.stockStatus = data.stockStatus || '持有'
    form.industry = data.industry || ''
    form.stockSource = data.stockSource || ''
    // remark 优先（自动生成的锁检查备注），无 remark 时回退到手动 note
    form.note = data.remark || data.note || ''
    form.remark = data.remark || ''
    form.gridTrading = data.gridTrading || ''
    form.tradingStrategy = data.tradingStrategy || ''
    form.stockLock = data.stockLock
    form.amountLock = data.amountLock
  }

  /**
   * 重置表单为默认值
   */
  function resetForm() {
    Object.assign(form, { ...STRATEGY_CONFIG_DEFAULTS })
  }

  /**
   * 提取待保存的数据（过滤掉空字符串，保留数字 0 等有效值）
   * @returns 适合传给 updateStockPool / createStockPool 的数据对象
   */
  function getSaveData() {
    return {
      warningLine: form.warningLine,
      withdrawalLine: form.withdrawalLine,
      stockStatus: form.stockStatus,
      industry: form.industry || undefined,
      stockSource: form.stockSource || undefined,
      note: form.note || undefined,
      gridTrading: form.gridTrading || undefined,
      tradingStrategy: form.tradingStrategy || undefined,
      stockLock: form.stockLock,
      amountLock: form.amountLock,
    }
  }

  /**
   * 设置 stockLock ↔ amountLock 互斥监听
   * 必须在 setup 中调用一次（或组件 onMounted 中）
   */
  function setupWatchers() {
    watch(() => form.stockLock, (val) => {
      if (val && val > 0) form.amountLock = undefined
    })
    watch(() => form.amountLock, (val) => {
      if (val && val > 0) form.stockLock = undefined
    })
  }

  return {
    form,
    fields,
    syncFromData,
    resetForm,
    getSaveData,
    setupWatchers,
  }
}