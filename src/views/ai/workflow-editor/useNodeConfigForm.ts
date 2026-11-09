import { computed, nextTick, reactive, ref, watch } from 'vue'
import type { Node as FlowNode } from '@vue-flow/core'
import { NODE_TYPE_LABELS } from './graphMapping'
import type { AiWorkflowEditorMeta, AiWorkflowNodeType } from '@/types'

/**
 * 节点配置表单（配置即时写回）
 *
 * 和旧「抽屉里点应用」相比，这里每次变更（防抖 250ms）就回写到本地节点，
 * 少一步操作；落库仍由「保存草稿」按钮走原草稿接口，不会动线上版本。
 * JSON 字段解析失败时不写回，避免把非法文本塞进图里。
 */

type FieldKind = 'text' | 'number' | 'textarea' | 'json' | 'tags'

export interface ConfigField {
  key: string
  label: string
  kind: FieldKind
  placeholder?: string
  min?: number
  max?: number
}

export interface NodeConfigPayload {
  nodeName: string
  handlerKey: string | null
  config: Record<string, any> | null
  timeoutMs: number | null
  maxRetry: number | null
  /** C-C1：归属的批量容器 nodeKey（成员节点才有值，容器自身为 null） */
  parentBatchKey: string | null
}

export function useNodeConfigForm(options: {
  getNode: () => FlowNode | null
  getMeta: () => AiWorkflowEditorMeta | null
  apply: (payload: NodeConfigPayload) => void
}) {
  const form = reactive({
    nodeName: '',
    handlerKey: '',
    timeoutMs: null as number | null,
    maxRetry: null as number | null,
    parentBatchKey: '',
    config: {} as Record<string, any>,
    jsonText: {} as Record<string, string>,
  })

  const jsonError = ref('')
  const nodeType = computed(() => (options.getNode()?.data?.nodeType ?? null) as AiWorkflowNodeType | null)
  const drawerTitle = computed(() => {
    const node = options.getNode()
    if (!node || !nodeType.value) return '节点配置'
    return `${NODE_TYPE_LABELS[nodeType.value] ?? nodeType.value} · ${node.id}`
  })

  /** tool 只列只读工具（后端 assertToolNodesRegistered 会拒绝非只读） */
  const handlerOptions = computed(() => {
    const meta = options.getMeta()
    if (nodeType.value === 'tool') {
      return (meta?.toolKeys ?? [])
        .filter((tool) => tool.readOnly)
        .map((tool) => ({ value: tool.toolKey, label: `${tool.toolKey} · ${tool.toolName}`, disabled: false }))
    }
    if (nodeType.value === 'rule') {
      return (meta?.ruleHandlers ?? []).map((handler) => ({ value: handler.key, label: handler.key, disabled: false }))
    }
    return []
  })

  /** 规则节点当前所选 handler 的官方说明（无 handler 或后端未下发时为空串，抽屉只读展示） */
  const ruleHandlerDescription = computed(() => {
    if (nodeType.value !== 'rule' || !form.handlerKey) return ''
    return options.getMeta()?.ruleHandlers.find((handler) => handler.key === form.handlerKey)?.description ?? ''
  })

  /** 按节点类型给出字段；config 键必须在后端白名单内 */
  const fields = computed<ConfigField[]>(() => {
    const type = nodeType.value
    if (type === 'llm') {
      return [
        { key: 'modeId', label: 'AI 模式 ID', kind: 'text', placeholder: 'ai_modes.id' },
        { key: 'modelId', label: '模型 ID', kind: 'text', placeholder: '可选，覆盖模式默认模型' },
        { key: 'temperature', label: '温度', kind: 'number', min: 0, max: 2 },
        { key: 'maxTokens', label: '最大 token', kind: 'number', min: 1, max: 20000 },
        { key: 'systemPrompt', label: '系统提示词', kind: 'textarea' },
        { key: 'input', label: '输入 JSON', kind: 'json', placeholder: '可选，节点级输入覆盖' },
      ]
    }
    if (type === 'tool') {
      return [{ key: 'params', label: '参数 params', kind: 'json', placeholder: '{"stockCode":"600519"}' }]
    }
    if (type === 'rule') {
      const handler = options.getMeta()?.ruleHandlers.find((item) => item.key === form.handlerKey)
      return (handler?.configKeys ?? []).map((key) => ({
        key,
        label: key,
        kind: isPlainObject(form.config[key]) ? 'json' : 'text',
      }))
    }
    if (type === 'validate') {
      return [
        { key: 'requiredKeys', label: '必填字段', kind: 'tags' },
        { key: 'enums', label: '枚举 JSON', kind: 'json', placeholder: '{"field": ["A","B"]}' },
        { key: 'expectArrayKey', label: '数组字段', kind: 'text' },
      ]
    }
    // C-C1 批量容器：config 键与后端 BATCH_NODE_CONFIG_KEYS 一一对应
    if (type === 'batch') {
      return [
        { key: 'sourceVar', label: '数据源变量', kind: 'text', placeholder: 'vars.stocks 或 input.stocks（必须是数组）' },
        { key: 'itemVar', label: '迭代变量名', kind: 'text', placeholder: '默认 item' },
        { key: 'concurrency', label: '并发上限', kind: 'number', min: 1, max: 64 },
        { key: 'onItemError', label: '单项失败策略', kind: 'text', placeholder: 'fail | skip | continue | fallback（默认 continue）' },
        { key: 'aggregate', label: '聚合 JSON', kind: 'json', placeholder: '{"type":"array"} / {"type":"mergeByKey","key":"code"} / {"type":"summaryVar","var":"summary"}' },
        { key: 'maxItems', label: '最大项数', kind: 'number', min: 1, max: 10000 },
      ]
    }
    return []
  })

  function isPlainObject(value: unknown): boolean {
    return !!value && typeof value === 'object' && !Array.isArray(value)
  }

  /** 打开（或切换节点）时把节点数据灌进表单，JSON 字段转文本便于编辑 */
  function reset() {
    const node = options.getNode()
    if (!node) return
    form.nodeName = node.data?.nodeName ?? node.id
    form.handlerKey = node.data?.handlerKey ?? ''
    form.timeoutMs = node.data?.timeoutMs ?? null
    form.maxRetry = node.data?.maxRetry ?? null
    form.parentBatchKey = String(node.data?.parentBatchKey ?? '')
    form.config = { ...(node.data?.config ?? {}) }
    syncJsonText()
  }

  /** JSON 字段与 tags 字段的默认值：对象转格式化文本，缺失数组补 [] */
  function syncJsonText() {
    const next: Record<string, string> = {}
    for (const field of fields.value) {
      if (field.kind === 'json') {
        const value = form.config[field.key]
        next[field.key] = value == null ? '' : JSON.stringify(value, null, 2)
      }
      if (field.kind === 'tags' && !Array.isArray(form.config[field.key])) {
        form.config[field.key] = []
      }
    }
    form.jsonText = next
  }

  /** 组装载荷；JSON 解析失败返回 error（调用方不写回） */
  function buildPayload(node: FlowNode): { payload?: NodeConfigPayload; error?: string } {
    const config: Record<string, any> = {}
    for (const field of fields.value) {
      if (field.kind === 'json') {
        const text = (form.jsonText[field.key] ?? '').trim()
        if (!text) continue
        try {
          config[field.key] = JSON.parse(text)
        } catch {
          return { error: `${field.label} 不是合法 JSON` }
        }
      } else {
        const value = form.config[field.key]
        if (value === '' || value === undefined || value === null) continue
        if (Array.isArray(value) && value.length === 0) continue
        config[field.key] = value
      }
    }
    return {
      payload: {
        nodeName: form.nodeName.trim() || node.id,
        handlerKey: form.handlerKey || null,
        config: Object.keys(config).length ? config : null,
        timeoutMs: form.timeoutMs ?? null,
        maxRetry: form.maxRetry ?? null,
        // el-select 清空时模型值是 undefined，直接 trim 会抛错并让整次写回静默失败
        parentBatchKey: String(form.parentBatchKey ?? '').trim() || null,
      },
    }
  }

  /** 键序无关的序列化：避免 config 键顺序不同导致「回填」被误判成改动 */
  function stableStringify(value: any): string {
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
    if (value && typeof value === 'object') {
      return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
    }
    return JSON.stringify(value)
  }

  /** 当前载荷与节点现有数据是否一致（打开抽屉时避免把「回填」当成「改动」） */
  function sameAsNode(payload: NodeConfigPayload, node: FlowNode): boolean {
    const current = node.data ?? {}
    return stableStringify(payload) === stableStringify({
      nodeName: current.nodeName ?? node.id,
      handlerKey: current.handlerKey || null,
      config: Object.keys(current.config ?? {}).length ? current.config : null,
      timeoutMs: current.timeoutMs ?? null,
      maxRetry: current.maxRetry ?? null,
      parentBatchKey: current.parentBatchKey ?? null,
    })
  }

  let timer: ReturnType<typeof setTimeout> | null = null
  let suppress = false

  function flush() {
    const node = options.getNode()
    if (!node) return
    const { payload, error } = buildPayload(node)
    jsonError.value = error ?? ''
    if (!payload || error) return
    if (sameAsNode(payload, node)) return
    options.apply(payload)
  }

  function schedule() {
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, 250)
  }

  watch(() => options.getNode(), () => {
    suppress = true
    reset()
    nextTick(() => { suppress = false })
  }, { immediate: true })

  watch(form, () => {
    if (suppress) return
    schedule()
  }, { deep: true })

  // 切换 handler 时字段集合会变，需要重新同步 JSON 文本
  watch(() => form.handlerKey, () => syncJsonText())

  return { form, nodeType, drawerTitle, handlerOptions, ruleHandlerDescription, fields, jsonError, reset }
}
