/**
 * 网格条件单纯计算工具
 *
 * 为什么单独抽出：表单档位预览与订单摘要都要算网格触发价，
 * 若各写一份公式，很容易与后端 trainingEngine.runGrid 产生口径漂移。
 * 计算口径（与后端一致）：
 * 1. 按价格差：line = anchor + n × step，n>0 上方卖出、n<0 下方买入
 * 2. 按百分比 / 按日涨跌幅：上方 anchor×(1+p%)^n，下方 anchor×(1−p%)^|n|
 * 3. 触发价不超出价格区间，越界侧视为休眠
 */
import { getSecurityType } from '@/utils/securityType'
import type { TrainingGridParams, TrainingGridStepType } from '@/types'

/** 价格小数位：股票 2 位，ETF/可转债 3 位（与后端 priceDigitsOf 一致） */
export function priceDigitsOf(code: string): number {
  return getSecurityType(code) === 'STOCK' ? 2 : 3
}

/** 最小网格密度：股票 0.01 元，ETF/可转债 0.001 元 */
export function minGridStep(code: string): number {
  return 1 / 10 ** priceDigitsOf(code)
}

/** 按证券价格位数取整（对应后端 roundPriceByType 的 toFixed 口径） */
export function roundByDigits(value: number, digits: number): number {
  return Number(value.toFixed(digits))
}

/** 相对锚点的第 n 格价格（n>0 上方卖出，n<0 下方买入） */
export function gridLineAt(
  anchor: number,
  stepType: TrainingGridStepType,
  stepValue: number,
  n: number,
  digits: number,
): number {
  return gridLineAtSide(anchor, stepType, stepValue, stepValue, n, digits)
}

/** 买卖分离步长版本：n>0 用每涨步长，n<0 用每跌步长 */
export function gridLineAtSide(
  anchor: number,
  stepType: TrainingGridStepType,
  riseStepValue: number,
  fallStepValue: number,
  n: number,
  digits: number,
): number {
  const step = n >= 0 ? riseStepValue : fallStepValue
  const raw = stepType === 'price'
    ? anchor + n * step
    : n >= 0
      ? anchor * (1 + step / 100) ** n
      : anchor * (1 - step / 100) ** -n
  return roundByDigits(raw, digits)
}

export interface GridLevels {
  /** 下方买入档位：离基准价由近到远（价格由高到低） */
  buyLevels: number[]
  /** 上方卖出档位：离基准价由近到远（价格由低到高） */
  sellLevels: number[]
  nextBuy: number
  nextSell: number
  /** 下一买价低于下边界：只允许卖出 */
  buyAsleep: boolean
  /** 下一卖价高于上边界：只允许买入 */
  sellAsleep: boolean
}

/** 生成价格区间内的买入/卖出档位，并给出下一买/下一卖与休眠判断 */
export function buildGridLevels(
  params: Pick<TrainingGridParams, 'stepType' | 'stepValue' | 'lower' | 'upper'> & {
    riseStepValue?: number
    fallStepValue?: number
  },
  anchor: number,
  digits: number,
  maxLevels = 12,
): GridLevels {
  const { stepType, lower, upper } = params
  const riseStepValue = Number(params.riseStepValue ?? params.stepValue) || 0
  const fallStepValue = Number(params.fallStepValue ?? params.stepValue) || 0
  const buyLevels: number[] = []
  const sellLevels: number[] = []

  for (let n = 1; n <= maxLevels; n += 1) {
    const line = gridLineAtSide(anchor, stepType, riseStepValue, fallStepValue, -n, digits)
    if (line < lower - 1e-9) break
    buyLevels.push(line)
  }
  for (let n = 1; n <= maxLevels; n += 1) {
    const line = gridLineAtSide(anchor, stepType, riseStepValue, fallStepValue, n, digits)
    if (line > upper + 1e-9) break
    sellLevels.push(line)
  }

  const nextBuy = gridLineAtSide(anchor, stepType, riseStepValue, fallStepValue, -1, digits)
  const nextSell = gridLineAtSide(anchor, stepType, riseStepValue, fallStepValue, 1, digits)
  return {
    buyLevels,
    sellLevels,
    nextBuy,
    nextSell,
    buyAsleep: nextBuy < lower - 1e-9,
    sellAsleep: nextSell > upper + 1e-9,
  }
}
