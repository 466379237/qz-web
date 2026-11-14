/**
 * 个人复盘 - 复盘轨迹「明后两日预测」占位实现
 *
 * 口径：扇形方向由「股票指标综合评分（0-10）」决定，不再依赖「预计明天涨跌」。
 *  - 5 分 = 中性（方向正前方，0%）
 *  - 10 分 = 最强看多（+10%），0 分 = 最强看空（-10%）
 *  - 明后两天共用同一预测中心价，T+2 区间比 T+1 更宽（时间越远越不确定）
 *
 * 图表组件只依赖本文件返回的结构；后续替换成真实预测算法（技术指标/AI/后端模型）时，
 * 只需改这里，不用动 useReviewTrajectory / ReviewTrajectoryChart。
 *
 * @returns {{
 *   score: number,
 *   pct: number,
 *   direction: 'up' | 'down' | 'flat',
 *   t1: { low: number, high: number, mid: number },
 *   t2: { low: number, high: number, mid: number },
 * } | null}
 */

/** 预测带宽（相对中心价的比例）：T+1 ±0.8%，T+2 ±1.5% */
export const FORECAST_BAND_RATIO = { t1: 0.008, t2: 0.015 }

/** 综合评分每 1 分对应的方向涨跌幅（%）：5 分中性，10 分 +10%，0 分 -10% */
export const FORECAST_PCT_PER_SCORE = 2

/**
 * 依据综合评分生成明后两日的价格区间
 * @param {object} params
 * @param {number|string} params.close 今日收盘价
 * @param {number|string} [params.score] 股票指标综合评分（0-10），缺失按 5 分中性处理
 */
export function buildTrajectoryForecast({ close, score } = {}) {
  const base = Number(close)
  if (!Number.isFinite(base) || base <= 0) return null

  const rawScore = Number(score)
  const safeScore = Number.isFinite(rawScore) ? Math.min(10, Math.max(0, rawScore)) : 5
  const pct = (safeScore - 5) * FORECAST_PCT_PER_SCORE
  const direction = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'

  // 明后两天共用同一中心价：方向由评分决定，时间越远只放宽区间
  const mid = base * (1 + pct / 100)
  const makeDay = (bandRatio) => ({
    mid: Number(mid.toFixed(3)),
    low: Number((mid * (1 - bandRatio)).toFixed(3)),
    high: Number((mid * (1 + bandRatio)).toFixed(3)),
  })

  return {
    score: safeScore,
    pct,
    direction,
    t1: makeDay(FORECAST_BAND_RATIO.t1),
    t2: makeDay(FORECAST_BAND_RATIO.t2),
  }
}
