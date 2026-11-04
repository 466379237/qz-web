import { ref } from 'vue'
import type { DoTEntry } from '@/types/doT'

/**
 * 做T 列表「按股票聚合」的展开状态管理
 *
 * 为什么抽出来：展开/收起、翻页后保持、展开全部都要和表格树形行配合，
 * 放页面里会把 index.vue 撑过 300 行；这里只负责 key 与 localStorage，不碰渲染。
 */

const STORAGE_KEY = 'doT-entry-expanded-groups'

/** 父行 key 用股票代码（同股聚合后唯一）；子行/监听行用类型 + 主键，避免与父行冲突 */
export function doTEntryRowKey(row: DoTEntry): string {
  if (row.isGroup) return `g:${row.stockCode}`
  if (row.entryType === 'RECORD') return `r:${row.id}`
  return `w:${row.id}`
}

function loadExpandedKeys(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

export function useDoTEntryGrouping() {
  const expandedKeysRef = ref<string[]>(loadExpandedKeys())

  function persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(expandedKeysRef.value))
    } catch {
      // 隐私模式/配额满时静默降级：不影响表格功能
    }
  }

  /**
   * 表格 expand-change：可展开行第二参数是 boolean；
   * 树形行（children）第二参数是「当前仍展开的行数组」，不能用 length > 0 判断当前行，
   * 否则收起某一行时只要还有其他行展开就会把它重新记为展开。
   */
  function handleExpandChange(row: DoTEntry, expanded: boolean | unknown[]): void {
    const key = doTEntryRowKey(row)
    const isExpanded = Array.isArray(expanded)
      ? expanded.some((item) => (typeof item === 'string' ? item : doTEntryRowKey(item as DoTEntry)) === key)
      : Boolean(expanded)
    const next = new Set(expandedKeysRef.value)
    if (isExpanded) next.add(key)
    else next.delete(key)
    expandedKeysRef.value = [...next]
    persist()
  }

  /** 是否可展开全部：当前页存在多笔父行 */
  function canExpandAll(rows: DoTEntry[]): boolean {
    return rows.some((row) => row.isGroup)
  }

  function expandAll(rows: DoTEntry[]): void {
    expandedKeysRef.value = rows.filter((row) => row.isGroup).map(doTEntryRowKey)
    persist()
  }

  function collapseAll(): void {
    expandedKeysRef.value = []
    persist()
  }

  return {
    expandedKeysRef,
    handleExpandChange,
    canExpandAll,
    expandAll,
    collapseAll,
  }
}
