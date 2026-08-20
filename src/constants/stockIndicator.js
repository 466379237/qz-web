/**
 * 股票指标字段定义常量
 * 与策略配置解耦，DK状态属于股票指标而非策略配置
 */

/** BaseForm 字段配置数组（股票指标字段） */
export const STOCK_INDICATOR_FIELDS = [
  { prop: 'dkStatus', label: 'DK状态', type: 'select', dictKey: 'dk_status', placeholder: '选择DK状态', width: '120px', clearable: true },
  { prop: 'bollStatus', label: 'BOLL', type: 'select', dictKey: 'boll_status', placeholder: '选择BOLL状态', width: '120px', clearable: true },
  { prop: 'skdjStatus', label: 'SKDJ', type: 'select', dictKey: 'skdj_status', placeholder: '选择SKDJ状态', width: '120px', clearable: true },
  { prop: 'macdStatus', label: 'MACD', type: 'select', dictKey: 'macd_status', placeholder: '选择MACD状态', width: '130px', clearable: true },
  { prop: 'volumeStatus', label: '量能', type: 'select', dictKey: 'volume_status', placeholder: '选择量能状态', width: '130px', clearable: true },
]

/** 股票指标表单默认值 */
export const STOCK_INDICATOR_DEFAULTS = {
  dkStatus: '',  // DK状态（D/K，默认空）
  bollStatus: '', // BOLL指标（上区待涨/上区下跌/下区待涨/下区下跌/中间/持续突破/持续下跌/上涨迟滞/下跌企稳，默认空）
  skdjStatus: '', // SKDJ指标（金叉/趋势向上/死叉/趋势向下/上涨迟滞/下跌企稳，默认空）
  // MACD指标：零上金叉/零下金叉/红柱放大/趋势向上/零上死叉/零下死叉/绿柱缩短/趋势向下/顶背离/底背离
  macdStatus: '',
  // 量能状态：放量上涨/放量下跌/缩量上涨/缩量下跌/平量/天量/地量/放量滞涨
  volumeStatus: '',
}
