/**
 * 战法管理 Pinia store（维度联动核心）
 * 缓存启用战法清单，供 AI 分析面板（AiStockAssessmentPanel）等消费：
 * 战法管理页每次写操作后调用 invalidate()，下次面板读取自动拉新，
 * 实现「战法管理新增/停用维度 → 投资意向界面战法维度自动同步」
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getStrategies } from '@/api/strategy'
import type { StrategyItem } from '@/types/strategy'

export const useStrategyStore = defineStore('strategy', () => {
  /** 启用战法缓存 */
  const strategiesRef = ref<StrategyItem[]>([])
  /** 是否已加载有效数据（invalidate 后视为未加载） */
  const loadedRef = ref(false)
  const loadingRef = ref(false)

  /** 拉取启用战法（force=true 强制刷新；默认有缓存则跳过） */
  async function fetchEnabled(force = false) {
    if (loadingRef.value) return
    if (!force && loadedRef.value) return
    loadingRef.value = true
    try {
      const res = await getStrategies({ enabled: true })
      strategiesRef.value = res.data || []
      loadedRef.value = true
    } finally {
      loadingRef.value = false
    }
  }

  /** 战法管理增删改启后调用：下次读取自动拉新 */
  function invalidate() {
    loadedRef.value = false
  }

  /** 按 dimension 键匹配战法元数据（label/indicators），未命中返回 undefined */
  function getByKey(strategyKey: string): StrategyItem | undefined {
    return strategiesRef.value.find((s) => s.strategyKey === strategyKey)
  }

  return { strategiesRef, fetchEnabled, invalidate, getByKey }
})
