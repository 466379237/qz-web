/**
 * useDataDict 数据字典 Composable
 * 提供字典选项加载、标签查询等工具方法
 * 内部按 dictKey 做模块级缓存，同一 key 只请求一次
 */
import { ref, computed } from 'vue'
import { getDataDicts } from '@/api/dataDict'
import type { SelectOption } from '@/components/base/types'

/** 模块级缓存：dictKey -> SelectOption[] */
const dictCache = new Map<string, SelectOption[]>()

/** 字典缓存版本号：dictCache 是普通 Map（非响应式），加载完成后自增，驱动依赖它的 computed 重算 */
const dictCacheVersion = ref(0)

/** 正在进行的请求（防重复） */
const pendingRequests = new Map<string, Promise<void>>()

/**
 * 加载指定 dictKey 的字典选项
 * @param dictKey 字典 key
 * @param forceRefresh 是否强制刷新缓存
 */
export async function loadDictOptions(dictKey: string, forceRefresh = false): Promise<void> {
  if (!forceRefresh && dictCache.has(dictKey)) return
  if (pendingRequests.has(dictKey)) return pendingRequests.get(dictKey)

  const promise = (async () => {
    try {
      const res = await getDataDicts(dictKey)
      const items = (res.data || []) as Array<{ dictLabel: string; dictValue: string; description?: string | null }>
      dictCache.set(dictKey, items.map(item => ({
        label: item.dictLabel,
        value: item.dictValue,
        description: item.description || undefined,
      })))
    } catch {
      // 加载失败时保留空数组，避免重复请求
      if (!dictCache.has(dictKey)) {
        dictCache.set(dictKey, [])
      }
    } finally {
      // 无论成功/失败兜底，都通知依赖字典的 computed 重算，避免列表停留在原始值
      dictCacheVersion.value += 1
      pendingRequests.delete(dictKey)
    }
  })()

  pendingRequests.set(dictKey, promise)
  await promise
}

/**
 * 获取缓存的字典选项（同步）
 * @param dictKey 字典 key
 * @returns SelectOption[] 或空数组（未加载时）
 */
export function getCachedDictOptions(dictKey: string): SelectOption[] {
  return dictCache.get(dictKey) || []
}

/**
 * 根据字典值和选项数组获取标签文本
 * @param options 字典选项列表
 * @param value 字典值
 * @returns 对应的标签文本，未找到时返回原始值
 */
export function getDictLabelByValue(options: SelectOption[], value: string): string {
  if (!options || !value) return value ?? '-'
  const found = options.find(opt => opt.value === value)
  return found ? found.label : value
}

/**
 * 按 dictKey 获取字典选项（响应式，异步加载）
 * @param dictKey 字典 key
 * @param forceRefresh 是否强制刷新
 * @returns ref<SelectOption[]>
 */
export function useDictOptions(dictKey: string, forceRefresh = false) {
  const options = ref<SelectOption[]>(dictCache.get(dictKey) || [])
  const loading = ref(!dictCache.has(dictKey))

  // 首次加载
  if (!dictCache.has(dictKey) || forceRefresh) {
    loading.value = true
    loadDictOptions(dictKey, forceRefresh).finally(() => {
      options.value = dictCache.get(dictKey) || []
      loading.value = false
    })
  }

  return { options, loading }
}

/**
 * 批量加载多个字典（供 BaseTable 使用）
 * @param dictKeys 字典 key 数组
 * @returns dataMap: dictKey -> SelectOption[], loading: boolean
 */
export function useDictData(dictKeys: string[]) {
  // 去重
  const uniqueKeys = [...new Set(dictKeys.filter(Boolean))]
  const loading = ref(false)

  const dataMap = computed(() => {
    // 读取版本号建立响应依赖，字典异步加载完成后列表能自动从原始值刷新为中文标签
    void dictCacheVersion.value
    const map = new Map<string, SelectOption[]>()
    uniqueKeys.forEach(key => {
      const opts = dictCache.get(key)
      if (opts) map.set(key, opts)
    })
    return map
  })

  // 检查是否有未加载的 key
  const missingKeys = uniqueKeys.filter(key => !dictCache.has(key))
  if (missingKeys.length > 0) {
    loading.value = true
    Promise.all(missingKeys.map(key => loadDictOptions(key))).finally(() => {
      loading.value = false
    })
  }

  return { dataMap, loading }
}
