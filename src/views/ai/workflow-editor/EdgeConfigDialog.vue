<!--
 * 连线配置弹窗（C-B：branch 出边条件编辑）
 * - 只允许从后端登记的条件 handler 白名单里选，杜绝「手填自由字符串 → 存得进跑不动」
 * - 默认边不参与条件求值：打开「默认边」时自动置空 conditionKey，同源互斥由上层写回时保证
 * - 非 branch 出边仍走顺序执行语义，条件/默认边一律禁用，避免写入无意义的 v2 字段
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="连线配置"
    width="480px"
    destroy-on-close
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <div v-if="edge" class="wf-edge-config">
      <el-form label-width="92px" size="small">
        <el-form-item label="连接">
          <span class="wf-edge-config__readonly">{{ edge.source }} → {{ edge.target }}</span>
        </el-form-item>
        <el-form-item label="priority">
          <span class="wf-edge-config__readonly">{{ priorityText }}</span>
        </el-form-item>
        <el-form-item label="分支文案">
          <el-input
            v-model="form.label"
            :placeholder="form.isDefault ? '默认边，可选' : '必填，例如「有候选股」'"
            maxlength="40"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="边条件">
          <el-select
            v-model="form.conditionKey"
            :disabled="!isBranchSource || form.isDefault"
            placeholder="选择边条件 handler"
            class="wf-edge-config__select"
          >
            <el-option
              v-for="option in BRANCH_CONDITION_OPTIONS"
              :key="option.value"
              :label="`${option.label}（${option.value}）`"
              :value="option.value"
              :title="option.hint"
            />
          </el-select>
        </el-form-item>
        <!-- C-B1：变量型条件只开放 source/value/values 三个白名单参数，不接受表达式 -->
        <el-form-item v-if="argMode !== 'none'" label="变量路径">
          <el-input v-model="form.source" placeholder="vars.xxx / input.xxx / item.qty（字段级路径）" />
        </el-form-item>
        <el-form-item v-if="argMode === 'sourceValue'" label="比较值">
          <el-input v-model="form.value" placeholder="1 / true / &quot;abc&quot;（按字面量解析）" />
        </el-form-item>
        <el-form-item v-if="argMode === 'sourceValues'" label="白名单值">
          <el-input v-model="form.values" placeholder="英文逗号分隔，如 1,2,3 或 a,b,c" />
        </el-form-item>
        <el-form-item v-if="conditionHint" label="条件说明">
          <span class="wf-edge-config__readonly">{{ conditionHint }}</span>
        </el-form-item>
        <el-form-item label="默认边">
          <el-switch v-model="form.isDefault" :disabled="!isBranchSource" />
          <span class="wf-edge-config__hint">条件全部不命中时走这条</span>
        </el-form-item>
      </el-form>

      <el-alert
        v-if="!isBranchSource"
        type="info"
        :closable="false"
        show-icon
        title="只有 branch 节点的出边支持条件与默认边；其他节点按顺序执行"
      />
      <el-alert
        v-else
        type="info"
        :closable="false"
        show-icon
        title="branch 出边按 priority 升序求值，第一条命中即短路；默认边不参与求值"
      />
    </div>

    <template #footer>
      <div class="wf-edge-config__footer">
        <el-button size="small" type="danger" text @click="handleDelete">删除连线</el-button>
        <div class="wf-edge-config__actions">
          <el-button size="small" @click="$emit('update:modelValue', false)">取消</el-button>
          <el-button size="small" type="primary" @click="handleSave">保存</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowEdgeConfigDialog' })

import { computed, reactive, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import {
  BRANCH_CONDITION_ARG_MODES,
  BRANCH_CONDITION_OPTIONS,
  type BranchConditionArgMode,
} from './graphMapping'
import type { EdgeConfigPayload } from './useWorkflowGraphActions'

const props = defineProps<{
  modelValue: boolean
  edge: FlowEdge | null
  /** 边的起点节点：判断是否 branch（只有 branch 出边才允许条件/默认边） */
  sourceNode: FlowNode | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'save', payload: EdgeConfigPayload): void
  /** 删除这条连线（改链路时先拆旧边，非 branch 节点只能单出边） */
  (e: 'delete'): void
}>()

const form = reactive({
  label: '',
  conditionKey: '',
  isDefault: false,
  source: '',
  value: '',
  values: '',
})

const isBranchSource = computed(() => props.sourceNode?.data?.nodeType === 'branch')

/** 当前条件的参数形态（none 时不展示参数输入，避免给输出类条件写脏字段） */
const argMode = computed<BranchConditionArgMode>(() => {
  const key = String(form.conditionKey ?? '')
  return BRANCH_CONDITION_ARG_MODES[key] ?? 'none'
})
const conditionHint = computed(() => {
  const key = String(form.conditionKey ?? '')
  return BRANCH_CONDITION_OPTIONS.find((option) => option.value === key)?.hint ?? ''
})

/** 值 → 输入框文本（对象/数组用 JSON 展示，便于编辑） */
function literalToText(value: any): string {
  if (value === undefined) return ''
  if (value === null) return 'null'
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return ''
    }
  }
  return String(value)
}

/**
 * 输入框文本 → 字面量
 * 数字/布尔/null/JSON 按字面量解析，其余按普通字符串，避免把 "1" 与 1 混为一谈
 */
function parseLiteral(raw: string): any {
  const text = raw.trim()
  if (!text) return ''
  if (text === 'true') return true
  if (text === 'false') return false
  if (text === 'null') return null
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text)
  if ((text.startsWith('"') && text.endsWith('"')) || text.startsWith('[') || text.startsWith('{')) {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return text
}

/** priority 只读展示：新边还没编号时明确告诉用户保存时会自动生成 */
const priorityText = computed(() => {
  const priority = props.edge?.data?.priority
  if (priority === undefined || priority === null) return '未设置（保存时按分支顺序自动编号）'
  return String(priority)
})

/** 打开或切换到另一条边时，把边上的 v2 字段灌进表单（label 只取 data.label，画布派生文案不回填） */
function reset() {
  const edge = props.edge
  if (!edge) return
  form.label = String(edge.data?.label ?? '')
  form.conditionKey = String(edge.data?.conditionKey ?? '')
  form.isDefault = edge.data?.isDefault === true
  const args = edge.data?.conditionArgs ?? {}
  form.source = String(args.source ?? '')
  form.value = literalToText(args.value)
  form.values = Array.isArray(args.values) ? args.values.map(literalToText).join(', ') : ''
}

watch(
  () => [props.modelValue, props.edge?.id] as const,
  () => {
    if (props.modelValue) reset()
  },
  { immediate: true },
)

// 默认边不参与条件求值：一旦打开默认边，清掉 conditionKey（后端同样拒绝默认边带条件）
watch(() => form.isDefault, (value) => {
  if (value) form.conditionKey = ''
})

/** 按条件形态收集 conditionArgs（source/value/values 走白名单，不合格直接拦在保存前） */
function buildConditionArgs(): Record<string, any> | null | undefined {
  if (!isBranchSource.value || form.isDefault || argMode.value === 'none') return null
  const source = form.source.trim()
  if (!source) {
    ElMessage.warning('该条件必须填写变量/入参路径 source（如 vars.xxx / input.xxx）')
    return undefined
  }
  const args: Record<string, any> = { source }
  if (argMode.value === 'sourceValue') {
    const rawValue = form.value.trim()
    if (!rawValue) {
      ElMessage.warning('该条件必须填写比较值 value')
      return undefined
    }
    const parsed = parseLiteral(rawValue)
    if ((form.conditionKey === 'var.gte' || form.conditionKey === 'var.lte') && !Number.isFinite(Number(parsed))) {
      ElMessage.warning('gte/lte 的比较值 value 必须是数值')
      return undefined
    }
    args.value = parsed
  }
  if (argMode.value === 'sourceValues') {
    const items = form.values
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map(parseLiteral)
    if (!items.length) {
      ElMessage.warning('该条件必须填写白名单 values（英文逗号分隔）')
      return undefined
    }
    args.values = items
  }
  return args
}

function handleSave() {
  const edge = props.edge
  if (!edge) return
  const label = form.label.trim()
  if (isBranchSource.value && !form.isDefault) {
    if (!form.conditionKey) {
      ElMessage.warning('非默认边必须选择边条件 handler')
      return
    }
    if (!label) {
      ElMessage.warning('非默认边必须填写分支文案（trace 与画布靠它定位分支）')
      return
    }
  }
  const conditionArgs = buildConditionArgs()
  if (conditionArgs === undefined) return
  emit('save', {
    edgeId: String(edge.id),
    label,
    conditionKey: isBranchSource.value && !form.isDefault ? form.conditionKey : null,
    conditionArgs: isBranchSource.value && !form.isDefault ? conditionArgs : null,
    isDefault: isBranchSource.value ? form.isDefault : false,
  })
  emit('update:modelValue', false)
}

/** 删除连线：二次确认，避免误点后整条链路断开 */
async function handleDelete() {
  const edge = props.edge
  if (!edge) return
  try {
    await ElMessageBox.confirm(
      `确认删除连线 ${edge.source} → ${edge.target}？删除后需要重新连线才能连通。`,
      '删除连线',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  emit('delete')
}
</script>

<style scoped>
.wf-edge-config {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.wf-edge-config__readonly {
  font-family: monospace;
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-edge-config__select {
  width: 100%;
}
.wf-edge-config__hint {
  margin-left: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-edge-config__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.wf-edge-config__actions {
  display: flex;
  gap: 8px;
}
</style>
