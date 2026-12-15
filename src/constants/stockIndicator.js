/**
 * 股票指标字段定义常量
 * 与策略配置解耦，DK状态属于股票指标而非策略配置
 * 选项体系（2026-12 专家梳理）：每个下拉按「看多 / 观望 / 看空」分组展示（与 stockScore 信号映射同构），
 * 改值与副文案由迁移 247RenameIndicatorStatusDicts.sql 落库。
 */

/** BaseForm 字段配置数组（股票指标字段，tooltip 为悬停字段名时的大白话说明：作用 + 限制） */
/** @type {import('@/components/base').FieldConfig[]} */
export const STOCK_INDICATOR_FIELDS = [
  {
    prop: 'dkStatus', label: 'DK状态', type: 'select', dictKey: 'dk_status', placeholder: '选择DK状态', width: '120px', clearable: true,
    optionGroups: { D: '看多', K: '看空' },
    tooltip: '作用：提示当前更适合买入(D)还是卖出(K)。限制：只是方向参考，不保证准，震荡行情里容易反复打脸。',
  },
  {
    prop: 'bollStatus', label: 'BOLL', type: 'select', dictKey: 'boll_status', placeholder: '选择BOLL状态', width: '120px', clearable: true,
    // 分组与排序与字典 sort 一致：看多(下轨蓄势/持续突破/下跌企稳) → 观望(中轨附近/上轨整理/上涨迟滞) → 看空(上轨回落/下轨下探/持续下跌)
    optionGroups: {
      下轨蓄势: '看多', 持续突破: '看多', 下跌企稳: '看多',
      中轨附近: '观望', 上轨整理: '观望', 上涨迟滞: '观望',
      上轨回落: '看空', 下轨下探: '看空', 持续下跌: '看空',
    },
    tooltip: '作用：看股价走在"通道"的上/中/下哪个位置，判断价格偏高还是偏低、走势强不强。限制：横盘窄幅震荡时通道会失真，信号慢半拍，别单独当买卖依据。',
  },
  {
    prop: 'skdjStatus', label: 'SKDJ', type: 'select', dictKey: 'skdj_status', placeholder: '选择SKDJ状态', width: '120px', clearable: true,
    // 分组：看多(金叉/趋势向上/下跌企稳) → 观望(上涨迟滞) → 看空(死叉/趋势向下)
    optionGroups: {
      金叉: '看多', 趋势向上: '看多', 下跌企稳: '看多',
      上涨迟滞: '观望',
      死叉: '看空', 趋势向下: '看空',
    },
    tooltip: '作用：短期超买超卖指标，金叉/死叉用来找短线买卖点。限制：太敏感，单边上涨或下跌时容易频繁出现假金叉假死叉，要配合其他指标确认。',
  },
  {
    prop: 'macdStatus', label: 'MACD', type: 'select', dictKey: 'macd_status', placeholder: '选择MACD状态', width: '130px', clearable: true,
    // 分组：看多(零轴上金叉/零轴下金叉/红柱放大/趋势向上/下跌企稳) → 观望(绿柱缩短/上涨迟滞) → 看空(零轴上死叉/零轴下死叉/趋势向下)
    optionGroups: {
      零轴上金叉: '看多', 零轴下金叉: '看多', 红柱放大: '看多', 趋势向上: '看多', 下跌企稳: '看多',
      绿柱缩短: '观望', 上涨迟滞: '观望',
      零轴上死叉: '看空', 零轴下死叉: '看空', 趋势向下: '看空',
    },
    tooltip: '作用：看中期趋势方向和强弱（金叉死叉、红绿柱、背离）。限制：反应慢半拍，短线信号滞后；横盘时两条线反复缠绕，基本没参考价值。',
  },
  {
    prop: 'volumeStatus', label: '量能', type: 'select', dictKey: 'volume_status', placeholder: '选择量能状态', width: '130px', clearable: true,
    // 分组：看多(放量上涨/缩量下跌/地量) → 观望(平量/缩量上涨) → 看空(放量下跌/放量滞涨/天量)
    optionGroups: {
      放量上涨: '看多', 缩量下跌: '看多', 地量: '看多',
      平量: '观望', 缩量上涨: '观望',
      放量下跌: '看空', 放量滞涨: '看空', 天量: '看空',
    },
    tooltip: '作用：看成交活跃度，放量=资金在动，缩量=大家在观望，判断涨跌有没有资金配合。限制：只反映活跃度不指示方向，大资金对倒也能造出假放量。',
  },
]

/** 价格/盈亏主图的平均持股周期（按最近 N 个交易日计算） */
export const QUANTITY_AVG_DAY_OPTIONS = [3, 8, 20]

/** 股票指标表单默认值 */
export const STOCK_INDICATOR_DEFAULTS = {
  dkStatus: '',  // DK状态（D/K，默认空）
  bollStatus: '', // BOLL指标（下轨蓄势/持续突破/下跌企稳/中轨附近/上轨整理/上涨迟滞/上轨回落/下轨下探/持续下跌，默认空）
  skdjStatus: '', // SKDJ指标（金叉/趋势向上/下跌企稳/上涨迟滞/死叉/趋势向下，默认空）
  // MACD指标：零轴上金叉/零轴下金叉/红柱放大/趋势向上/下跌企稳/绿柱缩短/上涨迟滞/零轴上死叉/零轴下死叉/趋势向下
  macdStatus: '',
  // 量能状态：放量上涨/缩量下跌/地量/平量/缩量上涨/放量下跌/放量滞涨/天量
  volumeStatus: '',
}
