/**
 * 技术指标本地计算（基于日K OHLCV）
 * 参数对齐通达信/东财常见默认：MACD(12,26,9)、KDJ(9,3,3)、BOLL(20,2)、RSI(6/12/24)
 * 窗口不足处返回 null，供 ECharts 断线展示
 */

/**
 * 计算 EMA 序列（指数移动平均）
 * @param {Array<number|null|undefined>} values 数值序列
 * @param {number} period 周期
 * @returns {Array<number|null>}
 */
function calcEma(values, period) {
  const result = new Array(values.length).fill(null)
  const alpha = 2 / (period + 1)
  let ema = null
  let seedSum = 0
  let seedCount = 0

  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (v == null || !Number.isFinite(v)) {
      ema = null
      seedSum = 0
      seedCount = 0
      continue
    }
    if (ema == null) {
      seedSum += v
      seedCount += 1
      if (seedCount === period) {
        ema = seedSum / period
        result[i] = ema
      }
    } else {
      ema = alpha * v + (1 - alpha) * ema
      result[i] = ema
    }
  }
  return result
}

/**
 * 计算 MACD
 * @param {Array<{ close: number }>} klines 升序日K
 * @param {number} [fast=12]
 * @param {number} [slow=26]
 * @param {number} [signal=9]
 * @returns {{ dif: Array<number|null>, dea: Array<number|null>, macd: Array<number|null> }}
 */
export function calcMacd(klines, fast = 12, slow = 26, signal = 9) {
  const closes = klines.map((k) => Number(k.close))
  const emaFast = calcEma(closes, fast)
  const emaSlow = calcEma(closes, slow)
  const dif = closes.map((_, i) => {
    if (emaFast[i] == null || emaSlow[i] == null) return null
    return emaFast[i] - emaSlow[i]
  })
  const dea = calcEma(dif, signal)
  const macd = dif.map((d, i) => {
    if (d == null || dea[i] == null) return null
    return 2 * (d - dea[i])
  })
  return { dif, dea, macd }
}

/**
 * 计算 KDJ
 * @param {Array<{ high: number, low: number, close: number }>} klines 升序日K
 * @param {number} [period=9]
 * @param {number} [kSmooth=3]
 * @param {number} [dSmooth=3]
 * @returns {{ k: Array<number|null>, d: Array<number|null>, j: Array<number|null> }}
 */
export function calcKdj(klines, period = 9, kSmooth = 3, dSmooth = 3) {
  const len = klines.length
  const k = new Array(len).fill(null)
  const d = new Array(len).fill(null)
  const j = new Array(len).fill(null)

  let prevK = 50
  let prevD = 50

  for (let i = 0; i < len; i++) {
    if (i < period - 1) continue

    let highest = -Infinity
    let lowest = Infinity
    for (let t = i - period + 1; t <= i; t++) {
      const high = Number(klines[t].high)
      const low = Number(klines[t].low)
      if (Number.isFinite(high) && high > highest) highest = high
      if (Number.isFinite(low) && low < lowest) lowest = low
    }

    const close = Number(klines[i].close)
    let rsv = 50
    if (Number.isFinite(close) && highest !== lowest) {
      rsv = ((close - lowest) / (highest - lowest)) * 100
    }

    const curK = (prevK * (kSmooth - 1) + rsv) / kSmooth
    const curD = (prevD * (dSmooth - 1) + curK) / dSmooth
    const curJ = 3 * curK - 2 * curD

    k[i] = curK
    d[i] = curD
    j[i] = curJ
    prevK = curK
    prevD = curD
  }

  return { k, d, j }
}

/**
 * 计算布林带 BOLL
 * @param {Array<{ close: number }>} klines 升序日K
 * @param {number} [period=20]
 * @param {number} [stdMult=2]
 * @returns {{ mid: Array<number|null>, upper: Array<number|null>, lower: Array<number|null> }}
 */
export function calcBoll(klines, period = 20, stdMult = 2) {
  const len = klines.length
  const mid = new Array(len).fill(null)
  const upper = new Array(len).fill(null)
  const lower = new Array(len).fill(null)

  for (let i = 0; i < len; i++) {
    if (i < period - 1) continue

    let sum = 0
    for (let t = i - period + 1; t <= i; t++) {
      sum += Number(klines[t].close)
    }
    const mean = sum / period

    let variance = 0
    for (let t = i - period + 1; t <= i; t++) {
      const diff = Number(klines[t].close) - mean
      variance += diff * diff
    }
    const std = Math.sqrt(variance / period)

    mid[i] = mean
    upper[i] = mean + stdMult * std
    lower[i] = mean - stdMult * std
  }

  return { mid, upper, lower }
}

/**
 * 计算 SKDJ（慢速随机指标，9,3）
 * 官方通达信/东财公式：
 *   LOWV := LLV(LOW,N); HIGHV := HHV(HIGH,N);
 *   RSV  := EMA((CLOSE-LOWV)/(HIGHV-LOWV)*100, M);   // RSV 先做 M 日指数平滑
 *   K    := EMA(RSV, M);
 *   D    := MA(K, M);
 * @param {Array<{ high: number, low: number, close: number }>} klines 升序日K
 * @param {number} [period=9]
 * @param {number} [smooth=3]
 * @returns {{ k: Array<number|null>, d: Array<number|null> }}
 */
export function calcSkdj(klines, period = 9, smooth = 3) {
  const len = klines.length
  const rawRsv = new Array(len).fill(null)

  for (let i = 0; i < len; i++) {
    if (i < period - 1) continue

    let highest = -Infinity
    let lowest = Infinity
    for (let t = i - period + 1; t <= i; t++) {
      const high = Number(klines[t].high)
      const low = Number(klines[t].low)
      if (Number.isFinite(high) && high > highest) highest = high
      if (Number.isFinite(low) && low < lowest) lowest = low
    }

    const close = Number(klines[i].close)
    if (Number.isFinite(close) && highest !== lowest) {
      rawRsv[i] = ((close - lowest) / (highest - lowest)) * 100
    }
  }

  // 官方公式：RSV 本身先做 M 日 EMA，再对 RSV 做 M 日 EMA 得到 K
  const rsv = calcEma(rawRsv, smooth)
  const k = calcEma(rsv, smooth)
  const d = calcSma(k, smooth)
  return { k, d }
}

/**
 * 计算 SMA 序列（简单移动平均）
 * @param {Array<number|null|undefined>} values 数值序列
 * @param {number} period 周期
 * @returns {Array<number|null>}
 */
function calcSma(values, period) {
  const result = new Array(values.length).fill(null)
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) continue
    let sum = 0
    for (let t = i - period + 1; t <= i; t++) {
      const v = values[t]
      if (v == null || !Number.isFinite(v)) {
        sum = NaN
        break
      }
      sum += v
    }
    if (Number.isFinite(sum)) result[i] = sum / period
  }
  return result
}

/**
 * 计算 MA3/MA8 移动平均线（简单移动平均，38战法用）
 * 口径与后端 qz-backend/src/utils/techIndicators.ts 的 calcMa3Ma8 保持一致
 * @param {Array<{ close: number }>} klines 升序日K
 * @returns {{ ma3: Array<number|null>, ma8: Array<number|null> }} 各序列与输入等长，窗口不足处为 null
 */
export function calcMa3Ma8(klines) {
  const closes = klines.map((k) => Number(k.close))
  return {
    ma3: calcSma(closes, 3),
    ma8: calcSma(closes, 8),
  }
}

/**
 * 计算单只股票 38战法完整指标与评分
 * 评分口径与权重严格对齐后端 boardMa38Score.service.ts 的 computeIndicators / MA38_SCORE_WEIGHTS：
 *   goldenCross:2 / trend:2 / trendScope:1 / newHighLow:1 / highLow:1
 * 明细：
 *   - 金叉 +2 ／ 死叉 -2（prev MA3<=MA8 且 cur MA3>MA8；反之死叉）
 *   - 趋势   多头 +2 ／ 空头 -2（curMA3 与 curMA8 比较）
 *   - 趋势涨缩 +1 ／ -1（|curDiff| 与 |prevDiff| 比较，prevDiff 非 0）
 *   - 创新高 +1 ／ 新低 -1（收盘 >= 近20日高 / <= 近20日低）
 *   - 高低点 +1 ／ -1（收盘 > 上交易日近20日高 / < 上交易日近20日低）
 * @param {Array<{ date: string, open: number, close: number, high: number, low: number }>} klines 升序日K
 * @returns {object} 与后端 Ma38Indicators 同构：close/ma3/ma8/diffPct/prevMa3/prevMa8/prevDiffPct/high20/low20/prevHigh20/prevLow20/tradeDate/ok/scores
 */
export function calcMa38Indicators(klines) {
  const empty = {
    close: null, ma3: null, ma8: null, diffPct: null,
    prevMa3: null, prevMa8: null, prevDiffPct: null,
    high20: null, low20: null, prevHigh20: null, prevLow20: null,
    tradeDate: null, ok: false, scores: null,
  }
  const list = Array.isArray(klines) ? klines : []
  if (list.length < 8) return empty

  const closes = list.map((k) => Number(k.close))
  const last = closes.length - 1
  const { ma3, ma8 } = calcMa3Ma8(list)
  const curMa3 = Number(ma3[last])
  const curMa8 = Number(ma8[last])
  const prevMa3 = last - 1 >= 0 ? Number(ma3[last - 1]) : Number.NaN
  const prevMa8 = last - 1 >= 0 ? Number(ma8[last - 1]) : Number.NaN

  const isNum = (v) => Number.isFinite(v)
  const ok = isNum(curMa3) && isNum(curMa8)

  const diff = (a, b) => (isNum(a) && isNum(b) && b > 0 ? ((a - b) / b) * 100 : Number.NaN)
  const curDiff = diff(curMa3, curMa8)
  const prevDiff = last - 1 >= 0 ? diff(prevMa3, prevMa8) : Number.NaN

  // 近20日高/低（含当日）与上一交易日20日窗口（不含当日）
  const win = closes.slice(-20)
  const prevWin = last > 0 ? closes.slice(-21, -1) : []
  const high20 = win.length ? Math.max(...win) : Number.NaN
  const low20 = win.length ? Math.min(...win) : Number.NaN
  const prevHigh20 = prevWin.length ? Math.max(...prevWin) : Number.NaN
  const prevLow20 = prevWin.length ? Math.min(...prevWin) : Number.NaN
  const curClose = Number(closes[last])

  let scores = null
  if (ok) {
    // 权重：金叉2 趋势2 趋势涨缩1 新高1 高低点1
    let goldenCross = 0
    if (isNum(prevMa3) && isNum(prevMa8)) {
      if (prevMa3 <= prevMa8 && curMa3 > curMa8) goldenCross = 2
      else if (prevMa3 >= prevMa8 && curMa3 < curMa8) goldenCross = -2
    }
    const trend = curMa3 > curMa8 ? 2 : curMa3 < curMa8 ? -2 : 0
    let trendScope = 0
    if (isNum(curDiff) && isNum(prevDiff) && prevDiff !== 0) {
      if (Math.abs(curDiff) > Math.abs(prevDiff)) trendScope = 1
      else if (Math.abs(curDiff) < Math.abs(prevDiff)) trendScope = -1
    }
    let newHighLow = 0
    if (isNum(high20) && curClose >= high20) newHighLow = 1
    else if (isNum(low20) && curClose <= low20) newHighLow = -1
    let highLow = 0
    if (isNum(prevHigh20) && curClose > prevHigh20) highLow = 1
    else if (isNum(prevLow20) && curClose < prevLow20) highLow = -1

    scores = { goldenCross, trend, trendScope, newHighLow, highLow, total: goldenCross + trend + trendScope + newHighLow + highLow }
  }

  return {
    close: isNum(curClose) ? curClose : null,
    ma3: isNum(curMa3) ? curMa3 : null,
    ma8: isNum(curMa8) ? curMa8 : null,
    diffPct: isNum(curDiff) ? curDiff : null,
    prevMa3: isNum(prevMa3) ? prevMa3 : null,
    prevMa8: isNum(prevMa8) ? prevMa8 : null,
    prevDiffPct: isNum(prevDiff) ? prevDiff : null,
    high20: isNum(high20) ? high20 : null,
    low20: isNum(low20) ? low20 : null,
    prevHigh20: isNum(prevHigh20) ? prevHigh20 : null,
    prevLow20: isNum(prevLow20) ? prevLow20 : null,
    tradeDate: list[last]?.date || null,
    ok,
    scores,
  }
}

/**
 * 一次性计算 MACD / KDJ / BOLL / SKDJ
 * @param {Array<{ open: number, close: number, high: number, low: number }>} klines 升序日K
 * @returns {{ macd: ReturnType<typeof calcMacd>, kdj: ReturnType<typeof calcKdj>, boll: ReturnType<typeof calcBoll>, skdj: ReturnType<typeof calcSkdj> }}
 */
export function calcTechIndicators(klines) {
  const list = Array.isArray(klines) ? klines : []
  return {
    macd: calcMacd(list),
    kdj: calcKdj(list),
    boll: calcBoll(list),
    skdj: calcSkdj(list),
  }
}

/**
 * 计算 RSI（相对强弱指标，简单移动平均口径）
 * 为什么用 SMA：与通达信/东财默认 RSI 口径一致，且窗口内数值可直接解释为平均涨跌幅
 * @param {Array<{ close: number }>} klines 升序日K
 * @param {number[]} [periods=[6, 12, 24]] 计算周期
 * @returns {Record<number, Array<number|null>>} key 为周期，序列与输入等长，窗口不足处为 null
 */
export function calcRsi(klines, periods = [6, 12, 24]) {
  const list = Array.isArray(klines) ? klines : []
  const closes = list.map((k) => Number(k.close))
  /** @type {Record<number, Array<number|null>>} */
  const result = {}

  periods.forEach((item) => {
    const period = Number(item)
    const series = new Array(closes.length).fill(null)
    if (!(period > 0)) {
      result[period] = series
      return
    }

    // 第 period 根之前没有足够的涨跌样本，保持 null
    for (let i = period; i < closes.length; i++) {
      let gain = 0
      let loss = 0
      let invalid = false
      for (let t = i - period + 1; t <= i; t++) {
        const prev = closes[t - 1]
        const cur = closes[t]
        if (!Number.isFinite(prev) || !Number.isFinite(cur)) {
          invalid = true
          break
        }
        const diff = cur - prev
        if (diff > 0) gain += diff
        else loss -= diff
      }
      if (invalid) continue

      const avgGain = gain / period
      const avgLoss = loss / period
      let value = 50
      if (avgLoss === 0 && avgGain > 0) value = 100
      else if (avgGain + avgLoss > 0) value = (avgGain / (avgGain + avgLoss)) * 100
      series[i] = Number(value.toFixed(2))
    }

    result[period] = series
  })

  return result
}

/**
 * 计算 OBV（能量潮）
 * 经典口径：收盘上涨累加当日成交量，下跌累减，持平不变
 * @param {Array<{ close: number, volume: number }>} klines 升序日K
 * @returns {number[]} 与输入等长的累计序列，首根为 0
 */
export function calcObv(klines) {
  const list = Array.isArray(klines) ? klines : []
  const result = new Array(list.length).fill(0)

  for (let i = 1; i < list.length; i++) {
    const prevClose = Number(list[i - 1].close)
    const close = Number(list[i].close)
    const volume = Number(list[i].volume) || 0
    let delta = 0
    if (close > prevClose) delta = volume
    else if (close < prevClose) delta = -volume
    result[i] = result[i - 1] + delta
  }

  return result
}
