/**
 * 股票指标字段定义常量
 * 与策略配置解耦，DK状态属于股票指标而非策略配置
 */

/** BaseForm 字段配置数组（股票指标字段，tooltip 为悬停字段名时的大白话说明：作用 + 限制） */
/** @type {import('@/components/base').FieldConfig[]} */
export const STOCK_INDICATOR_FIELDS = [
  {
    prop: 'dkStatus', label: 'DK状态', type: 'select', dictKey: 'dk_status', placeholder: '选择DK状态', width: '120px', clearable: true,
    tooltip: '作用：提示当前更适合买入(D)还是卖出(K)。限制：只是方向参考，不保证准，震荡行情里容易反复打脸。',
  },
  {
    prop: 'bollStatus', label: 'BOLL', type: 'select', dictKey: 'boll_status', placeholder: '选择BOLL状态', width: '120px', clearable: true,
    tooltip: '作用：看股价走在"通道"的上/中/下哪个位置，判断价格偏高还是偏低、走势强不强。限制：横盘窄幅震荡时通道会失真，信号慢半拍，别单独当买卖依据。',
  },
  {
    prop: 'skdjStatus', label: 'SKDJ', type: 'select', dictKey: 'skdj_status', placeholder: '选择SKDJ状态', width: '120px', clearable: true,
    tooltip: '作用：短期超买超卖指标，金叉/死叉用来找短线买卖点。限制：太敏感，单边上涨或下跌时容易频繁出现假金叉假死叉，要配合其他指标确认。',
  },
  {
    prop: 'macdStatus', label: 'MACD', type: 'select', dictKey: 'macd_status', placeholder: '选择MACD状态', width: '130px', clearable: true,
    tooltip: '作用：看中期趋势方向和强弱（金叉死叉、红绿柱、背离）。限制：反应慢半拍，短线信号滞后；横盘时两条线反复缠绕，基本没参考价值。',
  },
  {
    prop: 'volumeStatus', label: '量能', type: 'select', dictKey: 'volume_status', placeholder: '选择量能状态', width: '130px', clearable: true,
    tooltip: '作用：看成交活跃度，放量=资金在动，缩量=大家在观望，判断涨跌有没有资金配合。限制：只反映活跃度不指示方向，大资金对倒也能造出假放量。',
  },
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
