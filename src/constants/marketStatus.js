/**
 * 市场状态常量与纯函数
 * 供个人复盘页「市场状态确认弹窗 + 网格档位状态联动」使用
 * 策略模式（数据字典 trading_strategy，迁移 150 重构）：
 * - 平衡木模式（默认/保守）：涨跌档位同步（up = down × 1.1 由 UI 层失焦联动维护），
 *   状态修正时等比例缩放两侧档位（修复旧版仅 down×1.5 单方向放大的不对称问题）
 * - 跷跷板模式（激进）：趋势方向侧不对称放大（趋势侧×2.0 / 另一侧×1.5），
 *   震荡状态退化为平衡木（up = down × 1.1 同步，系数×1.0）
 */

/** 策略模式常量（与数据字典 trading_strategy 值一致，迁移 150 写入） */
export const STRATEGY_MODES = {
  BALANCE_BEAM: '平衡木模式',  // 保守，适合震荡市：等比例缩放，修复单方向不对称
  SEESAW: '跷跷板模式',        // 激进，适合趋势市：趋势侧不对称放大
}

/** 市场状态选项（value 中文直存 stock_pool.market_status，与 stock_status 存中文惯例一致） */
export const MARKET_STATUS_OPTIONS = [
  { label: '上升', value: '上升', tagType: 'danger' },   // 红涨（A股惯例）
  { label: '下跌', value: '下跌', tagType: 'success' },   // 绿跌
  { label: '震荡', value: '震荡', tagType: 'info' },      // 灰
  { label: '超买', value: '超买', tagType: 'warning' },    // 橙（过热预警）
  { label: '超卖', value: '超卖', tagType: 'primary' },    // 蓝（低位机会）
]

/** 状态值 → el-tag 配色映射（HoldingInfoPanel 标签、弹窗选项共用） */
export const MARKET_STATUS_TAG_TYPE_MAP = Object.fromEntries(
  MARKET_STATUS_OPTIONS.map((o) => [o.value, o.tagType])
)

/**
 * 平衡木模式默认状态系数表（各市场状态等比例缩放，up/down 同系数）
 * 修复旧版「下跌 down×1.5」单方向放大的不对称问题：
 * 下跌时买入大跨度但卖出仍小跨度 → 连续操作后「高价买低价卖」
 * 新版下跌 up/down 同×1.5：整体网格等比变宽，买卖节奏同步
 */
export const DEFAULT_BALANCE_BEAM_FACTORS = {
  上升: { up: 1.2,  down: 1.2 },
  下跌: { up: 1.5,  down: 1.5 },
  震荡: { up: 1,    down: 1 },
  超买: { up: 1.25, down: 1.25 },
  超卖: { up: 0.8,  down: 0.8 },
}

/**
 * 跷跷板模式默认状态系数表（趋势方向侧×2.0 / 另一侧×1.5，不对称放大）
 * 下跌/超卖 → 跌档（买入）×2.0、涨档（卖出）×1.5
 * 上升/超买 → 涨档（卖出）×2.0、跌档（买入）×1.5
 * 震荡 → ×1.0 不调整（退化为平衡木，up = down × 1.1 由 UI 层维护）
 */
export const DEFAULT_SEESAW_FACTORS = {
  上升: { up: 2.0, down: 1.5 },
  下跌: { up: 1.5, down: 2.0 },
  震荡: { up: 1,   down: 1 },
  超买: { up: 2.0, down: 1.5 },
  超卖: { up: 1.5, down: 2.0 },
}

/**
 * AI 推断关键词规则（按优先级从高到低，命中即返回）
 * 优先级设计原则：极端信号（超买/超卖）最先；风险方向（下跌）先于机会方向（上升），
 * 保守优先避免漏报风险；「震荡」仅在明确出现震荡词时兜底；全不匹配返回 null 不弹窗
 */
const MARKET_STATUS_KEYWORDS = [
  { status: '超买', regex: /超买|过热|超涨|涨幅过大/ },
  { status: '超卖', regex: /超卖|超跌|跌幅过大/ },
  { status: '下跌', regex: /下跌|看跌|空头|死叉|趋势向下|走弱|跌破|承压|回落/ },
  { status: '上升', regex: /上升|上涨|看涨|多头|金叉|趋势向上|走强|突破/ },
  { status: '震荡', regex: /震荡|横盘|盘整|整理/ },
]

/**
 * 从 AI 股票分析结果推断市场状态
 * 拼接文本池：advice/suggest/assessment/trendAnalysis/priceStabilized
 *           + indicatorAnalysis[].analysis（6 维白话）
 *           + strategyAnalysis[] 的 direction/state/cross/analysis（战法维度）
 * 全不匹配返回 null（无足够依据不弹窗，宁可少弹不误弹）
 * @param {object|null} aiStock aiReviewResult.stocks[] 中该股的项（或 buildCurrentAiAssessment 结果）
 * @returns {string|null} '上升'|'下跌'|'震荡'|'超买'|'超卖'|null
 */
export function inferMarketStatusFromAi(aiStock) {
  if (!aiStock || typeof aiStock !== 'object') return null
  const parts = [
    aiStock.advice,
    aiStock.suggest,
    aiStock.assessment,
    aiStock.summary,
    aiStock.trendAnalysis,
    aiStock.priceStabilized,
  ]
  // 6 维功能指标白话（trend/support/reversal/volatility/volume/divergence）
  if (Array.isArray(aiStock.indicatorAnalysis)) {
    aiStock.indicatorAnalysis.forEach((it) => {
      if (it && typeof it === 'object') parts.push(it.analysis)
    })
  }
  // 战法维度（ma3ma8 的 direction 看涨/看跌/中性、cross 金叉/死叉、state、analysis）
  if (Array.isArray(aiStock.strategyAnalysis)) {
    aiStock.strategyAnalysis.forEach((it) => {
      if (it && typeof it === 'object') parts.push(it.direction, it.state, it.cross, it.analysis)
    })
  }
  const text = parts.filter((s) => typeof s === 'string' && s).join('；')
  if (!text) return null
  for (const rule of MARKET_STATUS_KEYWORDS) {
    if (rule.regex.test(text)) return rule.status
  }
  return null
}

/**
 * 基准档位 × 状态系数 → 调整后涨/跌档位（按策略模式选择系数表）
 * 基准回退链：gridTier（涨跌幅推荐算法结果）→ gridTrading（已配置档位）→ 默认 2.2/2
 * 结果四舍五入 2 位小数（与档位输入框 precision: 2 对齐，规避浮点污染）
 * 注：up = down × 1.1 同步关系由 UI 层（useStrategyConfig.handleGridTradingDownBlur）维护，
 *     此处仅做状态系数修正，不强制覆盖用户已配置的档位比例
 * @param {object} params
 * @param {{up:number,down:number}|null} params.basisTier 基准档位 {up:涨%,down:跌%}（splitGridTradingValue 结果）
 * @param {string|null} [params.status] 市场状态；空/未知状态视为不调整
 * @param {string|null} [params.strategy] 策略模式（STRATEGY_MODES）；空值按平衡木处理（保守）
 * @param {object|null} [params.factors] 状态系数表（grid_status_factors / grid_seesaw_factors），
 *   缺省按策略模式取内置默认（平衡木=等比 / 跷跷板=不对称）
 * @returns {{up:number,down:number}|null} 调整后档位；无基准时返回 null
 */
export function resolveGridTierForStatus({ basisTier, status, factors, strategy } = {}) {
  if (!basisTier || !Number.isFinite(Number(basisTier.up)) || !Number.isFinite(Number(basisTier.down)) || !status) {
    return basisTier || null
  }
  const isSeesaw = strategy === STRATEGY_MODES.SEESAW
  const defaultTable = isSeesaw ? DEFAULT_SEESAW_FACTORS : DEFAULT_BALANCE_BEAM_FACTORS
  const table = (factors && typeof factors === 'object') ? factors : defaultTable
  const f = table[status]
  if (!f) return basisTier
  const round2 = (n) => Math.round(n * 100) / 100
  const upFactor = Number(f.up) > 0 ? Number(f.up) : 1
  const downFactor = Number(f.down) > 0 ? Number(f.down) : 1
  if (upFactor === 1 && downFactor === 1) return basisTier
  return {
    up: round2(Number(basisTier.up) * upFactor),
    down: round2(Number(basisTier.down) * downFactor),
  }
}

/**
 * 跷跷板模式：趋势转换节点的调仓建议文案
 * 仅在跷跷板模式下有意义（平衡木模式等比缩放，无需考虑趋势转换）
 * @param {string} prevStatus 上一状态
 * @param {string} nextStatus 当前选中状态
 * @returns {string} 调仓建议文案；状态相同或非趋势转换时返回空串
 */
export function buildConversionAdvice(prevStatus, nextStatus) {
  if (!prevStatus || !nextStatus || prevStatus === nextStatus) return ''
  if (prevStatus === '下跌' && nextStatus === '上升') return '趋势由跌转升（转换节点），跷跷板模式建议：买入加仓'
  if (prevStatus === '上升' && nextStatus === '下跌') return '趋势由升转跌（转换节点），跷跷板模式建议：卖出减仓'
  if (nextStatus === '震荡') return '趋势转为震荡（转换节点），建议考虑切换为平衡木模式'
  return ''
}

/**
 * 状态档位调整预览文案（弹窗内展示，确认前后同口径）
 * 示例：「基准档位 涨3.2% / 跌3%，按【下跌】调整 → 涨 3.2% / 跌 4.5%」
 * @returns {string} 无调整或无基准时返回 ''
 */
export function buildTierAdjustTip({ basisTier, tier, status } = {}) {
  if (!basisTier || !tier) return ''
  const changed = tier.up !== basisTier.up || tier.down !== basisTier.down
  const basisText = `基准档位 涨${basisTier.up}% / 跌${basisTier.down}%`
  if (!status || !changed) return `${basisText}，该状态不调整`
  return `${basisText}，按【${status}】调整 → 涨 ${tier.up}% / 跌 ${tier.down}%`
}
