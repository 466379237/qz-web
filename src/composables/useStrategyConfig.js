/**
 * useStrategyConfig 策略配置 Composable
 * 提供策略配置表单的完整生命周期管理，供所有页面共享使用
 *
 * 用法：
 *   const { form, fields, syncFromData, resetForm, getSaveData, setupWatchers } = useStrategyConfig()
 *   setupWatchers()  // 在 setup 中调用一次，设置 stockLock ↔ amountLock 互斥监听
 */
import { reactive, watch } from 'vue'
import { STRATEGY_CONFIG_FIELDS, STRATEGY_CONFIG_DEFAULTS, CHANNEL_CONFIG_FIELDS, parsePullbackLinePackage, CHANNEL_FIELD_PROPS, isChannelStockSource, normalizeStockSource } from '@/constants/strategyConfig'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'

/**
 * 创建策略配置表单模型
 * 返回表单模型、字段配置、同步/重置/保存方法
 */
export function useStrategyConfig() {
  /** 表单数据模型 */
  const form = reactive({ ...STRATEGY_CONFIG_DEFAULTS })

  /** 字段配置（深拷贝常量，使 pullbackLinePackage.dictKey 可按盈亏模式动态切换） */
  const fields = reactive(STRATEGY_CONFIG_FIELDS.map(f => ({ ...f })))

  /** 渠道商参考字段配置（调入区间/止损区间/仓位，独立卡片展示，仅渠道商来源显示） */
  const channelFields = reactive(CHANNEL_CONFIG_FIELDS.map(f => ({ ...f })))

  /**
   * 从后端数据同步到表单
   * @param data 后端返回的股池数据对象
   */
  async function syncFromData(data) {
    form.warningLine = data.warningLine
    form.withdrawalLine = data.withdrawalLine
    form.stockStatus = data.stockStatus || '持有'
    form.industry = data.industry ? String(data.industry).split(',').map(s => s.trim()).filter(Boolean) : []
    form.stockSource = normalizeStockSource(data.stockSource)
    // 渠道商信息（调入区间/止损区间/仓位，仅渠道商来源时有值）
    form.channelBuyRange = data.channelBuyRange || ''
    form.channelStopLossRange = data.channelStopLossRange || ''
    form.channelPosition = data.channelPosition || ''
    // 分离 note 和 remark：note 是用户手动备注，remark 是后端自动生成的锁定提示
    // 不再用 remark 覆盖 note 显示，避免用户备注被覆盖（前端在备注下方追加红色提示框显示 remark）
    form.note = data.note || ''
    form.remark = data.remark || ''
    form.gridTrading = data.gridTrading || ''
    form.tradingStrategy = data.tradingStrategy || ''
    form.stockLock = data.stockLock
    form.amountLock = data.amountLock
    // 反查回跌线套餐：按盈亏模式选择对应字典
    // 盈利模式→pullback_line（默认 40_70），亏损模式→pullback_line_loss（默认 6_10）
    // isProfit 缺省时兜底为盈利模式，保持原有行为
    const isProfit = data.isProfit === true
    const pullbackDictKey = isProfit ? 'pullback_line' : 'pullback_line_loss'

    // 动态切换 pullbackLinePackage 字段的 dictKey（响应式，触发 DictSelect 重新加载选项）
    const pullbackField = fields.find(f => f.prop === 'pullbackLinePackage')
    if (pullbackField && pullbackField.dictKey !== pullbackDictKey) {
      pullbackField.dictKey = pullbackDictKey
    }

    // 加载对应字典并反查套餐：从后端值组合成套餐键，仅当匹配到字典选项时才回显
    await loadDictOptions(pullbackDictKey)
    const candidate = data.warningLine !== undefined && data.warningLine !== null
      ? `${data.warningLine}_${data.withdrawalLine}`
      : ''
    const opts = getCachedDictOptions(pullbackDictKey)
    form.pullbackLinePackage = opts.some(o => o.value === candidate) ? candidate : ''
  }

  /**
   * 重置表单为默认值
   * 注意：industry 为多选数组，需每次创建新数组，避免操作共享的默认数组引用
   */
  function resetForm() {
    Object.assign(form, { ...STRATEGY_CONFIG_DEFAULTS, industry: [] })
    // 渠道商字段默认隐藏（stockSource 为 ''，若 watch 未触发则显式兜底）
    CHANNEL_FIELD_PROPS.forEach(prop => {
      const field = channelFields.find(f => f.prop === prop)
      if (field) field.visible = false
    })
  }

  /**
   * 切换渠道商字段显隐（联动股票来源）：
   * - 渠道商（北向大师/乘风而上/早盘之星）→ 3 个字段显示
   * - 非渠道商（自选/可转债池/ETF池等）→ 隐藏并清空值
   * @param {string} stockSource 股票来源值
   */
  function syncChannelFieldsVisibility(stockSource) {
    const isChannel = isChannelStockSource(stockSource)
    CHANNEL_FIELD_PROPS.forEach(prop => {
      // 字段级显隐针对 channelFields（独立卡片），策略字段数组已不含渠道商字段
      const field = channelFields.find(f => f.prop === prop)
      if (field) field.visible = isChannel
      if (!isChannel) form[prop] = ''
    })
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
      industry: Array.isArray(form.industry) && form.industry.length ? form.industry.join(',') : undefined,
      stockSource: form.stockSource || undefined,
      // 渠道商信息（空串不提交，避免覆盖已有数据）
      channelBuyRange: form.channelBuyRange || undefined,
      channelStopLossRange: form.channelStopLossRange || undefined,
      channelPosition: form.channelPosition || undefined,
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
    // 回跌线套餐联动：选择套餐时自动填充警戒线/撤离线
    watch(() => form.pullbackLinePackage, (val) => {
      const parsed = parsePullbackLinePackage(val)
      if (parsed) {
        form.warningLine = parsed.warningLine
        form.withdrawalLine = parsed.withdrawalLine
      }
    })
    // 渠道商字段显隐联动：股票来源切换为渠道商时显示，非渠道商时隐藏并清空
    watch(() => form.stockSource, (val) => {
      syncChannelFieldsVisibility(val)
    })
  }

  return {
    form,
    fields,
    // 渠道商参考字段（独立卡片展示用，仅渠道商来源时渲染）
    channelFields,
    syncFromData,
    resetForm,
    getSaveData,
    setupWatchers,
    // 供外部表单（如股池新增弹窗）复用渠道商字段显隐逻辑
    syncChannelFieldsVisibility,
  }
}