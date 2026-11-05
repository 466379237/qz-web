<!--
 * 节点配置抽屉
 * 只按后端 meta 下发的白名单渲染字段：tool 节点只有 tool_key + params，
 * 不接受 URL/method/expression 之类的实现类字段（后端保存时同样会拒绝）
-->
<template>
  <el-drawer
    :model-value="modelValue"
    :title="drawerTitle"
    size="440px"
    destroy-on-close
    @update:model-value="(v: boolean) => $emit('update:modelValue', v)"
  >
    <div v-if="node" class="wf-node-config">
      <el-form label-width="96px" size="small">
        <el-form-item label="节点标识">
          <el-input :model-value="node.id" disabled />
        </el-form-item>
        <el-form-item label="节点名称">
          <el-input v-model="form.nodeName" placeholder="展示用名称" />
        </el-form-item>

        <el-form-item v-if="nodeType === 'tool' || nodeType === 'rule'" :label="nodeType === 'tool' ? 'tool_key' : 'handlerKey'">
          <el-select v-model="form.handlerKey" filterable :placeholder="nodeType === 'tool' ? '选择已登记只读工具' : '选择规则处理器'">
            <el-option
              v-for="option in handlerOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
              :disabled="option.disabled"
            />
          </el-select>
        </el-form-item>

        <el-form-item
          v-for="field in fields"
          :key="field.key"
          :label="field.label"
        >
          <el-input-number
            v-if="field.kind === 'number'"
            v-model="form.config[field.key]"
            :min="field.min"
            :max="field.max"
            :controls="false"
            class="wf-node-config__number"
          />
          <el-select
            v-else-if="field.kind === 'tags'"
            v-model="form.config[field.key]"
            multiple
            filterable
            allow-create
            default-first-option
            :placeholder="field.placeholder"
          />
          <el-input
            v-else-if="field.kind === 'textarea'"
            v-model="form.config[field.key]"
            type="textarea"
            :rows="3"
            :placeholder="field.placeholder"
          />
          <el-input
            v-else-if="field.kind === 'json'"
            v-model="form.jsonText[field.key]"
            type="textarea"
            :rows="5"
            :placeholder="field.placeholder || 'JSON 对象（键值对）'"
          />
          <el-input v-else v-model="form.config[field.key]" :placeholder="field.placeholder" />
        </el-form-item>

        <el-form-item label="超时(ms)">
          <el-input-number v-model="form.timeoutMs" :min="1" :max="600000" :controls="false" class="wf-node-config__number" />
        </el-form-item>
        <el-form-item label="重试次数">
          <el-input-number v-model="form.maxRetry" :min="0" :max="5" :controls="false" class="wf-node-config__number" />
        </el-form-item>
      </el-form>

      <el-alert
        v-if="nodeType === 'tool'"
        type="info"
        :closable="false"
        show-icon
        title="工具节点只允许 tool_key + 参数（params），URL/method 由工具注册表固定，前端不可填"
      />
      <el-alert
        v-if="nodeType === 'start' || nodeType === 'end'"
        type="info"
        :closable="false"
        show-icon
        title="start/end 不接受任何 config 参数"
      />
    </div>

    <template #footer>
      <div class="wf-node-config__footer">
        <el-button size="small" type="danger" text @click="$emit('remove')">删除节点</el-button>
        <div class="wf-node-config__footer-right">
          <el-button size="small" @click="$emit('update:modelValue', false)">取消</el-button>
          <el-button size="small" type="primary" @click="handleSave">应用</el-button>
        </div>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowNodeConfigDrawer' })

import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { Node as FlowNode } from '@vue-flow/core'
import { NODE_TYPE_LABELS } from './graphMapping'
import type { AiWorkflowEditorMeta, AiWorkflowNodeType } from '@/types'

type FieldKind = 'text' | 'number' | 'textarea' | 'json' | 'tags'

interface ConfigField {
  key: string
  label: string
  kind: FieldKind
  placeholder?: string
  min?: number
  max?: number
}

const props = defineProps<{
  modelValue: boolean
  node: FlowNode | null
  meta: AiWorkflowEditorMeta | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'save', payload: {
    nodeName: string
    handlerKey: string | null
    config: Record<string, any> | null
    timeoutMs: number | null
    maxRetry: number | null
  }): void
  (e: 'remove'): void
}>()

const form = reactive({
  nodeName: '',
  handlerKey: '',
  timeoutMs: null as number | null,
  maxRetry: null as number | null,
  config: {} as Record<string, any>,
  jsonText: {} as Record<string, string>,
})

const nodeType = computed(() => (props.node?.data?.nodeType ?? null) as AiWorkflowNodeType | null)
const drawerTitle = computed(() => {
  if (!props.node || !nodeType.value) return '节点配置'
  return `${NODE_TYPE_LABELS[nodeType.value] ?? nodeType.value} · ${props.node.id}`
})

/** tool 只列只读工具（后端 assertToolNodesRegistered 会拒绝非只读） */
const handlerOptions = computed(() => {
  if (nodeType.value === 'tool') {
    return (props.meta?.toolKeys ?? [])
      .filter((tool) => tool.readOnly)
      .map((tool) => ({ value: tool.toolKey, label: `${tool.toolKey} · ${tool.toolName}`, disabled: false }))
  }
  if (nodeType.value === 'rule') {
    return (props.meta?.ruleHandlers ?? []).map((handler) => ({ value: handler.key, label: handler.key, disabled: false }))
  }
  return []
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
    const handler = props.meta?.ruleHandlers.find((h) => h.key === form.handlerKey)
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
  return []
})

function isPlainObject(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** 打开（或切换节点）时把节点数据灌进表单，JSON 字段转文本便于编辑 */
function reset() {
  const node = props.node
  if (!node) return
  form.nodeName = node.data?.nodeName ?? node.id
  form.handlerKey = node.data?.handlerKey ?? ''
  form.timeoutMs = node.data?.timeoutMs ?? null
  form.maxRetry = node.data?.maxRetry ?? null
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

watch(() => props.node, reset, { immediate: true })
watch(() => form.handlerKey, syncJsonText)

/** 应用：json 字段解析失败直接拦下，避免把非法文本存进草稿 */
function handleSave() {
  const config: Record<string, any> = {}
  for (const field of fields.value) {
    if (field.kind === 'json') {
      const text = (form.jsonText[field.key] ?? '').trim()
      if (!text) continue
      try {
        config[field.key] = JSON.parse(text)
      } catch {
        ElMessage.error(`${field.label} 不是合法 JSON`)
        return
      }
    } else {
      const value = form.config[field.key]
      if (value === '' || value === undefined || value === null) continue
      if (Array.isArray(value) && value.length === 0) continue
      config[field.key] = value
    }
  }
  emit('save', {
    nodeName: form.nodeName.trim() || (props.node?.id ?? ''),
    handlerKey: form.handlerKey || null,
    config: Object.keys(config).length ? config : null,
    timeoutMs: form.timeoutMs ?? null,
    maxRetry: form.maxRetry ?? null,
  })
}
</script>

<style scoped>
.wf-node-config {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.wf-node-config__number {
  width: 100%;
}
.wf-node-config__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.wf-node-config__footer-right {
  display: flex;
  gap: 8px;
}
</style>
