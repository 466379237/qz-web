<template>
  <div class="chat-msg" :class="`chat-msg--${message.role}`">
    <div class="chat-msg__avatar" :class="`chat-msg__avatar--${message.role}`">
      {{ isUser ? '我' : 'AI' }}
    </div>

    <div class="chat-msg__body">
      <!-- 用户消息：保留换行，不渲染 markdown -->
      <div v-if="isUser" class="chat-msg__user">{{ message.content }}</div>

      <template v-else>
        <div v-if="bodyContent" class="chat-msg__md" v-html="rendered"></div>
        <div v-else-if="message.status === 'streaming'" class="chat-msg__thinking">
          <span class="dot" /><span class="dot" /><span class="dot" />
          {{ stopping && message.status === 'streaming' ? '正在停止…' : '正在想…' }}
        </div>

        <div v-if="message.status === 'error'" class="chat-msg__error">
          <span>{{ errorText }}</span>
          <el-button v-if="canRetry" link type="primary" size="small" @click="emit('retry', message.uuid)">重试</el-button>
        </div>
        <div v-else-if="message.status === 'aborted'" class="chat-msg__aborted">已停止生成</div>
        <div v-else-if="message.status === 'cancelled'" class="chat-msg__aborted">已取消</div>
        <div v-else-if="message.status === 'waiting_approval'" class="chat-msg__waiting">等待你确认后继续</div>

        <!-- 工作流编排：识别成什么、调了哪个能力、执行是否成功 -->
        <el-collapse v-if="orchestrationLines.length" class="chat-msg__ctx">
          <el-collapse-item name="orchestration">
            <template #title>
              <span class="chat-msg__ctx-title">{{ orchestrationTitle }}</span>
            </template>
            <div class="chat-msg__ctx-list">
              <div v-for="(item, i) in orchestrationLines" :key="i">{{ item }}</div>
            </div>
          </el-collapse-item>
        </el-collapse>

        <!-- 这次用了什么数据：可折叠，方便核查 AI 有没有瞎编 -->
        <el-collapse v-if="contextLines.length" class="chat-msg__ctx">
          <el-collapse-item name="ctx">
            <template #title>
              <span class="chat-msg__ctx-title">这次参考了 {{ contextLines.length }} 项数据</span>
            </template>
            <div class="chat-msg__ctx-list">
              <div v-for="(item, i) in contextLines" :key="i">{{ item }}</div>
            </div>
          </el-collapse-item>
        </el-collapse>

        <div class="chat-msg__footer">
          <span v-if="message.agentName && message.role === 'assistant'" class="chat-msg__meta">
            {{ message.agentName }}
          </span>
          <span v-if="message.durationMs" class="chat-msg__meta">{{ (message.durationMs / 1000).toFixed(1) }}s</span>
          <span class="chat-msg__disclaimer">仅供参考，不构成投资建议</span>
          <el-button
            v-if="canCopy"
            link
            size="small"
            class="chat-msg__copy"
            @click="copy"
          >复制</el-button>
          <!-- 分享：把提问、调用方法、入参出参与回答一起复制，仅白名单账号可用 -->
          <el-button
            v-if="canShare"
            link
            size="small"
            class="chat-msg__copy"
            @click="share"
          >分享</el-button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { ElMessage } from 'element-plus'
import type { ChatMessage } from '@/api/chat'
import { useAuthStore } from '@/stores/auth'
import { buildChatShareText } from '@/utils/chatShare'

defineOptions({ name: 'ChatMessageItem' })

const props = defineProps<{ message: ChatMessage; question?: string; stopping?: boolean }>()
const emit = defineEmits<{
  (e: 'retry', aiMessageUuid: string): void
}>()

const authStore = useAuthStore()

const isUser = computed(() => props.message.role === 'user')

/**
 * 流式 delta 只在下一帧统一刷新 Markdown 源文本，避免每个 chunk 都整篇解析。
 * 正文仍保存在 store，这里仅合并渲染频率。
 */
const displayContent = shallowRef(props.message.content)
let renderFrame: number | null = null

function cancelRenderFrame() {
  if (renderFrame !== null) cancelAnimationFrame(renderFrame)
  renderFrame = null
}

function flushRenderContent() {
  cancelRenderFrame()
  displayContent.value = props.message.content
}

watch(
  [() => props.message.uuid, () => props.message.content],
  ([uuid, content], old) => {
    if (old && uuid !== old[0]) {
      displayContent.value = content
      cancelRenderFrame()
      return
    }
    // 重试会清空旧正文，直接刷新，避免旧内容多显示一帧
    if (old && content.length < (old[1]?.length ?? content.length)) {
      displayContent.value = content
      cancelRenderFrame()
      return
    }
    if (renderFrame === null) {
      renderFrame = requestAnimationFrame(() => {
        renderFrame = null
        displayContent.value = props.message.content
      })
    }
  },
  { immediate: true, flush: 'post' },
)
watch(
  () => props.message.status,
  (status, previous) => {
    if (status !== 'streaming' && previous === 'streaming') flushRenderContent()
  },
)
onBeforeUnmount(cancelRenderFrame)

/** 兼容旧错误消息曾把错误文案写进 content 的情况，避免正文与错误条重复 */
const isLegacyErrorContent = computed(() => props.message.status === 'error'
  && !props.message.errorMessage
  && /^生成失败[：:]/.test(props.message.content || ''))
const bodyContent = computed(() => isLegacyErrorContent.value ? '' : displayContent.value)
const errorText = computed(() => {
  const raw = props.message.errorMessage || (isLegacyErrorContent.value ? props.message.content : '') || '生成失败，请重试'
  return raw.replace(/^生成失败[：:]\s*/, '') || '生成失败，请重试'
})

/** 生成结束后即可复制（含停止/取消的回答），流式中不显示 */
const canCopy = computed(() => !isUser.value && !!bodyContent.value && props.message.status !== 'streaming')
/** 分享额外要求回答成功，并且当前账号具备 chat:share 能力位 */
const canShare = computed(() => canCopy.value && props.message.status === 'success' && authStore.canShareChat)
const canRetry = computed(() => !isUser.value
  && props.message.status === 'error'
  && props.message.retryable !== false
  && !!props.message.clientRequestId)

/** AI 输出走 markdown → 必须过 DOMPurify，防止模型被诱导输出脚本 */
const rendered = computed(() => {
  const raw = bodyContent.value || ''
  if (!raw) return ''
  try {
    const html = marked.parse(raw, { async: false }) as string
    return DOMPurify.sanitize(html)
  } catch {
    return DOMPurify.sanitize(raw.replace(/\n/g, '<br/>'))
  }
})

/** 编排信息转成人话列表 */
const orchestrationLines = computed(() => {
  const orchestration = props.message.orchestration
  if (!orchestration) return []
  const out: string[] = []
  const route = orchestration.route

  // 新消息带 pipeline：按「识别 → 能力 → 确认 → 结果」原样展示
  if (orchestration.pipeline?.length) {
    for (const item of orchestration.pipeline) {
      out.push(item.detail ? `${item.label}（${item.detail}）` : item.label)
    }
  } else {
    // 历史消息没有 pipeline，沿用旧版 route/executions 渲染
    if (route) {
      const typeLabel = route.type === 'action' ? '写操作' : route.type === 'tool' ? '工具' : '闲聊'
      const name = route.targetName ? `${route.targetName}（${route.targetKey}）` : route.targetKey
      out.push(`识别为：${typeLabel}${name ? ` · ${name}` : ''}`)
    }
    for (const step of orchestration.executions ?? []) {
      const status = step.status === 'SUCCESS' ? '成功' : step.status === 'FAILED' ? '失败' : String(step.status ?? '')
      out.push(`${step.targetName || step.targetKey}：${status}${step.runId ? `（run ${step.runId}）` : ''}`)
    }
    if (orchestration.confirmation) out.push(`待确认：${orchestration.confirmation.toolKey || orchestration.confirmation.workflowKey}`)
    if (route?.reason) out.push(`路由理由：${route.reason}`)
  }

  // 明确标注是否走了工作流：经典写操作是「聊天直连写接口」，不跑工作流
  if (orchestration.usedWorkflow === true) {
    const workflow = orchestration.workflow
    out.push(workflow?.workflowKey
      ? `工作流：${workflow.workflowKey}${workflow.runId ? `（run ${workflow.runId}）` : ''}`
      : '工作流：已执行')
  } else if (orchestration.usedWorkflow === false) {
    out.push('工作流：未使用（聊天直连写接口）')
  }
  return out
})

const orchestrationTitle = computed(() => {
  const orchestration = props.message.orchestration
  const route = orchestration?.route
  const name = route?.targetName || route?.targetKey
  if (route?.type === 'action') return `本次处理：写操作 · ${name}`
  if (route?.type === 'tool') return `本次处理：工具 · ${name}`
  if (orchestration?.usedWorkflow) return `本次处理：工作流 · ${orchestration.workflow?.workflowKey || ''}`.trim()
  return '本次处理过程'
})

/** 数据摘要转成人话列表 */
const contextLines = computed(() => {
  const ctx = props.message.contextSummary
  if (!ctx) return []
  const out: string[] = []
  if (ctx.stock?.name) out.push(`标的：${ctx.stock.name}（${ctx.stock.code || '—'}）`)
  if (ctx.quote) {
    out.push(`行情：${ctx.quote.price} 元，${ctx.quote.changePct}%，量 ${ctx.quote.volume}`)
    if (ctx.quote.dataDate) out.push(`行情时间：${ctx.quote.dataDate} ${ctx.quote.dataTime || ''}`)
  } else if (ctx.stock) {
    out.push('行情：本次未取到')
  }
  if (ctx.holding) {
    out.push(`持仓：${ctx.holding.quantity} 股，成本 ${ctx.holding.costPrice} 元`)
    if (ctx.holding.pnlRatio != null) out.push(`浮动盈亏：${ctx.holding.pnlRatio}%`)
  } else if (ctx.stock) {
    out.push('持仓：当前未持有')
  }
  if (ctx.dimensions) out.push(`增强维度：${ctx.dimensions}`)
  return out
})

async function copy() {
  try {
    await navigator.clipboard.writeText(props.message.content)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选择文本')
  }
}

/** 分享：完整复制提问、调用详情与回答 */
async function share() {
  try {
    await navigator.clipboard.writeText(buildChatShareText(props.message, props.question))
    ElMessage.success('已复制分享内容（含调用详情）')
  } catch {
    ElMessage.warning('复制失败，请手动选择文本')
  }
}
</script>

<style scoped>
.chat-msg {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  align-items: flex-start;
}
.chat-msg--user {
  flex-direction: row-reverse;
}
.chat-msg__avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  flex-shrink: 0;
  font-weight: 600;
}
.chat-msg__avatar--user {
  background: var(--el-color-primary);
  color: #fff;
}
.chat-msg__avatar--assistant {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.chat-msg__body {
  max-width: calc(100% - 40px);
  min-width: 0;
}
.chat-msg__user {
  background: var(--el-color-primary);
  color: #fff;
  padding: 8px 12px;
  border-radius: 10px 2px 10px 10px;
  line-height: 1.6;
  font-size: 13px;
  white-space: pre-wrap;
  word-break: break-word;
}
.chat-msg__md {
  background: #f7f9fc;
  border: 1px solid #eef1f6;
  border-radius: 2px 10px 10px 10px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.72;
  color: #2b3244;
  word-break: break-word;
  overflow-x: auto;
}
.chat-msg__md :deep(p) {
  margin: 0 0 8px;
}
.chat-msg__md :deep(p:last-child) {
  margin-bottom: 0;
}
.chat-msg__md :deep(ul),
.chat-msg__md :deep(ol) {
  margin: 6px 0;
  padding-left: 20px;
}
.chat-msg__md :deep(li) {
  margin: 3px 0;
}
.chat-msg__md :deep(strong) {
  color: #1a1f2e;
}
.chat-msg__md :deep(code) {
  background: #eef1f6;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 12px;
}
.chat-msg__md :deep(h1),
.chat-msg__md :deep(h2),
.chat-msg__md :deep(h3) {
  font-size: 14px;
  margin: 10px 0 6px;
}
.chat-msg__md :deep(table) {
  border-collapse: collapse;
  font-size: 12px;
}
.chat-msg__md :deep(th),
.chat-msg__md :deep(td) {
  border: 1px solid #e3e8f0;
  padding: 4px 8px;
}
.chat-msg__thinking {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #8a93a6;
  font-size: 12px;
  background: #f7f9fc;
  border: 1px solid #eef1f6;
  border-radius: 2px 10px 10px 10px;
  padding: 10px 12px;
}
.chat-msg__thinking .dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #b4bccb;
  animation: chat-blink 1.2s infinite;
}
.chat-msg__thinking .dot:nth-child(2) {
  animation-delay: 0.2s;
}
.chat-msg__thinking .dot:nth-child(3) {
  animation-delay: 0.4s;
}
@keyframes chat-blink {
  0%, 60%, 100% { opacity: 0.25; }
  30% { opacity: 1; }
}
.chat-msg__error {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #d9534f;
}
.chat-msg__aborted {
  margin-top: 6px;
  font-size: 12px;
  color: #8a93a6;
}
.chat-msg__waiting {
  margin-top: 6px;
  font-size: 12px;
  color: #d48806;
}
.chat-msg__ctx {
  margin-top: 6px;
  border: none;
}
.chat-msg__ctx :deep(.el-collapse-item__header) {
  height: 26px;
  line-height: 26px;
  border-bottom: none;
  font-size: 12px;
  color: #8a93a6;
  background: transparent;
}
.chat-msg__ctx :deep(.el-collapse-item__wrap) {
  border-bottom: none;
  background: transparent;
}
.chat-msg__ctx :deep(.el-collapse-item__content) {
  padding-bottom: 0;
}
.chat-msg__ctx-list {
  font-size: 12px;
  color: #667089;
  line-height: 1.7;
  background: #fbfcfe;
  border: 1px dashed #e3e8f0;
  border-radius: 6px;
  padding: 6px 10px;
}
.chat-msg__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  flex-wrap: wrap;
}
.chat-msg__meta {
  font-size: 11px;
  color: #a6aebd;
}
.chat-msg__disclaimer {
  font-size: 11px;
  color: #b9bfca;
}
.chat-msg__copy {
  font-size: 11px;
  color: #8a93a6;
}
</style>
