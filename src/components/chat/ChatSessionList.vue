<template>
  <div class="chat-sessions">
    <div class="chat-sessions__head">
      <span>历史对话</span>
      <el-button link size="small" @click="emit('close')">收起</el-button>
    </div>
    <div class="chat-sessions__list">
      <div
        v-for="conversation in conversations"
        :key="conversation.uuid"
        class="chat-sessions__item"
        :class="{ 'is-active': conversation.uuid === currentUuid }"
        @click="emit('select', conversation.uuid)"
      >
        <div class="chat-sessions__title">{{ conversation.title || '新对话' }}</div>
        <div v-if="conversation.stockCode" class="chat-sessions__stock">
          {{ conversation.stockName || conversation.stockCode }}（{{ conversation.stockCode }}）
        </div>
        <div class="chat-sessions__sub">
          {{ conversation.messageCount }} 条消息
          <span v-if="formatRelativeTime(conversation.lastMessageAt)"> · {{ formatRelativeTime(conversation.lastMessageAt) }}</span>
        </div>
        <el-tooltip content="复制聊天记录 ID" placement="top">
          <el-button link size="small" class="chat-sessions__copy" @click.stop="copySessionId(conversation.uuid)">
            <el-icon><CopyDocument /></el-icon>
          </el-button>
        </el-tooltip>
        <el-button link size="small" class="chat-sessions__del" @click.stop="emit('delete', conversation.uuid)">
          <el-icon><Delete /></el-icon>
        </el-button>
      </div>
      <div v-if="!conversations.length" class="chat-sessions__empty">
        {{ loading ? '加载中…' : '还没有对话' }}
      </div>
      <div v-if="hasMore" class="chat-sessions__more">
        <el-button link size="small" :loading="loading" @click="emit('load-more')">加载更多</el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { CopyDocument, Delete } from '@element-plus/icons-vue'
import { parseBeijingTime } from '@/utils/dayjs'
import type { ChatConversation } from '@/api/chat'

defineOptions({ name: 'ChatSessionList' })

const props = defineProps<{
  conversations: ChatConversation[]
  currentUuid: string | null
  loading: boolean
  hasMore: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', uuid: string): void
  (e: 'delete', uuid: string): void
  (e: 'load-more'): void
}>()

function formatRelativeTime(value: string | null): string {
  if (!value) return ''
  const date = parseBeijingTime(value)
  if (!date.isValid()) return ''
  const diff = Math.abs(Date.now() - date.valueOf())
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)} 小时前`
  if (diff < 7 * 86_400_000) return `${Math.round(diff / 86_400_000)} 天前`
  return date.format('MM-DD')
}

/** 复制会话 ID：出问题时可直接把 ID 发给开发定位这场对话 */
async function copySessionId(uuid: string) {
  try {
    await navigator.clipboard.writeText(`聊天记录ID：${uuid}`)
    ElMessage.success('已复制聊天记录 ID')
  } catch {
    ElMessage.warning('复制失败，请手动选择')
  }
}
</script>

<style scoped>
.chat-sessions {
  position: absolute;
  inset: 44px 0 0 0;
  background: #fff;
  z-index: 5;
  display: flex;
  flex-direction: column;
}
.chat-sessions__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 600;
  color: #2b3244;
  border-bottom: 1px solid #f5f7fb;
}
.chat-sessions__list {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
}
.chat-sessions__item {
  position: relative;
  padding: 8px 56px 8px 10px;
  border-radius: 8px;
  cursor: pointer;
  margin-bottom: 2px;
}
.chat-sessions__item:hover {
  background: #f6f8fc;
}
.chat-sessions__item.is-active {
  background: #eef3ff;
}
.chat-sessions__title {
  font-size: 13px;
  color: #2b3244;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chat-sessions__stock {
  margin-top: 2px;
  font-size: 11px;
  color: #2f6bff;
}
.chat-sessions__sub {
  font-size: 11px;
  color: #a6aebd;
  margin-top: 2px;
}
.chat-sessions__copy,
.chat-sessions__del {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  color: #c0c6d1;
}
.chat-sessions__copy {
  right: 28px;
}
.chat-sessions__del {
  right: 6px;
}
.chat-sessions__copy:hover {
  color: #2f6bff;
}
.chat-sessions__del:hover {
  color: #d9534f;
}
.chat-sessions__empty {
  text-align: center;
  color: #a6aebd;
  font-size: 12px;
  padding: 30px 0;
}
.chat-sessions__more {
  text-align: center;
  padding: 8px 0;
}
</style>
