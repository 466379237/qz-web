<template>
  <transition name="chat-pop" @after-enter="handleAfterEnter">
    <section
      v-show="visible"
      ref="panelRef"
      class="chat-panel"
      :class="{ 'is-dragging': panelDragging }"
      :style="panelStyle"
    >
      <header class="chat-panel__head" @pointerdown="startPanelDrag">
        <div class="chat-panel__title">
          <el-icon :size="16"><ChatDotRound /></el-icon>
          <span>{{ currentStockLabel || '问 AI' }}</span>
        </div>
        <div class="chat-panel__actions">
          <el-tooltip content="历史对话" placement="bottom">
            <el-button link size="small" @click="emit('toggle-history')"><el-icon><Files /></el-icon></el-button>
          </el-tooltip>
          <el-tooltip content="新对话" placement="bottom">
            <el-button link size="small" @click="emit('new-session')"><el-icon><Plus /></el-icon></el-button>
          </el-tooltip>
          <el-tooltip v-if="hasCustomPos" content="复位位置" placement="bottom">
            <el-button link size="small" @click="resetPanelPos"><el-icon><RefreshLeft /></el-icon></el-button>
          </el-tooltip>
          <el-tooltip v-if="hasCustomFabPos" content="复位悬浮球位置" placement="bottom">
            <el-button link size="small" @click="emit('reset-fab')"><el-icon><RefreshLeft /></el-icon></el-button>
          </el-tooltip>
          <el-tooltip content="收起（保留对话）" placement="bottom">
            <el-button link size="small" @click="emit('close')"><el-icon><Close /></el-icon></el-button>
          </el-tooltip>
        </div>
      </header>

      <div class="chat-body-wrap">
        <div ref="scrollRef" class="chat-body" @scroll="onScroll">
          <div v-if="loading" class="chat-body__tip">加载中…</div>
          <template v-else>
            <div v-if="!messages.length" class="chat-empty">
              <div class="chat-empty__title">想聊点什么？</div>
              <div class="chat-empty__desc">
                直接问就行：大盘、板块、行情、做T 登记都可以；需要看哪只股票，在句子里点名（如「闻泰科技怎么样」）。
              </div>
              <div class="chat-empty__chips">
                <el-button
                  v-for="question in quickQuestions"
                  :key="question"
                  size="small"
                  round
                  class="chat-chip"
                  @click="emit('send', question)"
                >{{ question }}</el-button>
              </div>
            </div>
            <ChatMessageItem
              v-for="(message, index) in messages"
              :key="message.uuid"
              :message="message"
              :question="previousQuestion(index)"
              :stopping="stopping"
              @retry="emit('retry', $event)"
            />
          </template>
        </div>
        <button v-show="showBackToBottom" class="chat-back-bottom" @click="resetScroll">回到底部</button>
      </div>

      <ChatConfirmationHost :confirmation="confirmation" />
      <ChatComposer
        :model-value="draft"
        :streaming="streaming"
        :stopping="stopping"
        :sending="sending"
        @update:model-value="emit('update:draft', $event)"
        @send="emit('send')"
        @stop="emit('stop')"
      />
      <ChatSessionList
        v-show="sessionVisible"
        :conversations="conversations"
        :current-uuid="currentUuid"
        :loading="conversationsLoading"
        :has-more="hasMoreConversations"
        @close="emit('toggle-history')"
        @select="emit('select-session', $event)"
        @delete="emit('delete-session', $event)"
        @load-more="emit('load-more')"
      />
    </section>
  </transition>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ChatDotRound, Files, Plus, Close, RefreshLeft } from '@element-plus/icons-vue'
import type { ChatConversation, ChatConfirmation, ChatMessage } from '@/api/chat'
import { useChatPanelDrag } from '@/composables/useChatPanelDrag'
import { useChatScroll } from '@/composables/useChatScroll'
import ChatMessageItem from './ChatMessageItem.vue'
import ChatComposer from './ChatComposer.vue'
import ChatConfirmationHost from './ChatConfirmationHost.vue'
import ChatSessionList from './ChatSessionList.vue'

defineOptions({ name: 'ChatPanel' })

const props = defineProps<{
  visible: boolean
  loading: boolean
  messages: ChatMessage[]
  streaming: boolean
  stopping: boolean
  sending: boolean
  draft: string
  sessionVisible: boolean
  conversations: ChatConversation[]
  currentUuid: string | null
  currentStockCode?: string | null
  currentStockName?: string | null
  conversationsLoading: boolean
  hasMoreConversations: boolean
  confirmation: ChatConfirmation | null
  hasCustomFabPos: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'new-session'): void
  (e: 'toggle-history'): void
  (e: 'reset-fab'): void
  (e: 'select-session', uuid: string): void
  (e: 'delete-session', uuid: string): void
  (e: 'load-more'): void
  (e: 'update:draft', value: string): void
  (e: 'send', text?: string): void
  (e: 'stop'): void
  (e: 'retry', aiMessageUuid: string): void
}>()

const currentStockLabel = computed(() => {
  const code = String(props.currentStockCode || '')
  if (!/^\d{6}$/.test(code)) return ''
  const name = String(props.currentStockName || '').trim()
  return name ? `${name}（${code}）` : code
})

const panelRef = ref<HTMLElement | null>(null)
const { panelStyle, dragging: panelDragging, hasCustomPos, startDrag: startPanelDrag, resetPosition: resetPanelPos, reclampPosition } = useChatPanelDrag(panelRef)
const scrollRef = ref<HTMLElement | null>(null)
const { showBackToBottom, onScroll, resetScroll } = useChatScroll(
  scrollRef,
  () => props.messages.map((message) => `${message.uuid}:${message.content.length}:${message.status}:${message.orchestration?.confirmation?.approvalId ?? ''}`).join('|'),
)

const quickQuestions = ['现在能买吗？', '我持有的话要不要减？', '跌破多少该走？', '这波量能怎么样？']

watch(() => props.visible, (value) => {
  if (value) nextTick(() => reclampPosition())
})
watch(() => props.currentUuid, () => nextTick(resetScroll))

function handleAfterEnter() {
  resetScroll()
}

/** 分享时带上该回答对应的提问：向前找最近一条用户消息 */
function previousQuestion(index: number): string | undefined {
  for (let i = index - 1; i >= 0; i--) {
    const item = props.messages[i]
    if (item?.role === 'user') return item.content
  }
  return undefined
}
</script>

<style scoped>
.chat-panel {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 2001;
  width: 392px;
  height: 580px;
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid #e8ecf3;
  border-radius: 14px;
  box-shadow: 0 18px 48px rgba(28, 40, 66, 0.16);
  overflow: hidden;
}
.chat-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid #f0f3f8;
  flex-shrink: 0;
  cursor: move;
  touch-action: none;
  user-select: none;
}
.chat-panel.is-dragging { transition: none; }
.chat-panel.is-dragging .chat-panel__head { cursor: grabbing; }
.chat-panel__title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: #2b3244;
}
.chat-panel__actions {
  display: flex;
  align-items: center;
  gap: 2px;
}
.chat-body-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 96px;
  display: flex;
}
.chat-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  background: #fff;
}
.chat-body::-webkit-scrollbar { width: 6px; }
.chat-body::-webkit-scrollbar-thumb {
  background: #e0e5ee;
  border-radius: 3px;
}
.chat-body__tip {
  text-align: center;
  color: #a6aebd;
  font-size: 12px;
  padding: 20px 0;
}
.chat-back-bottom {
  position: absolute;
  left: 50%;
  bottom: 8px;
  transform: translateX(-50%);
  border: 1px solid #dce5f5;
  border-radius: 999px;
  padding: 5px 12px;
  background: rgba(255, 255, 255, 0.96);
  color: #2f6bff;
  font-size: 12px;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(28, 40, 66, 0.12);
}
.chat-empty {
  padding: 20px 8px;
  text-align: center;
}
.chat-empty__title {
  font-size: 14px;
  color: #2b3244;
  font-weight: 600;
  margin-bottom: 6px;
}
.chat-empty__desc {
  font-size: 12px;
  color: #8a93a6;
  line-height: 1.7;
  margin-bottom: 14px;
}
.chat-empty__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}
.chat-chip { font-size: 12px; }
.chat-pop-enter-active,
.chat-pop-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
  transform-origin: bottom right;
}
.chat-pop-enter-from,
.chat-pop-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}
@media (max-width: 1023px) {
  .chat-panel {
    right: 0;
    bottom: 0;
    width: min(392px, 100vw);
    height: min(580px, 100vh);
    max-height: 100vh;
    border-radius: 14px 0 0 0;
  }
  .chat-panel__head {
    cursor: default;
  }
}
@media (max-width: 768px) {
  .chat-panel {
    width: 100vw;
    height: 100vh;
    border-radius: 0;
    border: none;
  }
}
</style>
