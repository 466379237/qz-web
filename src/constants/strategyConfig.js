/**
 * 策略配置字段定义常量
 * 所有页面共享的策略配置字段配置，一处修改全局同步
 */

/** BaseForm 字段配置数组（10 个策略字段） */
export const STRATEGY_CONFIG_FIELDS = [
  // 第1行：警戒线 | 撤离线 | 持股状态(dict) | 行业(dict)
  { prop: 'warningLine', label: '警戒线(%)', type: 'number', min: 0, max: 50, precision: 2, step: 0.5, width: '120px' },
  { prop: 'withdrawalLine', label: '撤离线(%)', type: 'number', min: 0, max: 50, precision: 2, step: 0.5, width: '120px' },
  { prop: 'stockStatus', label: '持股状态', type: 'select', dictKey: 'holding_status', placeholder: '选择持股状态', width: '120px' },
  { prop: 'industry', label: '行业', type: 'select', dictKey: 'industry', placeholder: '选择行业', width: '120px' },
  // 第2行：股票来源 | 备注 | 网格交易 | 交易策略
  { prop: 'stockSource', label: '股票来源', type: 'select', dictKey: 'stock_source', placeholder: '选择股票来源', width: '120px' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '备注信息', width: '120px' },
  { prop: 'gridTrading', label: '网格交易', type: 'select', dictKey: 'grid_trading', placeholder: '选择网格交易策略', width: '120px' },
  { prop: 'tradingStrategy', label: '交易策略', type: 'select', dictKey: 'trading_strategy', placeholder: '选择交易策略', width: '120px' },
  // 第3行：股票锁定 | 金额锁定
  { prop: 'stockLock', label: '股票锁定', type: 'number', min: 0, placeholder: '锁定持仓数量', width: '120px' },
  { prop: 'amountLock', label: '金额锁定', type: 'number', min: 0, precision: 2, placeholder: '锁定金额', width: '120px' },
]

/** 策略配置表单默认值 */
export const STRATEGY_CONFIG_DEFAULTS = {
  warningLine: undefined,
  withdrawalLine: undefined,
  stockStatus: '持有',
  industry: '',
  stockSource: '',
  note: '',
  remark: '',
  gridTrading: '',
  tradingStrategy: '',
  stockLock: undefined,
  amountLock: undefined,
}