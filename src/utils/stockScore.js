/**
 * stockScore 股票评分纯函数
 * 将股票指标状态值（DK/BOLL/SKDJ/MACD）与评估条件符合/不符合情况
 * 映射为统一信号并计算 0-10 分综合评分，供前端实时展示。
 * 无 Vue 依赖，可直接单测。
 */

/** 信号常量：看多=1 / 中性=0 / 看空=-1 */
export const STOCK_SIGNAL = { BULL: 1, NEUTRAL: 0, BEAR: -1 }

/** 信号中文文案 */
export const STOCK_SIGNAL_TEXT = { 1: '看多', 0: '中性', '-1': '看空' }

/**
 * 指标状态值 → 信号 映射表（key 与 useStockIndicator 表单字段一致）
 * 规则说明：看多=1（红）、看空=-1（绿）、中性=0（灰），遵循 A 股红涨绿跌惯例。
 * 此映射为产品规则预设，如需调整看多/看空归属，直接修改本表即可。
 */
export const STOCK_INDICATOR_SIGNAL_MAP = {
  dkStatus: {
    D: STOCK_SIGNAL.BULL,  // D状态（看多/红）
    K: STOCK_SIGNAL.BEAR,  // K状态（看空/绿）
  },
  bollStatus: {
    '下轨蓄势': STOCK_SIGNAL.BULL, // 下轨等待反弹，低位机会区
    '持续突破': STOCK_SIGNAL.BULL, // 强势上攻
    '下跌企稳': STOCK_SIGNAL.BULL, // 下跌后企稳
    '中轨附近': STOCK_SIGNAL.NEUTRAL, // 中轨附近震荡
    '上轨整理': STOCK_SIGNAL.NEUTRAL, // 上轨动能减弱待变盘
    '上涨迟滞': STOCK_SIGNAL.NEUTRAL, // 上涨动能减弱
    '上轨回落': STOCK_SIGNAL.BEAR,  // 上轨区开始回落
    '下轨下探': STOCK_SIGNAL.BEAR,  // 下轨继续阴跌
    '持续下跌': STOCK_SIGNAL.BEAR,  // 持续走弱
  },
  skdjStatus: {
    '金叉': STOCK_SIGNAL.BULL,
    '趋势向上': STOCK_SIGNAL.BULL,
    '下跌企稳': STOCK_SIGNAL.BULL,
    '上涨迟滞': STOCK_SIGNAL.NEUTRAL,
    '死叉': STOCK_SIGNAL.BEAR,
    '趋势向下': STOCK_SIGNAL.BEAR,
  },
  macdStatus: {
    '零轴上金叉': STOCK_SIGNAL.BULL, // 零轴上方金叉：强势看多（最强）
    '零轴下金叉': STOCK_SIGNAL.BULL, // 零轴下方金叉：反弹信号（弱于零轴上金叉）
    '趋势向上': STOCK_SIGNAL.BULL, // DIF/DEA 趋势上行
    '红柱放大': STOCK_SIGNAL.BULL, // 多头动能持续放大
    '下跌企稳': STOCK_SIGNAL.BULL, // 下跌后企稳，底部信号
    '上涨迟滞': STOCK_SIGNAL.NEUTRAL, // 上涨动能减弱（观望）
    '绿柱缩短': STOCK_SIGNAL.NEUTRAL, // 空头动能减弱但尚未翻多，观望
    '零轴上死叉': STOCK_SIGNAL.BEAR, // 零轴上方死叉：高位回落
    '零轴下死叉': STOCK_SIGNAL.BEAR, // 零轴下方死叉：弱势延续（最弱）
    '趋势向下': STOCK_SIGNAL.BEAR, // DIF/DEA 趋势下行
  },
  volumeStatus: {
    '放量上涨': STOCK_SIGNAL.BULL, // 价涨量增，健康上涨
    '缩量下跌': STOCK_SIGNAL.BULL, // 下跌无量，抛压衰竭
    '地量': STOCK_SIGNAL.BULL,     // 极度缩量，底部信号
    '平量': STOCK_SIGNAL.NEUTRAL,  // 量能平稳，方向不明
    '缩量上涨': STOCK_SIGNAL.NEUTRAL, // 无量上涨，动能存疑
    '放量下跌': STOCK_SIGNAL.BEAR, // 放量杀跌，恐慌出逃
    '天量': STOCK_SIGNAL.BEAR,     // 历史天量，头部信号
    '放量滞涨': STOCK_SIGNAL.BEAR, // 放量不涨，主力出货
  },
}

/** 指标显示名（用于评分面板展示） */
export const STOCK_INDICATOR_LABELS = {
  dkStatus: 'DK状态',
  bollStatus: 'BOLL',
  skdjStatus: 'SKDJ',
  macdStatus: 'MACD',
  volumeStatus: '量能',
}

/**
 * 指标权重预设（依据反应时间与准确率综合评定）
 * - reactionTime 反应时间：快/中/慢 —— 反应越快的指标信号越领先，参考价值越高
 * - accuracy 准确率：高/中/低 —— 历史越准的指标对综合分影响越大
 * - weight 权重系数：由反应时间与准确率综合得出的加权系数，可在此处一键调整
 * 作用：加权评分使"反应快/准确率高的指标"对综合分贡献更大，
 * 避免所有指标等权导致评分无区分度（仅权重低的指标看多时，分数不会虚高）。
 */
export const STOCK_INDICATOR_WEIGHTS = {
  dkStatus: { reactionTime: '快', accuracy: '高', weight: 3 },
  skdjStatus: { reactionTime: '快', accuracy: '中', weight: 2.5 },
  bollStatus: { reactionTime: '中', accuracy: '中', weight: 2 },
  macdStatus: { reactionTime: '慢', accuracy: '高', weight: 3 },
  volumeStatus: { reactionTime: '快', accuracy: '中', weight: 2.5 },
}

/**
 * 获取单个指标状态值对应的信号（未知/空值返回中性）
 * @param {string} key 指标字段名（dkStatus/bollStatus/skdjStatus/macdStatus）
 * @param {string} value 指标状态值
 * @returns {number} STOCK_SIGNAL
 */
export function getIndicatorSignal(key, value) {
  const map = STOCK_INDICATOR_SIGNAL_MAP[key]
  if (!map) return STOCK_SIGNAL.NEUTRAL
  return map[value] ?? STOCK_SIGNAL.NEUTRAL
}

/**
 * 计算指标评分（0-10）与信号明细
 * 公式：5 + (Σ(指标信号 × 指标权重) ÷ Σ已设置指标权重) × 5
 * 权重取自 STOCK_INDICATOR_WEIGHTS（反应时间/准确率综合预设），
 * 反应快、准确率高的指标对综合分影响更大；明细按权重降序排列。
 * 全部看多=10、全部看空=0、全部中性/未设置=5；未设置的指标不计入权重分母
 * @param {object} form 指标表单 { dkStatus, bollStatus, skdjStatus, macdStatus }
 * @returns {{ score: number, breakdown: Array<{key,label,signal,value,weight,reactionTime,accuracy}>, setCount: number, totalWeight: number }}
 */
export function calcIndicatorScore(form = {}) {
  const keys = Object.keys(STOCK_INDICATOR_SIGNAL_MAP)
  const breakdown = []
  let weightedSignalSum = 0
  let totalWeight = 0

  for (const key of keys) {
    const value = form[key] || ''
    if (!value) continue
    const signal = getIndicatorSignal(key, value)
    const weight = STOCK_INDICATOR_WEIGHTS[key]?.weight ?? 1
    breakdown.push({
      key,
      label: STOCK_INDICATOR_LABELS[key] || key,
      signal,
      value,
      weight,
      reactionTime: STOCK_INDICATOR_WEIGHTS[key]?.reactionTime || '',
      accuracy: STOCK_INDICATOR_WEIGHTS[key]?.accuracy || '',
    })
    weightedSignalSum += signal * weight
    totalWeight += weight
  }

  // 明细按权重降序排列：反应时间/准确率越占优的指标越靠前
  breakdown.sort((a, b) => b.weight - a.weight)

  // 无任何已设置指标时按中性 5 分处理
  const avgSignal = totalWeight > 0 ? weightedSignalSum / totalWeight : 0
  const score = Math.round((5 + avgSignal * 5) * 10) / 10

  return { score, breakdown, setCount: breakdown.length, totalWeight }
}

/**
 * 计算评估条件得分（0-10，按符合率）
 * @param {{ met?: string[], unmatched?: string[] }} conditions 符合/不符合条件值列表
 * @returns {{ score: number, metCount: number, totalCount: number, rate: number }}
 */
export function calcAssessmentScore(conditions = {}) {
  const met = Array.isArray(conditions?.met) ? conditions.met : []
  const unmatched = Array.isArray(conditions?.unmatched) ? conditions.unmatched : []
  const metCount = met.length
  const totalCount = metCount + unmatched.length
  const rate = totalCount > 0 ? metCount / totalCount : 0
  const score = totalCount > 0 ? Math.round(rate * 100) / 10 : 0
  return { score, metCount, totalCount, rate }
}

/**
 * 计算综合评分（0-10，四舍五入保留 1 位小数）
 * 无条件时综合评分 = 指标得分；有条件时 = 指标×0.6 + 条件×0.4
 * @param {number} indicatorScore 指标得分
 * @param {number} assessmentScore 条件得分
 * @param {boolean} hasConditions 是否存在评估条件
 * @returns {number}
 */
export function calcOverallScore(indicatorScore, assessmentScore, hasConditions) {
  if (!hasConditions) return indicatorScore
  return Math.round((indicatorScore * 0.6 + assessmentScore * 0.4) * 10) / 10
}

/**
 * 评分等级（合格线 6.0，红强绿弱，与 AI 周报评分约定一致）
 * @param {number} score 综合评分
 * @returns {{ level: string, className: string }}
 */
export function scoreLevel(score) {
  if (score >= 6) return { level: '强', className: 'score-level--strong' }
  if (score >= 4) return { level: '中性', className: 'score-level--neutral' }
  return { level: '弱', className: 'score-level--weak' }
}

/** 评分行标签（写入复盘笔记的结构化标签，加载时被剥离） */
export const SCORE_TAG = '【综合评分】'

/**
 * 生成可写入复盘笔记的评分行文本（如：【综合评分】7.5分（强）｜DK状态:看多｜BOLL:看多…）
 * 与 StockScorePanel 展示口径一致（综合评分含条件权重、信号明细只看多/中性/看空）
 * @param {object} form 指标表单 { dkStatus, bollStatus, skdjStatus, macdStatus }
 * @param {{ met?: string[], unmatched?: string[] }} conditions 评估条件符合/不符合列表
 * @returns {string} 评分行文本；未设置任何指标时返回空串（不写入笔记）
 */
export function formatScoreLine(form = {}, conditions = {}) {
  const indicator = calcIndicatorScore(form)
  if (indicator.setCount === 0) return ''
  const assessment = calcAssessmentScore(conditions)
  const overall = calcOverallScore(indicator.score, assessment.score, assessment.totalCount > 0)
  const level = scoreLevel(overall).level
  const signals = indicator.breakdown.map(b => `${b.label}:${STOCK_SIGNAL_TEXT[b.signal] || '中性'}`)
  const signalsText = signals.length ? `｜${signals.join('｜')}` : ''
  return `${SCORE_TAG}${overall.toFixed(1)}分（${level}）${signalsText}`
}
