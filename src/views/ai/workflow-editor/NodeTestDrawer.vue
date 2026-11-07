<!--
  节点单测（U2）

  对画布上选中的单个节点做隔离测试：
  - validate_only：llm 节点会被跳过（llmSkipped=true，metrics 全 0），用于验证配置/入参形状
  - live：真实调用模型（必须二次确认），工具节点会真实执行只读工具
  后端不建 run/step，写节点强制 propose，不会写正式业务数据。
-->
<template>
  <el-drawer
    :model-value="modelValue"
    :title="`节点单测 · ${nodeLabel}`"
    size="720px"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-alert type="info" :closable="false" show-icon class="node-test__tip">
      <template #title>单测不建运行记录，写节点只产 propose（不写正式数据）</template>
      <div class="node-test__tip-text">
        「只校验」不调用模型；「真实调用」会调用模型并产生成本。审批类节点不支持单独运行。
      </div>
    </el-alert>

    <el-form label-width="76px" label-position="left" class="node-test__form">
      <el-form-item label="模式">
        <el-radio-group v-model="mode">
          <el-radio-button value="validate_only">只校验（不调模型）</el-radio-button>
          <el-radio-button value="live">真实调用</el-radio-button>
        </el-radio-group>
        <div class="node-test__hint">
          <template v-if="mode === 'validate_only'">校验节点配置与入参；LLM 节点会标记为「已跳过（未调用模型）」。</template>
          <template v-else>会真实调用模型并产生成本，点击「运行」后需再确认一次。</template>
        </div>
      </el-form-item>

      <el-collapse class="node-test__collapse">
        <el-collapse-item title="输入与变量（JSON，可选）" name="payload">
          <div class="node-test__field">
            <div class="node-test__field-label">input（上游输入）</div>
            <el-input v-model="inputText" type="textarea" :rows="4" placeholder="{}" spellcheck="false" />
          </div>
          <div class="node-test__field">
            <div class="node-test__field-label">vars（流程变量）</div>
            <el-input v-model="varsText" type="textarea" :rows="3" placeholder="{}" spellcheck="false" />
          </div>
        </el-collapse-item>
      </el-collapse>

      <el-form-item>
        <el-button
          :type="mode === 'live' ? 'warning' : 'primary'"
          :loading="running"
          :disabled="!definitionNode"
          @click="handleRun"
        >
          {{ mode === 'live' ? '真实调用并运行' : '运行（只校验）' }}
        </el-button>
        <span v-if="!definitionNode" class="node-test__hint">请先在画布上选中一个节点</span>
      </el-form-item>
    </el-form>

    <el-alert v-if="errorText" type="error" :closable="false" show-icon :title="errorText" class="node-test__error" />

    <template v-if="result">
      <div class="node-test__result-head">
        <el-tag size="small" :type="result.valid ? 'success' : 'danger'">
          {{ result.valid ? '执行成功' : '执行失败' }}
        </el-tag>
        <el-tag size="small" type="info">{{ result.mode === 'live' ? '真实调用' : '只校验' }}</el-tag>
        <!-- 关键：跳过模型不能显示成空值 -->
        <el-tag v-if="result.llmSkipped" size="small" type="warning">已跳过（未调用模型）</el-tag>
        <el-tag v-else-if="!result.executed" size="small" type="warning">未执行</el-tag>
        <el-tag v-else size="small" type="success">已执行</el-tag>
        <span class="node-test__muted">耗时 {{ formatDuration(result.durationMs) }}</span>
      </div>

      <el-descriptions :column="4" border size="small" class="node-test__desc">
        <el-descriptions-item label="LLM 调用">{{ result.metrics.llmCalls }}</el-descriptions-item>
        <el-descriptions-item label="工具调用">{{ result.metrics.toolCalls }}</el-descriptions-item>
        <el-descriptions-item label="Token（入/出）">
          {{ result.metrics.promptTokens }} / {{ result.metrics.completionTokens }}
        </el-descriptions-item>
        <el-descriptions-item label="成本">{{ result.metrics.costYuan }} 元</el-descriptions-item>
      </el-descriptions>

      <div v-if="result.errors.length" class="node-test__section">
        <div class="node-test__subtitle">错误</div>
        <ul class="node-test__list">
          <li v-for="(error, index) in result.errors" :key="index">
            <el-tag size="small" type="danger" effect="plain">{{ error.errorCode }}</el-tag>
            {{ formatDiagnosticsError(error) }}
          </li>
        </ul>
      </div>

      <div v-if="result.warnings.length" class="node-test__section">
        <div class="node-test__subtitle">提示</div>
        <ul class="node-test__list">
          <li v-for="(item, index) in result.warnings" :key="index">{{ item }}</li>
        </ul>
      </div>

      <div class="node-test__io">
        <div class="node-test__io-col">
          <div class="node-test__subtitle">解析后的输入</div>
          <pre class="node-test__pre">{{ pretty(result.resolvedInputs) }}</pre>
        </div>
        <div class="node-test__io-col">
          <div class="node-test__subtitle">节点输出</div>
          <pre class="node-test__pre">{{ pretty(result.output) }}</pre>
        </div>
      </div>
    </template>

    <el-empty v-else-if="!running && !errorText" description="填入入参后运行，查看该节点的输入与输出对照" :image-size="70" />

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { testAiWorkflowNode } from '@/api/aiWorkflowEditor'
import { toFriendlyMessage } from '@/utils/errorMessage'
import type { AiWorkflowDefinitionEdge, AiWorkflowDefinitionNode, AiWorkflowNodeTestResult } from '@/types'
import { formatBusinessError, formatDiagnosticsError } from './diagnosticsErrors'

defineOptions({ name: 'NodeTestDrawer' })

const props = defineProps<{
  modelValue: boolean
  /** 画布上选中的节点（展示用） */
  nodeLabel: string
  /** 传给后端的定义节点（已剥离画布坐标） */
  definitionNode: AiWorkflowDefinitionNode | null
  edges: AiWorkflowDefinitionEdge[]
  workflowKey: string
}>()

const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const mode = ref<'validate_only' | 'live'>('validate_only')
const inputText = ref('{}')
const varsText = ref('{}')
const running = ref(false)
const result = ref<AiWorkflowNodeTestResult | null>(null)
const errorText = ref('')

/** 打开或换节点时清空上一次的结果，避免误读成当前节点的输出 */
watch(
  () => [props.modelValue, props.definitionNode?.nodeKey],
  ([visible]) => {
    if (!visible) return
    result.value = null
    errorText.value = ''
  },
)

function parseJsonObject(text: string, label: string): Record<string, any> {
  const raw = text.trim()
  if (!raw) return {}
  let parsed: any
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(`${label} 不是合法 JSON`)
  }
  if (parsed == null) return {}
  if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${label} 必须是对象（{...}）`)
  return parsed
}

async function handleRun() {
  if (!props.definitionNode) {
    ElMessage.warning('请先在画布上选中一个节点')
    return
  }
  let input: Record<string, any>
  let vars: Record<string, any>
  try {
    input = parseJsonObject(inputText.value, 'input')
    vars = parseJsonObject(varsText.value, 'vars')
  } catch (error: any) {
    errorText.value = error.message
    return
  }

  if (mode.value === 'live') {
    try {
      await ElMessageBox.confirm(
        '本次会真实调用模型并产生成本（不写正式业务数据）。确认继续？',
        '确认真实调用',
        { type: 'warning', confirmButtonText: '确认调用', cancelButtonText: '取消' },
      )
    } catch {
      return
    }
  }

  running.value = true
  result.value = null
  errorText.value = ''
  try {
    // 只传被测节点的出边：后端会用 [node + 边目标 stub] 组定义，
    // 传整张图的边会因「边起点不在 nodes 里」被 normalizeDefinition 拒绝；
    // 出边又恰好是 branch 选边唯一需要的信息。
    const outEdges = props.edges.filter((edge) => edge.from === props.definitionNode!.nodeKey)
    const res = await testAiWorkflowNode({
      node: props.definitionNode,
      edges: outEdges,
      mode: mode.value,
      input,
      vars,
      workflowKey: props.workflowKey,
    })
    if (res.code !== 0 || !res.data) {
      // 后端业务错误（含配额）是 HTTP 200，必须显式判断
      errorText.value = formatBusinessError(res)
      return
    }
    result.value = res.data
  } catch (error: any) {
    if (!error?.response) errorText.value = toFriendlyMessage(error, '节点单测失败')
  } finally {
    running.value = false
  }
}

function pretty(value: any): string {
  if (value == null) return '—'
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return '—'
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`
}
</script>

<style scoped>
.node-test__tip {
  margin-bottom: 12px;
}
.node-test__tip-text {
  font-size: 12px;
  line-height: 1.7;
}
.node-test__hint {
  margin-left: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.node-test__collapse {
  margin-bottom: 8px;
}
.node-test__field {
  margin-bottom: 10px;
}
.node-test__field-label {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}
.node-test__error {
  margin-bottom: 12px;
}
.node-test__result-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}
.node-test__muted {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.node-test__desc {
  margin-bottom: 10px;
}
.node-test__section {
  margin-bottom: 10px;
}
.node-test__subtitle {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.node-test__list {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.8;
  color: var(--el-text-color-regular);
}
.node-test__io {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.node-test__pre {
  max-height: 320px;
  padding: 8px 10px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}
</style>
