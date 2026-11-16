<!--
 * 节点配置抽屉（配置即时写回）
 * - 只按后端 meta 下发的白名单渲染字段：tool 节点只有 tool_key + params，
 *   不接受 URL/method/expression 之类的实现类字段（后端保存时同样会拒绝）
 * - 改动即回写到画布节点（防抖 250ms），不再需要「点应用」；落库仍走「保存草稿」
 * - 分区：基础配置 / 高级配置（默认折叠，避免撑爆可视区）/ 通用 / 原始配置（只读）
-->
<template>
  <!-- 非模态：配置时画布仍可点击/拖动，否则遮罩会吃掉画布上的所有拖拽操作 -->
  <el-drawer
    :model-value="modelValue"
    size="560px"
    :modal="false"
    :lock-scroll="false"
    modal-class="wf-drawer-float"
    destroy-on-close
    @update:model-value="(v: boolean) => $emit('update:modelValue', v)"
  >
    <template #header="{ titleId, titleClass }">
      <div class="wf-node-config__head">
        <div class="wf-node-config__head-main">
          <span :id="titleId" :class="titleClass" class="wf-node-config__title">{{ drawerTitle }}</span>
          <el-tag v-if="nodeType" size="small" effect="plain">{{ typeLabel }}</el-tag>
        </div>
      </div>
    </template>

    <div v-if="node" class="wf-node-config">
      <el-alert
        v-if="nodeType === 'tool'"
        type="info"
        :closable="false"
        show-icon
        title="工具节点只允许选择工具标识与参数；请求地址与请求方式由工具注册表固定，前端不可填"
      />
      <el-alert
        v-if="nodeType === 'branch'"
        type="info"
        :closable="false"
        show-icon
        title="分支节点没有规则处理器，配置只允许为空对象；请在画布上点击出边配置条件与默认边"
      />
      <el-alert
        v-if="nodeType === 'batch'"
        type="info"
        :closable="false"
        show-icon
        title="批量容器：出边只指向子图唯一入口；子图内 branch 不得出容器；成员节点请在「所属容器」选择本容器"
      />

      <el-form label-width="104px" size="small" class="wf-node-config__form">
        <div class="wf-node-config__group">基础配置</div>
        <el-form-item label="节点名称">
          <el-input v-model="form.nodeName" placeholder="展示用名称" />
        </el-form-item>
        <el-form-item v-if="nodeType === 'tool' || nodeType === 'rule'" :label="nodeType === 'tool' ? '工具标识' : '规则处理器'">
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
        <NodeConfigFieldItem
          v-for="field in basicFields"
          :key="field.key"
          :field="field"
          :form="form"
          @change="handleFieldChange"
        />

        <el-collapse v-if="advancedFields.length" class="wf-node-config__collapse">
          <el-collapse-item :title="`高级配置（可选，${advancedFields.length} 项）`" name="advanced">
            <NodeConfigFieldItem
              v-for="field in advancedFields"
              :key="field.key"
              :field="field"
              :form="form"
              @change="handleFieldChange"
            />
          </el-collapse-item>
        </el-collapse>

        <div class="wf-node-config__group">通用</div>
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

        <!-- 失败回退：契约校验等可回退错误触发，回到指定上游节点重跑（引擎运行时行为，不新增图边） -->
        <template v-if="showRewind">
          <div class="wf-node-config__group">失败处理</div>
          <el-form-item label="失败回退到">
            <el-select
              v-model="form.rewindTo"
              clearable
              filterable
              placeholder="不回退（保持现有失败行为）"
              class="wf-node-config__select"
            >
              <el-option
                v-for="option in rewindOptions"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="最大回退次数">
            <el-input-number
              v-model="form.maxRewindAttempts"
              :min="1"
              :max="3"
              :controls="false"
              :disabled="!form.rewindTo"
              class="wf-node-config__number"
            />
          </el-form-item>
          <div class="wf-node-config__tip">
            仅输出契约校验等可回退错误会触发；回退会重新调用 LLM，并计入节点步数、调用次数与成本上限。
          </div>
        </template>

        <!-- 规则说明：后端下发的 handler 官方说明，只读展示（不进 payload、不写回 config） -->
        <el-form-item v-if="nodeType === 'rule'" label="规则说明">
          <el-input
            :model-value="ruleHandlerDescription"
            type="textarea"
            :rows="2"
            readonly
            :placeholder="form.handlerKey ? '该规则处理器暂无说明' : '请先选择规则处理器'"
          />
        </el-form-item>
      </el-form>

      <!-- 没有任何可配置字段时给出人话，避免抽屉里只剩「节点名称」一片空白 -->
      <el-alert v-if="noConfigTip" type="info" :closable="false" :title="noConfigTip" />
      <el-alert v-if="jsonError" type="error" :closable="false" :title="`${jsonError}（该项未写入画布）`" />

      <!-- 只读：把后端实际存储的节点数据完整摊开（含前端没有编辑 UI 的 v2 字段） -->
      <el-collapse v-model="rawOpen" class="wf-node-config__collapse">
        <el-collapse-item title="原始配置（后端实际存储，只读）" name="raw">
          <pre class="wf-node-config__raw">{{ rawNodeText }}</pre>
          <el-button size="small" text type="primary" @click="handleCopyRaw">复制 JSON</el-button>
        </el-collapse-item>
      </el-collapse>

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

import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { Node as FlowNode } from '@vue-flow/core'
import NodeConfigFieldItem from './NodeConfigFieldItem.vue'
import { NODE_TYPE_LABELS } from './graphMapping'
import { useNodeConfigForm, type NodeConfigPayload } from './useNodeConfigForm'
import type { AiWorkflowEditorMeta } from '@/types'

const props = defineProps<{
  modelValue: boolean
  node: FlowNode | null
  meta: AiWorkflowEditorMeta | null
  /** 可选的批量容器（进入/退出容器靠这里切换，画布框随归属实时重算） */
  batchOptions: Array<{ value: string; label: string }>
  /** 失败回退可选的上游节点（下拉只列上游，避免配置出「向前回退」） */
  rewindOptions: Array<{ value: string; label: string }>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'apply', payload: NodeConfigPayload): void
  (e: 'remove'): void
  /** U2：对当前节点做隔离单测（面板在本层之外弹出） */
  (e: 'test'): void
}>()

const apply = (payload: NodeConfigPayload) => emit('apply', payload)

const {
  form,
  nodeType,
  drawerTitle,
  handlerOptions,
  ruleHandlerDescription,
  basicFields,
  advancedFields,
  noConfigTip,
  rawNodeText,
  ensureLoaded,
  jsonError,
} = useNodeConfigForm({
  getNode: () => props.node,
  getMeta: () => props.meta,
  apply,
})

const typeLabel = computed(() => (nodeType.value ? NODE_TYPE_LABELS[nodeType.value] ?? nodeType.value : ''))
/** 失败回退只对有执行语义的节点开放；start/end/batch/approval/workflow 不显示 */
const showRewind = computed(() => ['llm', 'rule', 'tool', 'validate'].includes(String(nodeType.value ?? '')))

// 选回退目标时给默认次数；清空目标时一并清空次数，避免保存出「有次数没目标」的非法配置
watch(() => form.rewindTo, (value) => {
  if (value) {
    if (!form.maxRewindAttempts) form.maxRewindAttempts = 1
  } else {
    form.maxRewindAttempts = null
  }
})

// 只对 LLM 节点加载常用设置（一次会话只请求一次 sys-configs）
watch(
  () => [props.node?.id, nodeType.value],
  () => {
    if (nodeType.value === 'llm') ensureLoaded()
  },
  { immediate: true },
)

const rawOpen = ref<string[]>([])

/** 字段变更统一回到这里写回表单，JSON 字段写 jsonText（解析失败不落画布） */
function handleFieldChange(payload: { key: string; value: any; json?: boolean }) {
  if (payload.json) {
    form.jsonText[payload.key] = payload.value
    return
  }
  form.config[payload.key] = payload.value
}

async function handleCopyRaw() {
  try {
    await navigator.clipboard.writeText(rawNodeText.value)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选中文本复制')
  }
}
</script>

<style scoped>
.wf-node-config {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.wf-node-config__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  /* 给右上角的关闭按钮留位，避免生效摘要被 X 压住 */
  padding-right: 24px;
}
.wf-node-config__head-main {
  display: flex;
  align-items: center;
  gap: 8px;
}
.wf-node-config__title {
  font-size: 16px;
  line-height: 24px;
  color: var(--text-primary);
}
.wf-node-config__form {
  display: flex;
  flex-direction: column;
}
.wf-node-config__group {
  margin: 4px 0 6px;
  padding-bottom: 4px;
  border-bottom: 1px dashed var(--border);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}
.wf-node-config__collapse {
  border-top: none;
  border-bottom: none;
}
.wf-node-config__raw {
  max-height: 320px;
  margin: 0 0 8px;
  padding: 8px;
  overflow: auto;
  border-radius: 4px;
  background: var(--bg-base, #f5f7fa);
  font-family: monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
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
/* Element Plus 默认给头部留 32px 下边距，在小窗口里很浪费：这里收紧到 8px */
.wf-drawer-float .el-drawer__header {
  margin-bottom: 8px;
}
/* 字段比可视区高是常态：显性滚动条提示「下面还有内容」，避免误判为内容缺失 */
.wf-drawer-float .el-drawer__body {
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}
.wf-drawer-float .el-drawer__body::-webkit-scrollbar {
  width: 8px;
}
.wf-drawer-float .el-drawer__body::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 4px;
}
.wf-drawer-float .el-drawer__body::-webkit-scrollbar-track {
  background: transparent;
}
</style>
