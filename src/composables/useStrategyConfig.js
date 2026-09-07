/**
 * useStrategyConfig 策略配置 Composable
 * 提供策略配置表单的完整生命周期管理，供所有页面共享使用
 *
 * 用法：
 *   const { form, fields, syncFromData, resetForm, getSaveData, setupWatchers } = useStrategyConfig()
 *   setupWatchers()  // 在 setup 中调用一次，设置 stockLock ↔ amountLock 互斥监听
 */
import { reactive, ref, watch } from 'vue'
import { STRATEGY_CONFIG_FIELDS, STRATEGY_CONFIG_DEFAULTS, CONDITION_TRADING_FIELDS, CONDITION_TRADING_DEFAULTS, CONDITION_TRADING_GROUPS, CHANNEL_CONFIG_FIELDS, parsePullbackLinePackage, CHANNEL_FIELD_PROPS, isChannelStockSource, normalizeStockSource } from '@/constants/strategyConfig'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'
import { getGridTradingDictKey, splitGridTradingValue, mergeGridTradingValue } from '@/utils/gridTradingDict'

/**
 * 根据股票字段值推断其已启动的条件交易类型（与 syncFromData 回显口径一致）
 * 每只股票独立推断，避免批量保存时互相串用启动类型
 * @param {object} data 股池数据对象（含 stopLossPrice/pullbackSellPeak 等条件交易字段）
 * @returns {string[]} 已启动的类型 key 数组
 */
export function inferActiveTypesFromData(data) {
  const activeTypes = []
  // 止盈止损：已填止损价（>0）表示启动（开关 stopProfitLoss 已废弃）
  if (data.stopLossPrice != null && Number(data.stopLossPrice) > 0) {
    activeTypes.push('stopProfitLoss')
  }
  // 回落卖出：两个字段都有值表示启动
  if (data.pullbackSellPeak != null && data.pullbackSellCumulative != null) {
    activeTypes.push('pullbackSell')
  }
  // 反弹买入：两个字段都有值表示启动
  if (data.bounceBuyLow != null && data.bounceBuyCumulative != null) {
    activeTypes.push('bounceBuy')
  }
  // 网格交易：有值表示启动
  if (data.gridTrading && String(data.gridTrading).trim()) {
    activeTypes.push('gridTrading')
  }
  // 锁定：股票锁定或金额锁定有值表示启动
  if ((data.stockLock && Number(data.stockLock) > 0) || (data.amountLock && Number(data.amountLock) > 0)) {
    activeTypes.push('lock')
  }
  return activeTypes
}

/**
 * 创建策略配置表单模型
 * 返回表单模型、字段配置、同步/重置/保存方法
 */
export function useStrategyConfig() {
  /** 表单数据模型（策略配置 + 条件交易共用同一模型） */
  const form = reactive({ ...STRATEGY_CONFIG_DEFAULTS, ...CONDITION_TRADING_DEFAULTS })

  /**
   * 网格交易-卖出数量失焦联动
   * 买入数量为零或空时默认复制卖出数量（网格换挡中买卖数量通常相等，减少重复录入）
   * 已有非零值的买入数量不覆盖（如冻结点恢复回填的值）
   */
  function handleGridSellQtyBlur() {
    const sell = form.gridSellQty
    if (sell == null || sell === '') return
    const buy = form.gridBuyQty
    if (buy == null || buy === '' || buy === 0) {
      form.gridBuyQty = sell
    }
  }

  /**
   * 网格交易-跌(%)失焦联动
   * 输入跌(%)后，若涨(%)为空则默认补填 跌 × 1.1（买卖档位通常正相关，减少重复录入）
   * 已有涨(%)值不覆盖；结果四舍五入保留 2 位小数（与字段 precision: 2 对齐）
   */
  function handleGridTradingDownBlur() {
    const down = form.gridTradingDown
    const up = form.gridTradingUp
    if (down == null || down === '' || Number(down) <= 0) return
    if (up == null || up === '' || up === 0) {
      form.gridTradingUp = Math.round(Number(down) * 1.1 * 100) / 100
    }
  }

  /** 条件交易字段浅拷贝：卖出数量挂失焦联动（买入数量为零或空时复制卖出数量）；跌(%)挂失焦联动（涨(%)空时按 跌×1.1 补填） */
  function copyConditionField(f) {
    const copy = { ...f }
    if (copy.prop === 'gridSellQty') copy.onBlur = handleGridSellQtyBlur
    if (copy.prop === 'gridTradingDown') copy.onBlur = handleGridTradingDownBlur
    return copy
  }

  /** 字段配置（深拷贝常量，使 pullbackLinePackage.dictKey 可按盈亏模式动态切换） */
  const fields = reactive(STRATEGY_CONFIG_FIELDS.map(f => ({ ...f })))

  /** 条件交易字段配置（独立折叠卡片展示） */
  const conditionFields = reactive(CONDITION_TRADING_FIELDS.map(copyConditionField))

  /** 渠道商参考字段配置（调入区间/止损区间/仓位，独立卡片展示，仅渠道商来源显示） */
  const channelFields = reactive(CHANNEL_CONFIG_FIELDS.map(f => ({ ...f })))

  /**
   * 条件交易类型启动状态（多选栏勾选 = 启动，页签展示）
   * 默认 5 个类型全部启动，保持现有「全部展示」行为；不随股票切换重置、不持久化
   */
  const conditionActiveTypes = ref(CONDITION_TRADING_GROUPS.map(g => g.key))

  /** 条件交易字段 prop → 字段类型 映射（number → 清空传 null；select → 清空传 ''） */
  const CONDITION_FIELD_TYPE_MAP = Object.fromEntries(
    CONDITION_TRADING_FIELDS.map(f => [f.prop, f.type])
  )

  /**
   * 条件交易类型分组（含按组解析出的字段配置，供页签内 BaseForm 渲染）
   * 字段配置从 CONDITION_TRADING_FIELDS 浅拷贝（卖出数量带失焦联动），保持响应式
   */
  const conditionTypeGroups = CONDITION_TRADING_GROUPS.map(g => ({
    ...g,
    fields: CONDITION_TRADING_FIELDS.filter(f => g.props.includes(f.prop)).map(copyConditionField),
  }))

  /**
   * 保存时清空未启动类型的条件交易字段
   * - 未启动类型字段按类型置清空值：number → null、select → ''（后端 update 以 !== undefined 守卫，传 null/'' 才能置空）
   * - 已启动类型字段保持原样（沿用调用方现有 || undefined 语义，避免覆盖已有数据）
   * @param {object} saveData 待保存的数据对象（原地改造并返回新对象）
   * @param {string[]} [activeTypes] 本次保留（启动）的类型集合；不传时默认取当前股票的启动类型
   */
  function applyConditionTypeClearing(saveData, activeTypes = conditionActiveTypes.value) {
    const result = { ...saveData }
    CONDITION_TRADING_GROUPS.forEach(group => {
      if (activeTypes.includes(group.key)) return
      group.props.forEach(prop => {
        // 数组字段（如冻结点列表）用空数组清空，其余按类型置清空值
        result[prop] = Array.isArray(result[prop])
          ? []
          : (CONDITION_FIELD_TYPE_MAP[prop] === 'number' ? null : '')
      })
    })
    return result
  }

  /**
   * 从后端数据同步到表单
   * @param data 后端返回的股池数据对象
   */
  async function syncFromData(data) {
    form.warningLine = data.warningLine
    form.withdrawalLine = data.withdrawalLine
    form.stockStatus = data.stockStatus || '持有'
    form.stockType = data.stockType || 'NORMAL'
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
    // 网格交易档位：旧数据 "涨/跌" 字符串按斜杠拆分为 涨(%)/跌(%) 两个输入框回显（格式异常回空）
    const gridTier = splitGridTradingValue(data.gridTrading)
    form.gridTradingUp = gridTier ? gridTier.up : undefined
    form.gridTradingDown = gridTier ? gridTier.down : undefined
    form.tradingStrategy = data.tradingStrategy || ''
    form.stockLock = data.stockLock
    form.amountLock = data.amountLock
    // 网格交易扩展字段
    form.gridBasePrice = data.gridBasePrice
    form.gridSellQty = data.gridSellQty
    form.gridBuyQty = data.gridBuyQty
    form.gridFrozenQty = data.gridFrozenQty
    form.gridPriceLowerLimit = data.gridPriceLowerLimit
    // 冻结点列表：后端存 JSON 字符串，解析为数组回显，容错兜底为空数组
    let freezePoints = []
    try { freezePoints = data.gridFreezePoints ? JSON.parse(data.gridFreezePoints) : [] } catch { freezePoints = [] }
    form.gridFreezePoints = freezePoints
    // 条件交易字段同步（止盈止损 + 回落卖出/反弹买入 参数）
    // 止盈止损扩展字段（基准价已从表单移除，不再同步）
    form.takeProfitPrice = data.takeProfitPrice
    form.isPullbackSell = data.isPullbackSell || ''
    form.pullbackSellPercent = data.pullbackSellPercent
    form.stopLossPrice = data.stopLossPrice
    form.orderQuantity = data.orderQuantity
    form.pullbackSellPeak = data.pullbackSellPeak
    form.pullbackSellCumulative = data.pullbackSellCumulative
    form.bounceBuyLow = data.bounceBuyLow
    form.bounceBuyCumulative = data.bounceBuyCumulative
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

    // 根据字段值推断启动类型（每个股票独立保存，根据字段值判断是否启动）
    // 与 inferActiveTypesFromData 共享同一套推断口径，批量保存时也用它按股票独立推断
    conditionActiveTypes.value = inferActiveTypesFromData(data)
  }

  /**
   * 重置表单为默认值
   * 注意：industry（板块）为多选数组，需每次创建新数组，避免操作共享的默认数组引用
   */
  function resetForm() {
    Object.assign(form, { ...STRATEGY_CONFIG_DEFAULTS, ...CONDITION_TRADING_DEFAULTS, industry: [] })
    // 渠道商字段默认隐藏（stockSource 为 ''，若 watch 未触发则显式兜底）
    CHANNEL_FIELD_PROPS.forEach(prop => {
      const field = channelFields.find(f => f.prop === prop)
      if (field) field.visible = false
    })
    // 重置启动类型为空数组（无数据时全空）
    conditionActiveTypes.value = []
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
   * 末尾对未启动的条件交易类型字段套用清空（number → null、select → ''）
   * @returns 适合传给 updateStockPool / createStockPool 的数据对象
   */
  function getSaveData() {
    return applyConditionTypeClearing({
      warningLine: form.warningLine,
      withdrawalLine: form.withdrawalLine,
      stockStatus: form.stockStatus,
      stockType: form.stockType || undefined,
      industry: Array.isArray(form.industry) && form.industry.length ? form.industry.join(',') : undefined,
      stockSource: form.stockSource || undefined,
      // 渠道商信息（空串不提交，避免覆盖已有数据）
      channelBuyRange: form.channelBuyRange || undefined,
      channelStopLossRange: form.channelStopLossRange || undefined,
      channelPosition: form.channelPosition || undefined,
      note: form.note || undefined,
      // 涨/跌两个输入框合并回 "涨/跌" 字符串落库（后端/字典/AI 等下游仍读该格式；两值全空不提交）
      gridTrading: mergeGridTradingValue(form.gridTradingUp, form.gridTradingDown),
      tradingStrategy: form.tradingStrategy || undefined,
      stockLock: form.stockLock,
      amountLock: form.amountLock,
      // 网格交易扩展字段
      gridBasePrice: form.gridBasePrice ?? undefined,
      gridSellQty: form.gridSellQty ?? undefined,
      gridBuyQty: form.gridBuyQty ?? undefined,
      gridFrozenQty: form.gridFrozenQty ?? undefined,
      gridPriceLowerLimit: form.gridPriceLowerLimit ?? undefined,
      // 冻结点列表序列化为 JSON 字符串提交（空数组不提交，避免覆盖）
      gridFreezePoints: Array.isArray(form.gridFreezePoints) && form.gridFreezePoints.length
        ? JSON.stringify(form.gridFreezePoints)
        : undefined,
      // 条件交易字段（空串/空值不提交，避免覆盖已有数据）
      // 止盈止损扩展字段（基准价已从表单移除，不再提交）
      takeProfitPrice: form.takeProfitPrice ?? undefined,
      isPullbackSell: form.isPullbackSell || undefined,
      pullbackSellPercent: form.pullbackSellPercent ?? undefined,
      stopLossPrice: form.stopLossPrice ?? undefined,
      orderQuantity: form.orderQuantity ?? undefined,
      // 止损价来源（空串不提交，避免覆盖已有数据；未启动类型由 applyConditionTypeClearing 置空）
      stopLossSource: form.stopLossSource || undefined,
      pullbackSellPeak: form.pullbackSellPeak ?? undefined,
      pullbackSellCumulative: form.pullbackSellCumulative ?? undefined,
      bounceBuyLow: form.bounceBuyLow ?? undefined,
      bounceBuyCumulative: form.bounceBuyCumulative ?? undefined,
    })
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

  /**
   * 根据证券类型预加载网格交易字典
   * 网格档位字段已改为 涨/跌 自由输入，字典仅用于展示侧 label 转义兜底（指标网格实际档位/股池表格列）
   * @param {string} securityType 证券类型（STOCK/ETF/CB）
   */
  function setGridTradingDictKey(securityType) {
    const dictKey = getGridTradingDictKey(securityType)
    loadDictOptions(dictKey)
  }

  return {
    form,
    fields,
    // 条件交易字段（独立卡片展示用）
    conditionFields,
    // 条件交易类型启动状态（多选栏勾选 = 启动）
    conditionActiveTypes,
    // 条件交易类型分组（含字段配置，页签展示用）
    conditionTypeGroups,
    // 渠道商参考字段（独立卡片展示用，仅渠道商来源时渲染）
    channelFields,
    syncFromData,
    resetForm,
    getSaveData,
    // 保存时清空未启动条件交易类型字段（handleComplete 等手工组装保存对象时复用）
    applyConditionTypeClearing,
    // 按股票字段值推断其已启动的条件交易类型（批量保存时按股票独立推断，避免误清其他股票）
    inferActiveTypesFromData,
    // 根据证券类型动态设置网格交易字典键
    setGridTradingDictKey,
    setupWatchers,
    // 供外部表单（如股池新增弹窗）复用渠道商字段显隐逻辑
    syncChannelFieldsVisibility,
  }
}