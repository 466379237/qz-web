/**
 * 股票指标字段定义常量
 * 与策略配置解耦，DK状态属于股票指标而非策略配置
 */

/** BaseForm 字段配置数组（股票指标字段） */
export const STOCK_INDICATOR_FIELDS = [
  { prop: 'dkStatus', label: 'DK状态', type: 'select', dictKey: 'dk_status', placeholder: '选择DK状态', width: '120px', clearable: true },
  { prop: 'bollStatus', label: 'BOLL', type: 'select', dictKey: 'boll_status', placeholder: '选择BOLL状态', width: '120px', clearable: true },
]

/** 股票指标表单默认值 */
export const STOCK_INDICATOR_DEFAULTS = {
  dkStatus: '',  // DK状态（D/K，默认空）
  bollStatus: '', // BOLL指标（上区/下区/持续突破/持续下跌，默认空）
}
