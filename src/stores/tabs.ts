import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

/** 已打开的页签项 */
export interface VisitedTab {
  /** 与路由 name / 组件 name 一致 */
  name: string
  path: string
  fullPath: string
  title: string
}

/** 嵌套 Layout 路由名 → 路径前缀（用于判断是否仍需缓存 Layout） */
const LAYOUT_PATH_PREFIX: Record<string, string> = {
  RecordsLayout: '/records',
  InvestmentLayout: '/investment',
  ReviewsLayout: '/reviews',
  SettingsLayout: '/settings',
  AiLayout: '/ai',
  PlansLayout: '/plans',
}


/** 解析叶子路由（matched 中最后一个带 name 的记录） */
function resolveLeaf(route: RouteLocationNormalizedLoaded) {
  const leaf = [...route.matched].reverse().find((r) => r.name)
  return leaf ?? null
}

/**
 * 当前路由应命中的页签名：取 matched 中最后一个具名记录
 * （无名子路由回退到具名父路由），与 addTab 登记页签的口径保持一致，
 * 避免直接用 route.name 在「具名父 + 无名子」路由下拿到 undefined 导致页签判定失效
 */
export function getActiveTabName(route: RouteLocationNormalizedLoaded): string | null {
  const leaf = resolveLeaf(route)
  return leaf?.name ? String(leaf.name) : null
}

/**
 * 多页签 + keep-alive 缓存状态
 * visitedTabs 驱动顶栏页签；cachedNames 供 keep-alive include 使用
 */
export const useTabsStore = defineStore('tabs', () => {
  const visitedTabs = ref<VisitedTab[]>([])
  const cachedNames = ref<string[]>([])

  /** 将 name 加入缓存列表（去重） */
  function ensureCached(name: string) {
    if (!cachedNames.value.includes(name)) {
      cachedNames.value.push(name)
    }
  }

  /** 关闭页签后移除已无子页签的 Layout 缓存 */
  function pruneLayoutCaches() {
    for (const [layoutName, prefix] of Object.entries(LAYOUT_PATH_PREFIX)) {
      const stillNeeded = visitedTabs.value.some(
        (t) => t.path === prefix || t.path.startsWith(`${prefix}/`),
      )
      if (!stillNeeded) {
        cachedNames.value = cachedNames.value.filter((n) => n !== layoutName)
      }
    }
  }

  /**
   * 访问路由时加入页签；同 name 更新 fullPath
   * meta.noCache 的页面进页签但不进 keep-alive
   */
  function addTab(route: RouteLocationNormalizedLoaded) {
    if (route.meta.public) return

    const leaf = resolveLeaf(route)
    if (!leaf?.name) return

    const name = String(leaf.name)
    const title =
      (leaf.meta.title as string | undefined)
      || (route.meta.title as string | undefined)
      || name
    const noCache = !!(leaf.meta.noCache || route.meta.noCache)

    const existing = visitedTabs.value.find((t) => t.name === name)
    if (existing) {
      existing.path = route.path
      existing.fullPath = route.fullPath
      existing.title = title
    } else {
      visitedTabs.value.push({
        name,
        path: route.path,
        fullPath: route.fullPath,
        title,
      })
    }

    if (!noCache) {
      ensureCached(name)
    }

    // 父级 Layout 也需缓存，否则离开模块再回来会丢整棵子树
    for (const record of route.matched) {
      if (!record.name || record.name === leaf.name) continue
      const layoutName = String(record.name)
      if (layoutName in LAYOUT_PATH_PREFIX) {
        ensureCached(layoutName)
      }
    }
  }

  /**
   * 关闭指定页签，并从缓存移除
   * @returns 关闭后应激活的相邻页签；若无剩余则返回 null（由调用方跳转首页）
   */
  function removeTab(name: string): VisitedTab | null {
    const idx = visitedTabs.value.findIndex((t) => t.name === name)
    if (idx === -1) return null

    visitedTabs.value.splice(idx, 1)
    cachedNames.value = cachedNames.value.filter((n) => n !== name)
    pruneLayoutCaches()

    if (visitedTabs.value.length === 0) return null
    return visitedTabs.value[Math.min(idx, visitedTabs.value.length - 1)] ?? null
  }

  /** 关闭除指定 name 外的全部页签 */
  function closeOthers(name: string) {
    const keep = visitedTabs.value.find((t) => t.name === name)
    visitedTabs.value = keep ? [keep] : []
    cachedNames.value = cachedNames.value.filter((n) => {
      if (n === name) return true
      if (n in LAYOUT_PATH_PREFIX && keep) {
        const prefix = LAYOUT_PATH_PREFIX[n]
        return keep.path === prefix || keep.path.startsWith(`${prefix}/`)
      }
      return false
    })
    pruneLayoutCaches()
  }

  /** 关闭全部页签并清空缓存 */
  function closeAll() {
    visitedTabs.value = []
    cachedNames.value = []
  }

  /** 登出等场景清空页签状态 */
  function clearTabs() {
    closeAll()
  }

  return {
    visitedTabs,
    cachedNames,
    addTab,
    removeTab,
    closeOthers,
    closeAll,
    clearTabs,
  }
})
