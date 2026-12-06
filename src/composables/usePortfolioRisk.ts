/**
 * 全仓风险状态聚合
 *
 * 口径完全复用后端 evaluateStockStatus / dangerLevel 的判定（人工评估 > 回撤 > 亏损率），
 * 这里只做「多只持仓取最严重的一只」+ 生成人话原因，不新增任何风险规则。
 * 数据源：当前复盘的 holdings（含 pnlRatio）+ stockPoolDataMap（含 dangerLevel / 回撤线等衍生指标）。
 */
import { computed, type Ref } from 'vue'
import type { HoldingItem } from '@/types'

export type RiskLevel = 'danger' | 'warning' | 'safe' | null

export interface PortfolioRiskItem {
  code: string
  name: string
  reason: string
}

export interface PortfolioRisk {
  level: RiskLevel
  /** 顶栏展示文案：警戒 / 注意 / 正常 / 待评估 */
  label: string
  /** 触发原因（每条一只股票） */
  items: PortfolioRiskItem[]
  /** 是否已完成评估（有持仓数据才算） */
  evaluated: boolean
}

/** 单只股票的风险原因，与 useReviewRisk.dangerReasonText 保持一致 */
export function riskReason(holding: any, pool: any): string {
  const drawdown = Number(pool?.currentDrawdown) || 0
  const pnlRatio = Number(holding?.pnlRatio) || 0
  const warningLine = Number(pool?.warningLine) || 0
  const withdrawalLine = Number(pool?.withdrawalLine) || 0

  // 1. 盈利回撤（highestProfit > 0 时 currentDrawdown 为正）
  if (drawdown > 0 && withdrawalLine > 0) {
    if (drawdown >= withdrawalLine) return `盈利回撤 ${drawdown.toFixed(2)}%，超过撤离线 ${withdrawalLine}%`
    if (warningLine > 0 && drawdown >= warningLine) return `盈利回撤 ${drawdown.toFixed(2)}%，超过警戒线 ${warningLine}%`
  }
  // 2. 亏损率
  if (pnlRatio < 0) {
    if (pnlRatio <= -10) return `亏损 ${Math.abs(pnlRatio).toFixed(2)}%，达到撤离标准`
    if (pnlRatio <= -5) return `亏损 ${Math.abs(pnlRatio).toFixed(2)}%，达到紧急标准`
  }
  // 3. 兜底：用系统给的股票状态
  return pool?.stockStatus ? `状态评估为「${pool.stockStatus}」` : '触发风险状态，详见持仓信息'
}

/** 待评估：无持仓数据或风险字段缺失时的统一口径 */
function unevaluated(): PortfolioRisk {
  return { level: null, label: '待评估', items: [], evaluated: false }
}

/**
 * 把「持仓 + 对应风险指标」聚合为一个整体风险状态
 * 聚合规则唯一入口：usePortfolioRisk（复盘页股池口径）与
 * buildPortfolioRiskFromHoldings（全局持仓接口口径）都走这里。
 */
function aggregateRisk(entries: Array<{ holding: any; pool: any }>): PortfolioRisk {
  const dangerItems: PortfolioRiskItem[] = []
  const warningItems: PortfolioRiskItem[] = []
  let hasAnyRiskField = false

  for (const { holding, pool } of entries) {
    const code = String(holding?.stockCode || '')
    if (!code) continue
    const level = pool?.dangerLevel
    if (level) hasAnyRiskField = true
    if (level !== 'danger' && level !== 'warning') continue

    const item: PortfolioRiskItem = {
      code,
      name: String(holding?.stockName || code),
      reason: riskReason(holding, pool),
    }
    if (level === 'danger') dangerItems.push(item)
    else warningItems.push(item)
  }

  // 风险字段还没加载完：宁可显示「待评估」，不要误报正常
  if (!hasAnyRiskField) return unevaluated()

  const level: RiskLevel = dangerItems.length ? 'danger' : warningItems.length ? 'warning' : 'safe'
  return {
    level,
    label: level === 'danger' ? '警戒' : level === 'warning' ? '注意' : '正常',
    items: [...dangerItems, ...warningItems],
    evaluated: true,
  }
}

/**
 * 把一批持仓聚合为一个整体风险状态
 * @param holdings 当前复盘持仓列表
 * @param stockPoolDataMap 以股票代码为 key 的股池衍生指标
 */
export function usePortfolioRisk(
  holdings: Ref<any[]>,
  stockPoolDataMap: Ref<Record<string, any>>,
) {
  return computed<PortfolioRisk>(() => {
    const list = Array.isArray(holdings.value) ? holdings.value : []
    if (!list.length) return unevaluated()

    return aggregateRisk(
      list.map((h: any) => ({
        holding: h,
        pool: stockPoolDataMap.value?.[String(h?.stockCode || '')],
      })),
    )
  })
}

/**
 * 用 GET /holdings 返回的持仓直接评估全仓风险
 * 该接口已带 dangerLevel / 回撤线等字段，供非复盘页进入系统时全局评估使用。
 */
export function buildPortfolioRiskFromHoldings(list: HoldingItem[]): PortfolioRisk {
  if (!Array.isArray(list) || !list.length) return unevaluated()

  return aggregateRisk(
    list.map((h) => ({
      holding: h,
      pool: {
        dangerLevel: h.dangerLevel,
        currentDrawdown: h.currentDrawdown,
        warningLine: h.warningLine,
        withdrawalLine: h.withdrawalLine,
        // 持仓接口用 holdingStatus 表示持股状态，riskReason 兜底文案读 stockStatus
        stockStatus: h.holdingStatus,
      },
    })),
  )
}
