import { computed, ref, type ComputedRef } from 'vue'
import { getSysConfigs } from '@/api/sysConfig'
import type { AiWorkflowEditorMeta } from '@/types'

/**
 * LLM 节点「运行时到底用哪个智能体」的只读解析。
 *
 * 用途：抽屉打开时据此把「字段留空但实际在用」的智能体 id 回填到下拉框。
 *
 * 取值顺序与后端严格一致（llm.handler.ts:172-183 / stockEval.provider.ts:215-255）：
 *   modeId → modeFromItem → modeFromInput → stock_ai_mode_id → stock_eval_ai_mode_id → 名称匹配
 *
 * 只读：不往节点 config 写任何回退值，避免改变已发布定义。
 */

interface SysConfigRow {
  configKey: string
  configValue: string
  enabled: boolean
  deletedAt: string | null
}

const MODE_CONFIG_KEYS = ['stock_ai_mode_id', 'stock_eval_ai_mode_id'] as const
/** 后端按名称兜底的两个模式名（与 stockEval.provider.ts 的常量一致） */
const MODE_NAME_FALLBACKS = ['股票AI测评（多角色）', '股票测评查询'] as const

/** 模块级缓存：整个会话只请求一次 sys-configs，失败后不再重试 */
const sysConfigRows = ref<SysConfigRow[]>([])
let loadPromise: Promise<void> | null = null
let loadFailed = false

function ensureSysConfigs(): Promise<void> {
  if (loadFailed || sysConfigRows.value.length) return Promise.resolve()
  if (!loadPromise) {
    loadPromise = getSysConfigs()
      .then((res) => {
        const rows = Array.isArray(res?.data) ? res.data : []
        sysConfigRows.value = rows as SysConfigRow[]
      })
      .catch(() => {
        loadFailed = true
      })
      .finally(() => {
        loadPromise = null
      })
  }
  return loadPromise
}

/** 读取常用设置里的配置值（停用/软删/空值一律视为未配置） */
function readSysConfigValue(key: string): string {
  const row = sysConfigRows.value.find((item) => item.configKey === key)
  if (!row || row.enabled === false || row.deletedAt) return ''
  return String(row.configValue ?? '').trim()
}

function toPositiveId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const id = Number(value)
  return Number.isFinite(id) && id > 0 ? Math.floor(id) : null
}

interface Resolved {
  id: number | null
  /** 取值来源，用于在文案里说明「为什么是这个」 */
  source: string
}

function resolveModeId(
  config: Record<string, any>,
  meta: AiWorkflowEditorMeta | null,
): Resolved {
  const staticId = toPositiveId(config.modeId)
  if (staticId) return { id: staticId, source: '节点配置 modeId' }

  // 动态来源：运行时才知道具体 id，这里只说明来源，同时给出兜底值
  const dynamicField = config.modeFromItem
    ? `批次项字段「${config.modeFromItem}」`
    : config.modeFromInput ? `入参字段「${config.modeFromInput}」` : ''
  if (dynamicField) {
    const fallback = resolveModeFallback(meta)
    return {
      id: fallback.id,
      source: fallback.id
        ? `运行时按${dynamicField}取；未命中回退 ${fallback.source}`
        : `运行时按${dynamicField}取`,
    }
  }
  return resolveModeFallback(meta)
}

function resolveModeFallback(meta: AiWorkflowEditorMeta | null): Resolved {
  for (const key of MODE_CONFIG_KEYS) {
    const id = toPositiveId(readSysConfigValue(key))
    if (id) return { id, source: `常用设置 ${key}` }
  }
  // config 未加载（或接口失败）时不做名称匹配，避免给出错误结论
  if (!sysConfigRows.value.length) return { id: null, source: '未指定（常用设置读取失败时可手动选择智能体）' }
  const modes = meta?.aiModes ?? []
  for (const name of MODE_NAME_FALLBACKS) {
    const mode = modes.find((item) => item.modeName === name)
    if (mode) return { id: mode.id, source: `名称匹配「${name}」` }
  }
  return { id: null, source: '未配置（运行时将报错：未配置股票智能体）' }
}

export function useLlmEffectiveConfig(options: {
  getConfig: () => Record<string, any> | null
  getMeta: () => AiWorkflowEditorMeta | null
}): {
  /** 解析出的生效智能体 id：抽屉据此把「留空但实际在用」的智能体回填到下拉框 */
  resolvedModeId: ComputedRef<number | null>
  ensureLoaded: () => void
} {
  const ensureLoaded = () => {
    void ensureSysConfigs()
  }

  /** 直连大模型模式不使用智能体，解析结果保持为空 */
  const resolvedMode = computed<Resolved | null>(() => {
    const config = options.getConfig()
    if (!config) return null
    const directModel = config.directModel === true || String(config.directModel ?? '') === 'true'
    if (directModel) return null
    return resolveModeId(config, options.getMeta())
  })

  const resolvedModeId = computed(() => resolvedMode.value?.id ?? null)

  return { resolvedModeId, ensureLoaded }
}
