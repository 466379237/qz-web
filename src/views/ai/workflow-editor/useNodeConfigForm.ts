import { computed, nextTick, reactive, ref, watch } from 'vue'
import type { Node as FlowNode } from '@vue-flow/core'
import { NODE_TYPE_LABELS, NODE_V2_FIELDS, ruleConfigLabel, ruleHandlerLabel } from './graphMapping'
import { useLlmEffectiveConfig } from './useLlmEffectiveConfig'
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

/**
 * llm 节点在前端有专门渲染的键（与后端 NODE_CONFIG_KEYS.llm 一一对应）
 * 用于计算「后端白名单里有、前端没渲染」的兜底字段；固定智能体模式下隐藏的键也算已覆盖，
 * 否则它们会从「高级配置」里重新冒出来，破坏"模型级覆盖由智能体决定"的设计。
 */
const LLM_CONFIG_KEYS = [
  'modeId', 'modelId', 'modeFromInput', 'modelFromInput', 'modeFromItem', 'modelFromItem',
  'directModel', 'systemPromptFromInput', 'temperature', 'maxTokens', 'systemPrompt', 'input',
  'skipSnapshotEnrich', 'skillIds', 'promptAssetKey', 'promptAssetVersionId', 'promptTarget',
] as const

const YES_NO_OPTIONS = [
  { label: '否（默认）', value: '' },
  { label: '是', value: 'true' },
] as const

const PROMPT_TARGET_OPTIONS = [
  { label: 'input（作为用户输入）', value: 'input' },
  { label: 'system_prompt（作为系统提示词）', value: 'system_prompt' },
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
  /** basic=基础区直接展示；advanced=折叠在「高级配置」里，避免把可视区撑爆 */
  group?: 'basic' | 'advanced'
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
  /** 失败回退目标节点 key；null 表示不回退 */
  rewindTo: string | null
  /** 最大回退次数（1~3） */
  maxRewindAttempts: number | null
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
    rewindTo: '',
    maxRewindAttempts: null as number | null,
    config: {} as Record<string, any>,
    jsonText: {} as Record<string, string>,
  })

  const jsonError = ref('')
  const nodeType = computed(() => (options.getNode()?.data?.nodeType ?? null) as AiWorkflowNodeType | null)

  /**
   * 运行时实际生效的智能体解析：字段留空时据回填 modeId，避免下拉框空着却实际在用某个智能体。
   */
  const { resolvedModeId, ensureLoaded } = useLlmEffectiveConfig({
    getConfig: () => (nodeType.value === 'llm' ? form.config : null),
    getMeta: options.getMeta,
  })

  const drawerTitle = computed(() => {
    const node = options.getNode()
    if (!node || !nodeType.value) return '节点配置'
    // 标题用中文节点名：nodeKey 只作为后端标识，不再出现在用户可读标题里
    const typeLabel = NODE_TYPE_LABELS[nodeType.value] ?? nodeType.value
    const nodeName = String(node.data?.nodeName ?? '').trim() || typeLabel
    return `${typeLabel} · ${nodeName}`
  })

  /** tool 只列只读工具（后端 assertToolNodesRegistered 会拒绝非只读） */
  const handlerOptions = computed(() => {
    const meta = options.getMeta()
    if (nodeType.value === 'tool') {
      return (meta?.toolKeys ?? [])
        .filter((tool) => tool.readOnly)
        .map((tool) => ({ value: tool.toolKey, label: tool.toolName || tool.toolKey, disabled: false }))
    }
    if (nodeType.value === 'rule') {
      return (meta?.ruleHandlers ?? []).map((handler) => ({
        value: handler.key,
        label: ruleHandlerLabel(handler.key),
        disabled: false,
      }))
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
  /** 直连大模型（不经过智能体）：与智能体二选一，直连时不能按「已选智能体」隐藏模型字段 */
  const llmDirectModel = computed(() => nodeType.value === 'llm' && isDirectModel(form.config))

  const llmUsesStaticAgent = computed(() => {
    if (nodeType.value !== 'llm' || llmDirectModel.value) return false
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
      const direct = llmDirectModel.value
      const staticAgent = llmUsesStaticAgent.value
      // 调用方式是 LLM 节点最关键的语义：智能体（经 ai_modes）还是纯大模型（直连 ai_models）
      const agentFields: ConfigField[] = [
        {
          key: 'directModel',
          label: '调用方式',
          kind: 'select',
          group: 'basic',
          placeholder: '默认使用智能体',
          options: [
            { label: '智能体（默认，经 ai_modes）', value: '' },
            { label: '纯大模型（直连，不经智能体）', value: 'true' },
          ],
        },
      ]
      // 智能体分支：固定智能体 + 动态来源；直连模式下这些键一律不生效，不展示
      if (!direct) {
        agentFields.push({
          key: 'modeId',
          label: '固定智能体',
          kind: 'select',
          group: 'basic',
          placeholder: '可选：选中后忽略下方来源与常用设置',
          options: modeOptions,
        })
        if (!staticAgent) {
          agentFields.push(
            {
              key: 'modeFromInput',
              label: '智能体来源(入参)',
              kind: 'text',
              group: 'basic',
              placeholder: '入参字段名，如 modeId',
            },
            {
              key: 'modeFromItem',
              label: '智能体来源(批次项)',
              kind: 'text',
              group: 'basic',
              placeholder: '批次项字段名，如 modeId（批量容器内生效）',
            },
          )
        }
      }
      // 模型配置：直连必须显式给模型；智能体模式下仅在未固定智能体时才允许节点级覆盖
      if (direct || !staticAgent) {
        agentFields.push(
          {
            key: 'modelId',
            label: '固定大模型',
            kind: 'select',
            group: 'basic',
            placeholder: direct ? '直连模式必填，或改用下方来源' : '可选：不选则跟随智能体/全局默认',
            options: modelOptions,
          },
          {
            key: 'modelFromInput',
            label: '大模型来源(入参)',
            kind: 'text',
            group: 'basic',
            placeholder: '入参字段名，如 modelId',
          },
          {
            key: 'modelFromItem',
            label: '大模型来源(批次项)',
            kind: 'text',
            group: 'basic',
            placeholder: '批次项字段名，如 modelId（批量容器内生效）',
          },
          {
            key: 'temperature',
            label: '温度',
            kind: 'number',
            group: 'basic',
            min: 0,
            max: 2,
          },
          {
            key: 'maxTokens',
            label: '最大 token',
            kind: 'number',
            group: 'basic',
            min: 1,
            max: 20000,
          },
          {
            key: 'systemPrompt',
            label: '系统提示词',
            kind: 'textarea',
            group: 'basic',
          },
          {
            key: 'systemPromptFromInput',
            label: '系统提示词取入参',
            kind: 'text',
            group: 'basic',
            placeholder: '字段名，如 systemPrompt',
          },
        )
      }
      // 提示词资产与输入覆盖在两种模式下都成立，单独放基础区
      agentFields.push(
        {
          key: 'input',
          label: '输入 JSON',
          kind: 'json',
          group: 'basic',
          placeholder: '可选，节点级输入覆盖',
        },
        {
          key: 'promptAssetKey',
          label: '提示词资产',
          kind: 'text',
          group: 'advanced',
          placeholder: 'prompt asset key（可选）',
        },
        {
          key: 'promptAssetVersionId',
          label: '资产版本 ID',
          kind: 'number',
          group: 'advanced',
          min: 1,
        },
        {
          key: 'promptTarget',
          label: '注入位置',
          kind: 'select',
          group: 'advanced',
          placeholder: '默认 input',
          options: [...PROMPT_TARGET_OPTIONS],
        },
        {
          key: 'skipSnapshotEnrich',
          label: '跳过快照富化',
          kind: 'select',
          group: 'advanced',
          options: [...YES_NO_OPTIONS],
        },
      )
      // 技能由智能体决定：固定智能体或直连时都不再展示
      if (!direct && !staticAgent) {
        agentFields.push({
          key: 'skillIds',
          label: '技能 ID',
          kind: 'tags',
          group: 'advanced',
          placeholder: '输入技能 id 后回车，可留空',
        })
      }
      return agentFields
    }
    if (type === 'tool') {
      return [{ key: 'params', label: '参数', kind: 'json', placeholder: '{"stockCode":"600519"}' }]
    }
    if (type === 'rule') {
      const handler = options.getMeta()?.ruleHandlers.find((item) => item.key === form.handlerKey)
      return (handler?.configKeys ?? []).map((key) => ({
        key,
        label: ruleConfigLabel(key),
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
   * 后端白名单里有、前端没手工渲染的键（rule 除外：它的白名单来自所选 handler，已全量渲染）。
   * 兜底用途：后端以后新增白名单键时，抽屉不会「静默看不见」。
   */
  const extraFields = computed<ConfigField[]>(() => {
    const type = nodeType.value
    if (!type || type === 'rule') return []
    const allowed = options.getMeta()?.configKeys?.[type] ?? []
    const covered = new Set<string>(type === 'llm' ? LLM_CONFIG_KEYS : fields.value.map((field) => field.key))
    return allowed
      .filter((key) => !covered.has(key))
      .map((key) => {
        const value = form.config[key]
        const kind: FieldKind = isPlainObject(value) || Array.isArray(value)
          ? 'json'
          : typeof value === 'number' ? 'number' : 'text'
        return { key, label: key, kind, group: 'advanced' as const }
      })
  })

  /** 基础区字段（未标 group 的老字段一律按基础区展示） */
  const basicFields = computed(() => fields.value.filter((field) => field.group !== 'advanced'))
  /** 高级区字段：前端已适配的高级键 + 后端白名单兜底键 */
  const advancedFields = computed(() => [
    ...fields.value.filter((field) => field.group === 'advanced'),
    ...extraFields.value,
  ])

  /** 表单实际渲染的全部字段：JSON 文本同步与载荷组装都按这份清单走 */
  const allFields = computed(() => [...fields.value, ...extraFields.value])

  /** 无字段时的说明：避免抽屉里只剩「节点名称」一片空白 */
  const noConfigTip = computed(() => {
    const type = nodeType.value
    if (!type) return ''
    if (type === 'start' || type === 'end') return '开始/结束节点没有可配置项'
    // branch 已有专门的说明 alert，不再重复提示
    if (type === 'branch') return ''
    if (type === 'rule') {
      if (!form.handlerKey) return '请先选择规则处理器'
      return fields.value.length ? '' : '该规则处理器不接受配置参数（处理逻辑固定在代码里）'
    }
    return fields.value.length ? '' : '该节点类型没有可配置字段'
  })

  /** 节点原始数据（只读 JSON）：把后端实际存储的内容完整摊开，含 v2 透传字段 */
  const rawNodeText = computed(() => {
    const node = options.getNode()
    if (!node) return ''
    const data = (node.data ?? {}) as Record<string, any>
    const payload: Record<string, any> = {
      nodeKey: node.id,
      nodeType: data.nodeType ?? null,
      nodeName: data.nodeName ?? node.id,
      handlerKey: data.handlerKey || null,
      timeoutMs: data.timeoutMs ?? null,
      maxRetry: data.maxRetry ?? null,
      parentBatchKey: data.parentBatchKey ?? null,
      config: data.config ?? {},
    }
    for (const key of NODE_V2_FIELDS) {
      if (data[key] !== undefined && payload[key] === undefined) payload[key] = data[key]
    }
    return JSON.stringify(payload, null, 2)
  })

  function isPlainObject(value: unknown): boolean {
    return !!value && typeof value === 'object' && !Array.isArray(value)
  }

  /**
   * 未显式指定智能体时，把运行时实际生效的智能体固化进 modeId。
   *
   * 为什么回填：只读解析已经算出「实际使用 #2」，字段再留空只会让人误以为没配置。
   * 回填后 llmUsesStaticAgent 成立，大模型/温度等模型级覆盖按「智能体 vs 纯大模型二选一」自动收起。
   * 直连大模型模式不使用智能体，跳过。返回是否真的写入（决定要不要写回画布）。
   */
  function fillEffectiveModeId(): boolean {
    if (nodeType.value !== 'llm') return false
    if (isDirectModel(form.config)) return false
    // 动态来源（按批次项/按入参取）不能被静态 modeId 覆盖：后端静态值优先，回填会改变运行语义
    if (form.config.modeFromItem || form.config.modeFromInput) return false
    const current = Number(form.config.modeId)
    if (Number.isFinite(current) && current > 0) return false
    const resolved = resolvedModeId.value
    if (!resolved) return false
    form.config.modeId = resolved
    return true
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
    form.rewindTo = String(node.data?.rewindTo ?? '')
    form.maxRewindAttempts = node.data?.maxRewindAttempts ?? null
    form.config = { ...(node.data?.config ?? {}) }
    // 历史定义里 modeId/modelId 可能是字符串，el-select 只认 number，这里统一归一
    for (const key of ['modeId', 'modelId']) {
      const value = form.config[key]
      if (value == null || value === '') continue
      const num = Number(value)
      if (Number.isFinite(num) && num > 0) form.config[key] = Math.floor(num)
    }
    // 历史定义里布尔开关可能是 true，el-select 的选项值是 'true'，不归一就选不中（会显示裸值 true）
    for (const key of ['directModel', 'skipSnapshotEnrich', 'allowSelfApprove'] as const) {
      if (typeof form.config[key] === 'boolean') form.config[key] = form.config[key] ? 'true' : ''
    }
    syncJsonText()
  }

  /** JSON 字段与 tags 字段的默认值：对象转格式化文本，缺失数组补 [] */
  function syncJsonText() {
    const next: Record<string, string> = {}
    for (const field of allFields.value) {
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
    // 以现有 config 为基底，只按渲染字段覆盖/删除：未渲染的白名单键必须原样保留，
    // 否则「改一个字段」会静默删掉智能体来源与技能配置
    const config: Record<string, any> = { ...(form.config ?? {}) }
    for (const field of allFields.value) {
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

    // 已选固定智能体（llmUsesStaticAgent 已排除直连）：模型/温度/提示词由智能体决定，清掉节点级覆盖，
    // 避免「字段已隐藏但旧值仍在生效」
    if (nodeType.value === 'llm' && llmUsesStaticAgent.value) {
      for (const key of STATIC_AGENT_OVERRIDE_KEYS) delete config[key]
    }

    // 字段被隐藏后不再进上面的循环（如选定智能体后的 skillIds），残留的空数组在这里兜底清掉
    for (const key of Object.keys(config)) {
      if (Array.isArray(config[key]) && config[key].length === 0) delete config[key]
    }

    const rewindTo = String(form.rewindTo ?? '').trim() || null
    return {
      payload: {
        nodeName: form.nodeName.trim() || node.id,
        handlerKey: form.handlerKey || null,
        config: Object.keys(config).length ? config : null,
        timeoutMs: form.timeoutMs ?? null,
        maxRetry: form.maxRetry ?? null,
        // el-select 清空时模型值是 undefined，直接 trim 会抛错并让整次写回静默失败
        parentBatchKey: String(form.parentBatchKey ?? '').trim() || null,
        rewindTo,
        // 没有回退目标时次数没有意义，统一清空，避免后端报「配置了次数但没有目标」
        maxRewindAttempts: rewindTo ? form.maxRewindAttempts ?? 1 : null,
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
      rewindTo: current.rewindTo ?? null,
      maxRewindAttempts: current.maxRewindAttempts ?? null,
    })
  }

  let timer: ReturnType<typeof setTimeout> | null = null
  let suppress = false
  /** 自己写回画布后返回的节点 id：这类节点替换不应重新灌表单 */
  let selfAppliedNodeId: string | null = null

  function flush() {
    const node = options.getNode()
    if (!node) return
    const { payload, error } = buildPayload(node)
    jsonError.value = error ?? ''
    if (!payload || error) return
    if (sameAsNode(payload, node)) return
    selfAppliedNodeId = node.id
    options.apply(payload)
  }

  function schedule() {
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, 250)
  }

  watch(() => options.getNode(), (node) => {
    // 自己写回引起的节点对象替换：表单已是最新值，重新灌入只会打断正在输入的内容
    if (node && node.id === selfAppliedNodeId) {
      selfAppliedNodeId = null
      return
    }
    selfAppliedNodeId = null
    suppress = true
    reset()
    // reset 期间处于 suppress（避免「打开即脏」），回填要等解除抑制后再写回画布
    nextTick(() => {
      suppress = false
      if (fillEffectiveModeId()) flush()
    })
  }, { immediate: true })

  // 常用设置是异步加载的：首次解析出生效智能体后再补一次回填
  watch(resolvedModeId, () => {
    if (!options.getNode()) return
    if (fillEffectiveModeId()) flush()
  })

  watch(form, () => {
    if (suppress) return
    schedule()
  }, { deep: true })

  // 切换 handler 时字段集合会变，需要重新同步 JSON 文本
  watch(() => form.handlerKey, () => syncJsonText())

  return {
    form,
    nodeType,
    drawerTitle,
    handlerOptions,
    ruleHandlerDescription,
    fields,
    basicFields,
    advancedFields,
    noConfigTip,
    rawNodeText,
    /** 加载常用设置（sys-configs），供生效智能体解析使用 */
    ensureLoaded,
    jsonError,
    reset,
  }
}
