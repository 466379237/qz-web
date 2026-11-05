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
        <el-button size="small" @click="$emit('update:modelValue', false)">取消</el-button>
        <el-button size="small" type="primary" @click="handleSave">保存</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowEdgeConfigDialog' })

import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { Edge as FlowEdge, Node as FlowNode } from '@vue-flow/core'
import { BRANCH_CONDITION_OPTIONS } from './graphMapping'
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
}>()

const form = reactive({
  label: '',
  conditionKey: '',
  isDefault: false,
})

const isBranchSource = computed(() => props.sourceNode?.data?.nodeType === 'branch')

/** priority 只读展示：新边还没编号时明确告诉用户保存时会自动生成 */
const priorityText = computed(() => {
  const priority = props.edge?.data?.priority
  if (priority === undefined || priority === null) return '未设置（保存时按分支顺序自动编号）'
  return String(priority)
})

/** 打开或切换到另一条边时，把边上的 v2 字段灌进表单 */
function reset() {
  const edge = props.edge
  if (!edge) return
  form.label = String(edge.data?.label ?? (typeof edge.label === 'string' ? edge.label : '') ?? '')
  form.conditionKey = String(edge.data?.conditionKey ?? '')
  form.isDefault = edge.data?.isDefault === true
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
  emit('save', {
    edgeId: String(edge.id),
    label,
    conditionKey: isBranchSource.value && !form.isDefault ? form.conditionKey : null,
    isDefault: isBranchSource.value ? form.isDefault : false,
  })
  emit('update:modelValue', false)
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
  justify-content: flex-end;
  gap: 8px;
}
</style>
