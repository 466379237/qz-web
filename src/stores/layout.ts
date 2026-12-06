import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { PortfolioRisk } from '@/composables/usePortfolioRisk'

/**
 * 布局全局状态 store
 * 用于支撑顶栏标题的动态覆盖：部分页面（如个人复盘）需要在运行期
 * 根据当前数据（复盘标题、当前股票）实时更新顶栏标题，
 * 而 Vue Router 的 route.meta 为 shallowReactive，运行期修改不会触发依赖更新，
 * 因此统一走 Pinia 实现响应式。
 */
export const useLayoutStore = defineStore('layout', () => {
  /** 顶栏动态标题（非空时优先于路由 meta.title 显示） */
  const pageTitle = ref('')

  /** 全仓风险状态：由个人复盘页按持仓数据算出后写入，顶栏读取展示 */
  const portfolioRisk = ref<PortfolioRisk | null>(null)

  /** 设置顶栏动态标题，传入空字符串时回退到路由 meta.title */
  function setPageTitle(val: string) {
    pageTitle.value = val
  }

  /** 设置全仓风险状态（AppLayout 启动时评估、个人复盘页实时覆盖、退出登录时清空） */
  function setPortfolioRisk(val: PortfolioRisk | null) {
    portfolioRisk.value = val
  }

  return { pageTitle, portfolioRisk, setPageTitle, setPortfolioRisk }
})
