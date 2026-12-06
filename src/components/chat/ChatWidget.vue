<template>
  <!-- 悬浮气泡（按住可拖动，原地点击才打开面板） -->
  <div
    ref="fabRef"
    v-show="!store.visible"
    class="chat-fab"
    :class="{ 'is-dragging': fabDragging, 'chat-fab--safe': fabSafeZone }"
    :style="fabStyle"
    @pointerdown="onFabPointerDown"
  >
    <el-icon :size="22"><ChatDotRound /></el-icon>
    <span class="chat-fab__label">问 AI</span>
  </div>

  <ChatPanel
    :visible="store.visible"
    :loading="store.loading"
    :messages="store.messages"
    :streaming="store.streaming"
    :stopping="store.stopping"
    :sending="sending"
    :draft="draft"
    :session-visible="sessionVisible"
    :conversations="store.conversations"
    :current-uuid="store.currentUuid"
    :current-stock-code="store.currentConversation?.stockCode"
    :current-stock-name="store.currentConversation?.stockName"
    :conversations-loading="store.conversationsLoading"
    :has-more-conversations="store.hasMoreConversations"
    :confirmation="store.confirmationRef"
    :has-custom-fab-pos="hasFabCustomPos"
    @close="store.close"
    @new-session="onNewSession"
    @toggle-history="sessionVisible = !sessionVisible"
    @reset-fab="resetFabPos"
    @select-session="onSelectSession($event)"
    @delete-session="onDeleteSession($event)"
    @load-more="store.loadMoreConversations"
    @update:draft="draft = $event"
    @send="onSend($event)"
    @stop="store.stop"
    @retry="onRetry($event)"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute } from 'vue-router'
import { ChatDotRound } from '@element-plus/icons-vue'
import { useChatStore } from '@/stores/chat'
import { useChatFabDrag } from '@/composables/useChatFabDrag'
import ChatPanel from './ChatPanel.vue'

defineOptions({ name: 'ChatWidget' })

const store = useChatStore()
const draft = ref('')
const sending = ref(false)
const sessionVisible = ref(false)

/** 悬浮球拖动与位置记忆；记录类页面默认放左下，避开表格操作列 */
const fabRef = ref<HTMLElement | null>(null)
const { fabStyle, dragging: fabDragging, hasCustomPos: hasFabCustomPos, onPointerDown: onFabPointerDown, resetPosition: resetFabPos } = useChatFabDrag(fabRef, () => store.toggle())
const route = useRoute()
const fabSafeZone = computed(() => route.path.startsWith('/records'))

watch(() => store.visible, (visible) => {
  if (!visible) sessionVisible.value = false
})

async function onSend(text?: string) {
  const question = (text ?? draft.value).trim()
  if (!question || store.streaming) return
  if (text === undefined) draft.value = ''
  sending.value = true
  try {
    await store.send(question)
  } catch (error: any) {
    ElMessage.error(error?.message || '发送失败，请重试')
  } finally {
    sending.value = false
  }
}

async function onRetry(aiMessageUuid: string) {
  if (store.streaming) return
  sending.value = true
  try {
    await store.retryMessage(aiMessageUuid)
  } catch (error: any) {
    ElMessage.error(error?.message || '重试失败，请稍后再试')
  } finally {
    sending.value = false
  }
}

async function onNewSession() {
  sessionVisible.value = false
  try {
    await store.createNew({ manual: true })
  } catch (error: any) {
    ElMessage.error(error?.message || '新建会话失败')
  }
}

async function onSelectSession(uuid: string) {
  sessionVisible.value = false
  try {
    await store.selectConversation(uuid, undefined, false, true)
  } catch (error: any) {
    ElMessage.error(error?.message || '加载会话失败')
  }
}

async function onDeleteSession(uuid: string) {
  try {
    await ElMessageBox.confirm('删除后这个对话就不显示了，确定吗？', '删除对话', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await store.removeConversation(uuid)
  } catch (error: any) {
    ElMessage.error(error?.message || '删除会话失败')
  }
}
</script>

<style scoped>
.chat-fab {
  position: fixed;
  right: 24px;
  bottom: 28px;
  z-index: 2000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: linear-gradient(135deg, #4a86ff, #2f6bff);
  color: #fff;
  cursor: pointer;
  box-shadow: 0 8px 22px rgba(47, 107, 255, 0.36);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
  touch-action: none;
  user-select: none;
}
.chat-fab:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 26px rgba(47, 107, 255, 0.44);
}
.chat-fab.is-dragging {
  transition: none;
  transform: none;
  cursor: grabbing;
  opacity: 0.92;
}
.chat-fab__label {
  font-size: 10px;
  line-height: 1;
  opacity: 0.92;
}
.chat-fab--safe {
  left: 24px;
  right: auto;
}
@media (max-width: 1023px) {
  .chat-fab {
    left: 12px;
    right: auto;
    bottom: 20px;
  }
}
</style>
