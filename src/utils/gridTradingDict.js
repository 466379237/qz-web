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
