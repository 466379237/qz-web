<!--
 * 节点配置抽屉（配置即时写回）
 * - 只按后端 meta 下发的白名单渲染字段：tool 节点只有 tool_key + params，
 *   不接受 URL/method/expression 之类的实现类字段（后端保存时同样会拒绝）
 * - 改动即回写到画布节点（防抖 250ms），不再需要「点应用」；落库仍走「保存草稿」
-->
<template>
  <!-- 非模态：配置时画布仍可点击/拖动，否则遮罩会吃掉画布上的所有拖拽操作 -->
  <el-drawer
    :model-value="modelValue"
    :title="drawerTitle"
    size="440px"
    :modal="false"
    :lock-scroll="false"
    modal-class="wf-drawer-float"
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
          <el-select
            v-else-if="field.kind === 'select'"
            v-model="form.config[field.key]"
            filterable
            clearable
            :placeholder="field.placeholder"
          >
            <el-option
              v-for="option in field.options ?? []"
              :key="option.value"
              :label="option.label"
              :value="option.value"
              :disabled="option.disabled"
            />
          </el-select>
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

        <el-form-item
          v-if="nodeType !== 'batch' && nodeType !== 'start' && nodeType !== 'end'"
          label="所属容器"
        >
          <el-select
            v-model="form.parentBatchKey"
            clearable
            filterable
            placeholder="不属于任何批量容器"
            class="wf-node-config__select"
          >
            <el-option
              v-for="option in batchOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="超时(ms)">
          <el-input-number v-model="form.timeoutMs" :min="1" :max="600000" :controls="false" class="wf-node-config__number" />
        </el-form-item>
        <el-form-item label="重试次数">
          <el-input-number v-model="form.maxRetry" :min="0" :max="5" :controls="false" class="wf-node-config__number" />
        </el-form-item>

        <!-- 规则说明：后端下发的 handler 官方说明，只读展示（不进 payload、不写回 config） -->
        <el-form-item v-if="nodeType === 'rule'" label="规则说明">
          <el-input
            :model-value="ruleHandlerDescription"
            type="textarea"
            :rows="2"
            readonly
            :placeholder="form.handlerKey ? '该 handler 暂无说明' : '请先选择 handlerKey'"
          />
        </el-form-item>
      </el-form>

      <el-alert v-if="jsonError" type="error" :closable="false" :title="`${jsonError}（该项未写入画布）`" />
      <!-- 选了固定智能体：模型/温度/提示词都由智能体配置决定，节点侧不再重复配置 -->
      <el-alert
        v-if="nodeType === 'llm' && llmUsesStaticAgent"
        type="info"
        :closable="false"
        show-icon
        title="已选智能体：大模型 / 温度 / 最大 token / 系统提示词由智能体配置决定，节点不再单独覆盖"
      />
      <!-- LLM 节点：说明当前会调用哪个智能体（静态/入参/批次项/回退/直连） -->
      <el-alert
        v-if="llmModeSource"
        :type="llmModeSource.level"
        :closable="false"
        show-icon
        :title="llmModeSource.text"
      />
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
      <el-alert
        v-if="nodeType === 'branch'"
        type="info"
        :closable="false"
        show-icon
        title="分支节点无 handlerKey、config 只允许空对象；请在画布上点击出边配置条件与默认边"
      />
      <el-alert
        v-if="nodeType === 'batch'"
        type="info"
        :closable="false"
        show-icon
        title="批量容器：出边只指向子图唯一入口；子图内 branch 不得出容器；成员节点请在「所属容器」选择本容器"
      />
      <div class="wf-node-config__tip">改动即时生效到画布；点「保存草稿」才会落库，线上版本不受影响</div>
    </div>

    <template #footer>
      <div class="wf-node-config__footer">
        <el-button size="small" type="danger" text @click="$emit('remove')">删除节点</el-button>
        <el-button size="small" type="primary" plain @click="$emit('test')">单测此节点</el-button>
        <el-button size="small" @click="$emit('update:modelValue', false)">关闭</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowNodeConfigDrawer' })

import type { Node as FlowNode } from '@vue-flow/core'
import { useNodeConfigForm, type NodeConfigPayload } from './useNodeConfigForm'
import type { AiWorkflowEditorMeta } from '@/types'

const props = defineProps<{
  modelValue: boolean
  node: FlowNode | null
  meta: AiWorkflowEditorMeta | null
  /** 可选的批量容器（进入/退出容器靠这里切换，画布框随归属实时重算） */
  batchOptions: Array<{ value: string; label: string }>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'apply', payload: NodeConfigPayload): void
  (e: 'remove'): void
  /** U2：对当前节点做隔离单测（面板在本层之外弹出） */
  (e: 'test'): void
}>()

const apply = (payload: NodeConfigPayload) => emit('apply', payload)

const { form, nodeType, drawerTitle, handlerOptions, ruleHandlerDescription, fields, llmUsesStaticAgent, llmModeSource, jsonError } = useNodeConfigForm({
  getNode: () => props.node,
  getMeta: () => props.meta,
  apply,
})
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
.wf-node-config__select {
  width: 100%;
}
.wf-node-config__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.wf-node-config__tip {
  font-size: 12px;
  color: var(--text-secondary);
}
</style>

<!-- 非模态抽屉的容器仍铺满全屏（Element Plus 用固定定位的透明层承载抽屉），
     必须整层放行鼠标事件，只让抽屉本体接收，否则画布上的点击/拖拽全被吃掉 -->
<style>
.wf-drawer-float {
  pointer-events: none;
}
.wf-drawer-float .el-drawer {
  pointer-events: auto;
}
</style>
