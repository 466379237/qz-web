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

type FieldKind = 'text' | 'number' | 'textarea' | 'json' | 'tags' | 'select'

/**
 * 选了固定智能体（modeId）后节点不再需要的模型级覆盖键
 * 这些值由 ai_modes 的配置决定，节点侧保留只会造成「字段已隐藏但旧值仍生效」
 */
const STATIC_AGENT_OVERRIDE_KEYS = [
  'modeFromItem', 'modeFromInput',
  'modelId', 'modelFromItem', 'modelFromInput',
  'temperature', 'maxTokens', 'systemPrompt', 'systemPromptFromInput',
] as const

/** 直连模型模式（不经过智能体）：仍需要节点自己的 modelId，不能按「选了智能体」清理 */
function isDirectModel(config: Record<string, any>): boolean {
  return config.directModel === true || String(config.directModel ?? '') === 'true'
}

export interface ConfigField {
  key: string
  label: string
  kind: FieldKind
  placeholder?: string
  min?: number
  max?: number
  /** select 类字段的可选项（智能体/大模型由 meta 下发） */
  options?: Array<{ value: number | string; label: string; disabled?: boolean }>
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

  /**
   * llm 节点是否选了「固定智能体」（modeId）
   *
   * 选了固定智能体时，模型/温度/最大 token/系统提示词都由智能体配置决定，
   * 节点不再暴露这些覆盖项；只有未选时才需要「按批次项/按入参取」与模型级覆盖。
   */
  const llmUsesStaticAgent = computed(() => {
    if (nodeType.value !== 'llm') return false
    const id = Number(form.config.modeId)
    return Number.isFinite(id) && id > 0
  })

  /** 按节点类型给出字段；config 键必须在后端白名单内 */
  const fields = computed<ConfigField[]>(() => {
    const type = nodeType.value
    if (type === 'llm') {
      // 智能体/大模型从 meta 下拉选择，避免手填 id 后「存得进、跑不动」
      const modeOptions = (options.getMeta()?.aiModes ?? []).map((mode) => ({
        value: mode.id,
        label: `${mode.modeName}（#${mode.id} · ${mode.runMode === 'multi_agent' ? '多角色' : '单角色'}${mode.enabled ? '' : ' · 已停用'}）`,
        disabled: !mode.enabled,
      }))
      const modelOptions = (options.getMeta()?.aiModels ?? []).map((model) => ({
        value: model.id,
        label: `${model.modelName}（${model.model}${model.isDefault ? ' · 默认' : ''}${model.enabled ? '' : ' · 已停用'}）`,
        disabled: !model.enabled,
      }))
      const agentFields: ConfigField[] = [
        { key: 'modeId', label: '智能体', kind: 'select', placeholder: '选择要调用的智能体（ai_modes）', options: modeOptions },
      ]
      // 未选固定智能体时，才需要显式声明来源与节点级模型覆盖
      if (!llmUsesStaticAgent.value) {
        agentFields.push(
          { key: 'modeFromItem', label: '按批次项取智能体', kind: 'text', placeholder: '字段名，如 modeId（批量容器内逐项读取）' },
          { key: 'modeFromInput', label: '按入参取智能体', kind: 'text', placeholder: '字段名，如 modeId' },
          { key: 'modelId', label: '大模型', kind: 'select', placeholder: '不选=跟随智能体/全局默认', options: modelOptions },
          { key: 'temperature', label: '温度', kind: 'number', min: 0, max: 2 },
          { key: 'maxTokens', label: '最大 token', kind: 'number', min: 1, max: 20000 },
          { key: 'systemPrompt', label: '系统提示词', kind: 'textarea' },
        )
      }
      agentFields.push({ key: 'input', label: '输入 JSON', kind: 'json', placeholder: '可选，节点级输入覆盖' })
      return agentFields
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
    if (type === 'approval') {
      return [
        { key: 'prompt', label: '确认提示', kind: 'textarea', placeholder: '展示给确认人的提示文案' },
        {
          key: 'allowSelfApprove',
          label: '本人确认',
          kind: 'select',
          options: [
            { label: '否（走审批人范围）', value: '' },
            { label: '是（仅发起人本人可确认）', value: 'true' },
          ],
        },
        { key: 'approverUserIds', label: '审批人 ID（tags）', kind: 'tags', placeholder: '可留空' },
        { key: 'approverRoles', label: '审批角色（tags）', kind: 'tags', placeholder: 'SUPER_ADMIN / ADMIN' },
        { key: 'timeoutSeconds', label: '超时秒数', kind: 'number', min: 1, max: 604800 },
        { key: 'onTimeout', label: '超时策略', kind: 'text', placeholder: 'reject | continue' },
        { key: 'summarySource', label: '摘要来源', kind: 'text', placeholder: 'upstream / would_write / vars.x' },
      ]
    }
    if (type === 'workflow') {
      const workflowOptions = (options.getMeta()?.workflowKeys ?? []).map((item) => ({
        label: `${item.workflowKey} · ${item.workflowName}`,
        value: item.workflowKey,
      }))
      return [
        { key: 'workflowKey', label: '目标工作流', kind: 'select', options: workflowOptions, placeholder: '选择已发布工作流' },
        { key: 'workflowKeyFrom', label: '或从变量取 key', kind: 'text', placeholder: 'vars.route.targetKey / input.targetKey' },
        { key: 'versionId', label: '指定版本 ID', kind: 'number', min: 1 },
        { key: 'input', label: '入参映射 JSON', kind: 'json', placeholder: '{"stockCode":{"path":"input.code"}}' },
        { key: 'passThrough', label: '透传父入参', kind: 'text', placeholder: 'true / false（默认 false）' },
      ]
    }
    return []
  })

  /**
   * LLM 节点当前会调用哪里的智能体：
   * 静态 modeId / 按入参 / 按批次项 / 回退常用设置 / 直连模型，直接在抽屉里说清楚。
   */
  const llmModeSource = computed<{ level: 'success' | 'info' | 'warning' | 'error'; text: string } | null>(() => {
    if (nodeType.value !== 'llm') return null
    const config = form.config ?? {}
    const directModel = config.directModel === true || String(config.directModel ?? '') === 'true'
    if (directModel) {
      return { level: 'warning', text: '直连大模型：不经过智能体（仅定时盯盘等特殊链路使用）' }
    }

    const modeId = Number(config.modeId)
    if (Number.isFinite(modeId) && modeId > 0) {
      const modes = options.getMeta()?.aiModes ?? []
      const mode = modes.find((item) => Number(item.id) === modeId)
      if (!mode) return { level: 'error', text: `智能体 #${modeId} 不存在或已删除` }
      if (!mode.enabled) return { level: 'error', text: `智能体：${mode.modeName}（#${mode.id}）已停用` }
      const runMode = mode.runMode === 'multi_agent' ? '多角色' : '单角色'
      const override = config.modeFromInput || config.modeFromItem
        ? '；静态指定会覆盖按入参/批次项取模式'
        : ''
      return { level: 'success', text: `智能体：${mode.modeName}（#${mode.id} · ${runMode}）${override}` }
    }

    if (config.modeFromItem) {
      return { level: 'info', text: `运行时按批次项字段「${config.modeFromItem}」取智能体（如逐股复盘按证券类型分流）` }
    }
    if (config.modeFromInput) {
      return { level: 'info', text: `运行时按入参字段「${config.modeFromInput}」取智能体` }
    }
    return { level: 'warning', text: '未显式指定：运行时回退常用设置（stock_eval_ai_mode_id → stock_ai_mode_id）' }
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
    // 历史定义里 modeId/modelId 可能是字符串，el-select 只认 number，这里统一归一
    for (const key of ['modeId', 'modelId']) {
      const value = form.config[key]
      if (value == null || value === '') continue
      const num = Number(value)
      if (Number.isFinite(num) && num > 0) form.config[key] = Math.floor(num)
    }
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
    // 以现有 config 为基底，只按 fields 覆盖/删除：未渲染的白名单键
    //（modeFromItem / modelFromItem / skipSnapshotEnrich / skillIds / promptAsset*）
    // 必须原样保留，否则「改一个字段」会静默删掉智能体来源与技能配置
    const config: Record<string, any> = { ...(form.config ?? {}) }
    for (const field of fields.value) {
      if (field.kind === 'json') {
        const text = (form.jsonText[field.key] ?? '').trim()
        if (!text) {
          delete config[field.key]
          continue
        }
        try {
          config[field.key] = JSON.parse(text)
        } catch {
          return { error: `${field.label} 不是合法 JSON` }
        }
        continue
      }
      const value = form.config[field.key]
      if (value === '' || value === undefined || value === null) {
        delete config[field.key]
        continue
      }
      if (Array.isArray(value) && value.length === 0) {
        delete config[field.key]
        continue
      }
      config[field.key] = value
    }

    // 已选固定智能体且非直连：模型/温度/提示词由智能体决定，清掉节点级覆盖，
    // 避免「字段已隐藏但旧值仍在生效」
    if (nodeType.value === 'llm' && llmUsesStaticAgent.value && !isDirectModel(config)) {
      for (const key of STATIC_AGENT_OVERRIDE_KEYS) delete config[key]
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

  return { form, nodeType, drawerTitle, handlerOptions, ruleHandlerDescription, fields, llmUsesStaticAgent, llmModeSource, jsonError, reset }
}
