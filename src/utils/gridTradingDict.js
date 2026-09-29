/**
 * 网格交易字典工具函数
 * 根据证券类型（股票/ETF/转债）返回对应的网格交易字典键
 */
import { getSecurityType } from './securityType'

/**
 * 根据证券类型获取网格交易字典键
 * @param {string} securityType 证券类型（STOCK/ETF/CB）
 * @returns {string} 字典键
 */
export function getGridTradingDictKey(securityType) {
  const type = String(securityType || 'STOCK').toUpperCase()
  if (type === 'ETF') return 'grid_trading_etf'
  if (type === 'CB') return 'grid_trading_cb'
  return 'grid_trading'
}

/**
 * 根据证券代码获取网格交易字典键
 * @param {string} stockCode 证券代码
 * @returns {string} 字典键
 */
export function getGridTradingDictKeyByCode(stockCode) {
  return getGridTradingDictKey(getSecurityType(stockCode))
}

/**
 * 数值四舍五入保留 2 位小数
 * 用于规避浮点运算/字典值带来的精度污染（如 3.200000047683716 显示到输入框或落库）
 * @param {number} n 原始数值
 * @returns {number} 保留 2 位小数的数值
 */
function roundTo2(n) {
  return Math.round(n * 100) / 100
}

/**
 * 规范化待合并的档位值：空值原样返回，数字统一四舍五入保留 2 位小数（与输入框 precision 对齐）
 * @param {number|undefined|null|string} v 涨/跌输入值
 * @returns {number|undefined|null|string}
 */
function normalizeTierValue(v) {
  if (v === undefined || v === null || v === '') return v
  const n = Number(v)
  if (!Number.isFinite(n)) return v
  return roundTo2(n)
}

/**
 * 拆分网格交易档位字符串 "涨/跌"（如 "4/2.5"、"3.2/3"）
 * 前段=涨(卖出%)，后段=跌(买入%)；任一缺失/非法回退 null
 * 数值统一四舍五入保留 2 位小数，规避字典值精度污染（3.200000047683716 → 3.2）
 * @param {string|null} value gridTrading 历史值（旧字符串直存格式）
 * @returns {{ up: number|null, down: number|null }|null}
 */
export function splitGridTradingValue(value) {
  if (value == null || value === '') return null
  const [upStr, downStr] = String(value).split('/')
  const up = Number(upStr)
  const down = downStr !== undefined ? Number(downStr) : NaN
  if (!Number.isFinite(up) || !Number.isFinite(down)) return null
  return { up: roundTo2(up), down: roundTo2(down) }
}

/**
 * 合并涨/跌两值为档位字符串 "涨/跌"（与 splitGridTradingValue 互为逆操作）
 * 两值均空 → undefined（不提交，避免覆盖历史数据）；仅填一项保留单边
 * 合并前数值统一四舍五入 2 位小数，避免浮点值污染落库数据
 * @param {number|undefined} up 涨(%)
 * @param {number|undefined} down 跌(%)
 * @returns {string|undefined}
 */
export function mergeGridTradingValue(up, down) {
  const upV = normalizeTierValue(up)
  const downV = normalizeTierValue(down)
  const upOk = upV !== undefined && upV !== null && upV !== ''
  const downOk = downV !== undefined && downV !== null && downV !== ''
  if (!upOk && !downOk) return undefined
  return `${upOk ? upV : ''}/${downOk ? downV : ''}`
}

/**
 * 计算网格「下次买入价」与止损价的间距，供提交硬门禁与页内提示共用同一公式（避免两处口径漂移）
 * 下次买入价（未舍入）= 基准价 × (1 − 跌档%/100)，即页面网格交易区展示的「下次买入价」
 * 间距 = |买入价 − 止损价| / 止损价 × 100（绝对距离，买入价在止损价上/下两侧过近都算贴近）
 * 判定一律用未舍入值，避免价格按证券类型精度取整后边界翻转（调用方展示时再自行舍入）
 * @param {object} params
 * @param {number|string} params.base 网格基准价 gridBasePrice
 * @param {number|string} params.down 跌档(%) gridTradingDown
 * @param {number|string} [params.stop] 止损价 stopLossPrice；不传/非正数时间距不计算
 * @param {number} [params.minGapPct=1] 最小间距百分比（相对止损价），间距「小于」该值判定 tooClose（恰好相等不算）
 * @returns {{ nextBuyRaw:number, gapPct:number|null, tooClose:boolean|null }|null}
 *          基准价/跌档缺失（无法计算买入价）返回 null；无止损价时 gapPct/tooClose 为 null（仅展示买入价不比对）
 */
export function calcGridNextBuyGap({ base, down, stop = 0, minGapPct = 1 } = {}) {
  const baseNum = Number(base)
  const downNum = Number(down)
  if (!(baseNum > 0) || !(downNum > 0)) return null
  const nextBuyRaw = baseNum * (1 - downNum / 100)
  const stopNum = Number(stop)
  if (!(stopNum > 0)) {
    return { nextBuyRaw, gapPct: null, tooClose: null }
  }
  const gapPct = Math.abs(nextBuyRaw - stopNum) / stopNum * 100
  return { nextBuyRaw, gapPct, tooClose: gapPct < minGapPct }
}
