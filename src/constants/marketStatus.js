/**
 * 市场状态常量与纯函数（上升/下跌/震荡/超买/超卖）
 * 供个人复盘页「市场状态确认弹窗 + 网格档位状态联动」使用：
 * - inferMarketStatusFromAi：从 AI 股票分析建议推断市场状态（关键词启发式）
 * - resolveGridTierForStatus：基准推荐档位 × 状态系数 → 调整后涨/跌档位
 *   基准优先取后端「涨跌幅→推荐档位」算法结果（stock_pool.grid_tier），
 *   状态只做单边风险修正（下跌/超卖调 down、超买调 up），不覆盖推荐算法。
 */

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
 * 默认状态系数表（与迁移 148 写入的 sys_configs.grid_status_factors 值一致）
 * up = 涨档（卖出%）系数、down = 跌档（买入%）系数：
 * - 下跌 down×1.5：跌档调大，避免下跌趋势中买入档过密贴近止损
 * - 超买 up×1.25：冲高卖出机会大，涨档放大
 * - 超卖 down×0.8：低位易反弹，买入档收窄避免错过
 * - 上升/震荡不调：涨跌幅推荐基准保持主导
 */
export const DEFAULT_GRID_STATUS_FACTORS = {
  上升: { up: 1, down: 1 },
  下跌: { up: 1, down: 1.5 },
  震荡: { up: 1, down: 1 },
  超买: { up: 1.25, down: 1 },
  超卖: { up: 1, down: 0.8 },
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
 * 基准档位 × 状态系数 → 调整后涨/跌档位
 * 基准回退链：gridTier（涨跌幅推荐算法结果）→ gridTrading（已配置档位）→ 默认 2.2/2；
 * 结果四舍五入 2 位小数（与档位输入框 precision: 2 对齐，规避浮点污染）。
 * 状态无系数（含上升/震荡系数 1）时结果等于基准原值。
 * @param {object} params
 * @param {{up:number,down:number}|null} params.basisTier 基准档位 {up:涨%,down:跌%}（splitGridTradingValue 结果）
 * @param {string|null} [params.status] 市场状态；空/未知状态视为不调整
 * @param {object|null} [params.factors] 状态系数表（grid_status_factors），缺省用内置默认
 * @returns {{up:number,down:number}|null} 调整后档位；无基准时返回 null
 */
export function resolveGridTierForStatus({ basisTier, status, factors } = {}) {
  if (!basisTier || !Number.isFinite(Number(basisTier.up)) || !Number.isFinite(Number(basisTier.down))) {
    return null
  }
  const table = factors && typeof factors === 'object' ? factors : DEFAULT_GRID_STATUS_FACTORS
  const f = status ? table[status] : null
  const upFactor = f && Number(f.up) > 0 ? Number(f.up) : 1
  const downFactor = f && Number(f.down) > 0 ? Number(f.down) : 1
  const round2 = (n) => Math.round(n * 100) / 100
  return {
    up: round2(Number(basisTier.up) * upFactor),
    down: round2(Number(basisTier.down) * downFactor),
  }
}

/**
 * 状态档位调整预览文案（弹窗内展示，确认前后同口径）
 * 示例：「推荐档位 涨3.2%/跌3%，按【下跌】调整 → 涨 3.2% / 跌 4.5%」
 * @returns {string} 无调整或无基准时返回 ''
 */
export function buildTierAdjustTip({ basisTier, tier, status } = {}) {
  if (!basisTier || !tier) return ''
  const changed = tier.up !== basisTier.up || tier.down !== basisTier.down
  const basisText = `基准档位 涨${basisTier.up}% / 跌${basisTier.down}%`
  if (!status || !changed) return `${basisText}，该状态不调整`
  return `${basisText}，按【${status}】调整 → 涨 ${tier.up}% / 跌 ${tier.down}%`
}
