/**
 * useStockIndicator 股票指标 Composable
 * 提供股票指标表单的模型、字段配置、同步/保存方法，供股池详情页与个人复盘页共享使用
 */
import { reactive } from 'vue'
import { STOCK_INDICATOR_FIELDS, STOCK_INDICATOR_DEFAULTS } from '@/constants/stockIndicator'

export function useStockIndicator() {
  /** 表单数据模型 */
  const form = reactive({ ...STOCK_INDICATOR_DEFAULTS })

  /** 字段配置（深拷贝常量） */
  const fields = reactive(STOCK_INDICATOR_FIELDS.map(f => ({ ...f })))

  /** 从后端数据同步到表单 */
  function syncFromData(data) {
    form.dkStatus = data?.dkStatus || ''
    form.bollStatus = data?.bollStatus || ''
    form.skdjStatus = data?.skdjStatus || ''
    form.macdStatus = data?.macdStatus || ''
    form.volumeStatus = data?.volumeStatus || ''
  }

  /** 重置表单为默认值 */
  function resetForm() {
    Object.assign(form, { ...STOCK_INDICATOR_DEFAULTS })
  }

  /** 提取待保存的数据（空值过滤为 undefined） */
  function getSaveData() {
    return {
      dkStatus: form.dkStatus || undefined,
      bollStatus: form.bollStatus || undefined,
      skdjStatus: form.skdjStatus || undefined,
      macdStatus: form.macdStatus || undefined,
      volumeStatus: form.volumeStatus || undefined,
    }
  }

  return { form, fields, syncFromData, resetForm, getSaveData }
}
