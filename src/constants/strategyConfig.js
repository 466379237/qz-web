/**
 * 策略配置字段定义常量
 * 所有页面共享的策略配置字段配置，一处修改全局同步
 */

/** BaseForm 字段配置数组（13 个策略字段） */
export const STRATEGY_CONFIG_FIELDS = [
  // 第1行：回跌线套餐(dict) | 警戒线(禁用) | 撤离线(禁用) | 持股状态(dict)
  { prop: 'pullbackLinePackage', label: '回跌线套餐', type: 'select', dictKey: 'pullback_line', placeholder: '选择套餐', clearable: false, width: '120px' },
  { prop: 'warningLine', label: '警戒线(%)', type: 'display' },
  { prop: 'withdrawalLine', label: '撤离线(%)', type: 'display' },
  { prop: 'stockStatus', label: '持股状态', type: 'select', dictKey: 'holding_status', placeholder: '选择持股状态', width: '120px' },
  // 第2行：行业(dict) | 股票来源 | 网格交易 | 交易策略
  { prop: 'industry', label: '行业', type: 'dictPicker', dictKey: 'industry', placeholder: '选择行业', width: '120px' },
  { prop: 'stockSource', label: '股票来源', type: 'select', dictKey: 'stock_source', placeholder: '选择股票来源', width: '120px' },
  { prop: 'gridTrading', label: '网格交易', type: 'select', dictKey: 'grid_trading', placeholder: '选择网格交易策略', width: '120px' },
  { prop: 'tradingStrategy', label: '交易策略', type: 'select', dictKey: 'trading_strategy', placeholder: '选择交易策略', width: '120px' },
  // 第3行：DK状态 | 股票锁定 | 金额锁定 | 备注(占2列)
  { prop: 'dkStatus', label: 'DK状态', type: 'select', dictKey: 'dk_status', placeholder: '选择DK状态', width: '120px', clearable: true },
  { prop: 'stockLock', label: '股票锁定', type: 'number', min: 0, placeholder: '锁定持仓数量', width: '120px' },
  { prop: 'amountLock', label: '金额锁定', type: 'number', min: 0, precision: 2, placeholder: '锁定金额', width: '120px' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '备注信息', span: 2 },
]

/** 策略配置表单默认值 */
export const STRATEGY_CONFIG_DEFAULTS = {
  pullbackLinePackage: '40_70',  // 默认套餐（警戒线40/撤离线70）
  warningLine: 40,
  withdrawalLine: 70,
  stockStatus: '持有',
  dkStatus: '',  // DK状态（D/K，默认空）
  industry: '',
  stockSource: '',
  note: '',
  remark: '',
  gridTrading: '',
  tradingStrategy: '',
  stockLock: undefined,
  amountLock: undefined,
}

/**
 * 解析下拉框套餐值，如 '40_70' → { warningLine: 40, withdrawalLine: 70 }
 * 格式异常或空值时返回 null
 */
export function parsePullbackLinePackage(val) {
  if (!val) return null
  const parts = val.split('_')
  if (parts.length < 2) return null
  const warningLine = Number(parts[0])
  const withdrawalLine = Number(parts[1])
  if (!Number.isFinite(warningLine) || !Number.isFinite(withdrawalLine)) return null
  return { warningLine, withdrawalLine }
}