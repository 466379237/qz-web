import { useRouter } from 'vue-router'

/**
 * 统一跳转股池详情页的组合式函数：点击股票名称默认进入
 * 返回绑定当前路由实例的跳转方法
 * @returns (stockCode: string, securityType?: string) => void
 */
export function useGoStockDetail() {
  const router = useRouter()
  return (stockCode: string, securityType = 'STOCK') => {
    router.push({ name: 'StockPoolDetail', query: { stockCode, securityType } })
  }
}