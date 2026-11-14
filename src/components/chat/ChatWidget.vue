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

  <!-- 聊天面板（>=1024 可拖标题栏移动并记忆位置；窄屏贴边/全屏） -->
  <transition name="chat-pop">
    <section
      v-show="store.visible"
      ref="panelRef"
      class="chat-panel"
      :class="{ 'is-dragging': panelDragging }"
      :style="panelStyle"
    >
      <!-- 标题栏：拖动手柄 -->
      <header class="chat-panel__head" @pointerdown="startPanelDrag">
        <div class="chat-panel__title">
          <el-icon :size="16"><ChatDotRound /></el-icon>
          <span>问 AI</span>
        </div>
        <div class="chat-panel__actions">
          <el-tooltip content="历史对话" placement="bottom">
            <el-button link size="small" @click="sessionVisible = !sessionVisible">
              <el-icon><Files /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip content="新对话" placement="bottom">
            <el-button link size="small" @click="onNewSession">
              <el-icon><Plus /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip v-if="hasCustomPos" content="复位位置" placement="bottom">
            <el-button link size="small" @click="resetPanelPos">
              <el-icon><RefreshLeft /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip v-if="hasFabCustomPos" content="复位悬浮球位置" placement="bottom">
            <el-button link size="small" @click="resetFabPos">
              <el-icon><RefreshLeft /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip content="收起（保留对话）" placement="bottom">
            <el-button link size="small" @click="store.close()">
              <el-icon><Close /></el-icon>
            </el-button>
          </el-tooltip>
        </div>
      </header>

      <!-- 消息区 -->
      <div ref="scrollRef" class="chat-body">
        <div v-if="store.loading" class="chat-body__tip">加载中…</div>

        <template v-else>
          <div v-if="!store.messages.length" class="chat-empty">
            <div class="chat-empty__title">想聊点什么？</div>
            <div class="chat-empty__desc">
              直接问就行：大盘、板块、行情、做T 登记都可以；需要看哪只股票，在句子里点名（如「闻泰科技怎么样」）。
            </div>
            <div class="chat-empty__chips">
              <el-button
                v-for="q in quickQuestions"
                :key="q"
                size="small"
                round
                class="chat-chip"
                @click="sendText(q)"
              >{{ q }}</el-button>
            </div>
          </div>

          <ChatMessageItem
            v-for="(m, i) in store.messages"
            :key="m.uuid"
            :message="m"
            :question="previousQuestion(i)"
          />
        </template>
      </div>

      <!-- 创建关注事件：可编辑确认卡片（缺字段直接在卡片上补） -->
      <EventCreateChatCard
        v-if="eventConfirmation"
        :draft="eventConfirmation.draft || {}"
        :busy="genericBusy"
        @confirm="onEventConfirm"
        @cancel="onGenericReject"
      />

      <!-- 通用确认卡片（非做T、非关注事件工作流挂起） -->
      <section v-if="genericConfirmation" class="chat-generic-confirm">
        <div class="chat-generic-confirm__title">
          需要确认：{{ genericConfirmationTitle }}
        </div>
        <pre class="chat-generic-confirm__body">{{ genericSummaryText }}</pre>
        <div class="chat-generic-confirm__actions">
          <el-button size="small" :loading="genericBusy" @click="onGenericReject">取消</el-button>
          <el-button size="small" type="primary" :loading="genericBusy" @click="onGenericConfirm">确认</el-button>
        </div>
      </section>

      <!-- 做T 登记卡片区（确认前不落库） -->
      <DoTChatCard
        :card-state="dotChat.cardStateRef.value"
        :draft="dotChat.draftRef.value"
        :preview="dotChat.previewRef.value"
        :missing="dotChat.missingRef.value"
        :candidates="dotChat.candidatesRef.value"
        :recorded="dotChat.recordedRef.value"
        :records="dotChat.recordsRef.value"
        :batch-preview="dotChat.batchPreviewRef.value"
        :batch-result="dotChat.batchResultRef.value"
        :is-batch="dotChat.isBatchRef.value"
        :over-limit="dotChat.overLimitRef.value"
        :limit="dotChat.limitRef.value"
        :source-text="dotChat.sourceTextRef.value"
        :busy="dotChat.busyRef.value"
        @confirm="dotChat.confirmRecord"
        @cancel="dotChat.cancelCard"
        @dismiss="dotChat.dismissCard"
        @retry="dotChat.runPreview"
        @pick-candidate="dotChat.pickCandidate"
        @update-draft="onDotDraftChange"
        @update-record="onDotRecordChange"
        @remove-record="onDotRecordRemove"
      />

      <!-- 输入区 -->
      <footer class="chat-foot">
        <textarea
          ref="inputRef"
          v-model="draft"
          class="chat-foot__input"
          rows="1"
          placeholder="说说你要问的股票或直接描述操作，如：闻泰做T卖了300股 12.26元（Enter 发送）"
          @keydown.enter.exact.prevent="onSend"
          @input="autoGrow()"
        />
        <div class="chat-foot__bar">
          <span class="chat-foot__hint">AI 回答仅供参考，不构成投资建议</span>
          <el-button v-if="store.streaming" size="small" @click="store.stop()">停止</el-button>
          <el-button v-else type="primary" size="small" :loading="sending" @click="onSend">发送</el-button>
        </div>
      </footer>

      <!-- 历史会话覆盖层 -->
      <div v-show="sessionVisible" class="chat-sessions">
        <div class="chat-sessions__head">
          <span>历史对话</span>
          <el-button link size="small" @click="sessionVisible = false">收起</el-button>
        </div>
        <div class="chat-sessions__list">
          <div
            v-for="c in store.conversations"
            :key="c.uuid"
            class="chat-sessions__item"
            :class="{ 'is-active': c.uuid === store.currentUuid }"
            @click="onSelectSession(c.uuid)"
          >
            <div class="chat-sessions__title">{{ c.title || '新对话' }}</div>
            <div class="chat-sessions__sub">
              {{ c.messageCount }} 条消息
            </div>
            <el-button
              link
              size="small"
              class="chat-sessions__del"
              @click.stop="onDeleteSession(c.uuid)"
            >
              <el-icon><Delete /></el-icon>
            </el-button>
          </div>
          <div v-if="!store.conversations.length" class="chat-sessions__empty">还没有对话</div>
        </div>
      </div>
    </section>
  </transition>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute } from 'vue-router'
import { ChatDotRound, Files, Plus, Close, Delete, RefreshLeft } from '@element-plus/icons-vue'
import { useChatStore } from '@/stores/chat'
import { useDoTChat } from '@/composables/useDoTChat'
import { useChatPanelDrag } from '@/composables/useChatPanelDrag'
import { useChatFabDrag } from '@/composables/useChatFabDrag'
import type { DoTChatDraft } from '@/types/doT'
import ChatMessageItem from './ChatMessageItem.vue'
import DoTChatCard from './DoTChatCard.vue'
import EventCreateChatCard from './EventCreateChatCard.vue'

const store = useChatStore()

/** 面板拖动：位置记忆/复位/窄屏禁用，见 useChatPanelDrag */
const panelRef = ref<HTMLElement | null>(null)
const {
  panelStyle,
  dragging: panelDragging,
  hasCustomPos,
  startDrag: startPanelDrag,
  resetPosition: resetPanelPos,
  reclampPosition,
} = useChatPanelDrag(panelRef)

/** 面板隐藏时量不到真实尺寸，展开后按视口再夹取一次，避免记忆位置越界 */
watch(() => store.visible, (visible) => {
  if (!visible) return
  nextTick(() => reclampPosition())
})

/* ---------- 做T 聊天登记（P1：意图分流 + 确认卡片，确认前不落库） ---------- */
const dotChat = useDoTChat()

/** 非做T 的工作流确认卡片 */
const WORKFLOW_CONFIRM_LABELS: Record<string, string> = {
  channel_manage_v1: '渠道商操作确认',
  investment_event_create_v1: '创建关注事件确认',
}
/** 已执行/已取消的待办不再展示确认卡片 */
function isPendingConfirmation(c: { status?: string } | null | undefined): boolean {
  return Boolean(c) && c?.status !== 'approved' && c?.status !== 'cancelled'
}
/** 创建关注事件：有草稿时用可编辑卡片，历史消息没有草稿则回落通用卡片 */
const eventConfirmation = computed(() => {
  const confirmation = store.confirmationRef
  if (!confirmation || confirmation.workflowKey !== 'investment_event_create_v1') return null
  if (!isPendingConfirmation(confirmation) || !confirmation.draft) return null
  return confirmation
})
const genericConfirmation = computed(() => {
  const confirmation = store.confirmationRef
  if (!confirmation || confirmation.workflowKey === 'dot_register_v1') return null
  if (!isPendingConfirmation(confirmation)) return null
  // 可编辑事件卡片已经渲染时，不再重复出通用卡片
  if (eventConfirmation.value) return null
  return confirmation
})
const genericConfirmationTitle = computed(
  () => WORKFLOW_CONFIRM_LABELS[genericConfirmation.value?.workflowKey || ''] || genericConfirmation.value?.workflowKey || '',
)
const genericSummaryText = computed(() => {
  const summary = genericConfirmation.value?.summary
  if (!summary) return '请确认是否继续执行'
  // 工作流可直接给字符串摘要（如渠道商操作预览），不必再包一层 JSON 引号
  if (typeof summary === 'string') return summary.slice(0, 2000)
  try {
    return JSON.stringify(summary, null, 2).slice(0, 2000)
  } catch {
    return String(summary)
  }
})
const genericBusy = ref(false)
async function onGenericConfirm() {
  genericBusy.value = true
  try {
    await store.confirmAction('approve')
  } catch (e: any) {
    ElMessage.error(e?.message || '确认失败')
  } finally {
    genericBusy.value = false
  }
}
async function onGenericReject() {
  genericBusy.value = true
  try {
    await store.confirmAction('reject')
  } catch (e: any) {
    ElMessage.error(e?.message || '取消失败')
  } finally {
    genericBusy.value = false
  }
}

/** 关注事件卡片：带用户补全后的草稿再确认，后端会再校验必填 */
async function onEventConfirm(draft: Record<string, any>) {
  genericBusy.value = true
  try {
    await store.confirmAction('approve', { draft })
  } catch (e: any) {
    ElMessage.error(e?.message || '确认失败')
  } finally {
    genericBusy.value = false
  }
}

/** 卡片上改价格/数量/时间后重算预览 */
function onDotDraftChange(patch: Partial<DoTChatDraft>) {
  dotChat.updateDraft(patch)
  // 改完立即重算一次，让不亏价/目标价实时跟上
  if (dotChat.cardStateRef.value === 'ready') void dotChat.runPreview()
}

/** 批量卡片：改某一行价格/数量后整批重算（合计与校验都以整批为准） */
function onDotRecordChange(index: number, patch: Partial<DoTChatDraft>) {
  dotChat.updateRecordAt(index, patch)
  if (dotChat.cardStateRef.value === 'ready') void dotChat.runPreview()
}

/** 批量卡片：删除某一行后整批重算 */
function onDotRecordRemove(index: number) {
  dotChat.removeRecordAt(index)
  if (dotChat.cardStateRef.value === 'ready') void dotChat.runPreview()
}

/* ---------- 悬浮球拖动 ---------- */
/**
 * 位置记忆/夹取/复位/窄屏禁拖，见 useChatFabDrag。
 * 拖动后刷新仍保持位置；否则默认回到 CSS 安全位（记录类页面落左下，避开表格右侧操作列）。
 */
const fabRef = ref<HTMLElement | null>(null)
const { fabStyle, dragging: fabDragging, hasCustomPos: hasFabCustomPos, onPointerDown: onFabPointerDown, resetPosition: resetFabPos } = useChatFabDrag(fabRef, () => store.toggle())

/** 表格/记录类页面默认把悬浮球放左下：右下角是操作列与分页按钮的高频误触区 */
const route = useRoute()
const fabSafeZone = computed(() => route.path.startsWith('/records'))

const draft = ref('')
const inputRef = ref<HTMLTextAreaElement | null>(null)
const sending = ref(false)
const sessionVisible = ref(false)
const scrollRef = ref<HTMLElement | null>(null)

const quickQuestions = [
  '现在能买吗？',
  '我持有的话要不要减？',
  '跌破多少该走？',
  '这波量能怎么样？',
]

/** 滚动到底部 */
function scrollToBottom() {
  nextTick(() => {
    const el = scrollRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

/** 分享时带上该回答对应的提问：向前找最近一条用户消息 */
function previousQuestion(index: number): string | undefined {
  for (let i = index - 1; i >= 0; i--) {
    const item = store.messages[i]
    if (item?.role === 'user') return item.content
  }
  return undefined
}

/**
 * textarea 随内容长高（1~5 行）
 * 先置 auto 再读 scrollHeight，读数才准；不足一行时兜底到最小高度，避免出现滚动条
 */
function autoGrow() {
  const el = inputRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(Math.max(el.scrollHeight, 38), 110)}px`
  el.style.overflowY = el.scrollHeight > 110 ? 'auto' : 'hidden'
}

/** 程序化改写 draft（如点快捷问题）不会触发 input 事件，这里补一次高度重算 */
watch(draft, () => nextTick(autoGrow))

async function onSend() {
  const text = draft.value.trim()
  if (!text || store.streaming) return
  draft.value = ''
  sending.value = true
  scrollToBottom()
  try {
    // 意图路由与做T 分流已在后端编排服务完成，这里只负责发消息
    await store.send(text)
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

function sendText(text: string) {
  if (store.streaming) return
  draft.value = text
  void onSend()
}

async function onNewSession() {
  sessionVisible.value = false
  try {
    await store.createNew()
  } catch (e: any) {
    ElMessage.error(e?.message || '新建会话失败')
  }
}

async function onSelectSession(uuid: string) {
  sessionVisible.value = false
  await store.selectConversation(uuid)
}

async function onDeleteSession(uuid: string) {
  try {
    await ElMessageBox.confirm('删除后这个对话就不显示了，确定吗？', '删除对话', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
    await store.removeConversation(uuid)
  } catch {
    /* 用户取消 */
  }
}

/** 消息变化（含流式增量）自动滚到底 */
watch(
  () => {
    const list = store.messages
    const last = list[list.length - 1]
    return `${list.length}-${last?.content?.length ?? 0}`
  },
  () => scrollToBottom(),
)

watch(
  () => store.visible,
  (v) => {
    if (v) scrollToBottom()
    else sessionVisible.value = false
  },
)

onMounted(() => {
  // 初始化输入框高度，避免首屏按浏览器默认行高撑出多余的滚动条
  nextTick(autoGrow)
})
</script>

<style scoped>
/* ---------- 悬浮球 ---------- */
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
}
.chat-fab:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 26px rgba(47, 107, 255, 0.44);
}
/* 拖动中：禁用 hover 位移与文字选中，抓取手势更明确 */
.chat-fab {
  touch-action: none;
  user-select: none;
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
/* 记录类页面默认落左下，避开表格右侧操作列/分页按钮 */
.chat-fab--safe {
  left: 24px;
  right: auto;
}
/* 窄屏统一贴左下，保证不遮挡表格右侧操作列 */
@media (max-width: 1023px) {
  .chat-fab {
    left: 12px;
    right: auto;
    bottom: 20px;
  }
}

/* ---------- 面板 ---------- */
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
  /* 标题栏是拖动手柄：抓取手势 + 禁止选中文字 */
  cursor: move;
  touch-action: none;
  user-select: none;
}
.chat-panel.is-dragging {
  transition: none;
}
.chat-panel.is-dragging .chat-panel__head {
  cursor: grabbing;
}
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

/* ---------- 消息区 ---------- */
.chat-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  background: #fff;
}
.chat-body::-webkit-scrollbar {
  width: 6px;
}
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
.chat-chip {
  font-size: 12px !important;
}

/* ---------- 输入区 ---------- */
.chat-foot {
  border-top: 1px solid #f0f3f8;
  padding: 8px 12px 10px;
  flex-shrink: 0;
  background: #fff;
}
.chat-foot__input {
  width: 100%;
  min-height: 38px;
  max-height: 110px;
  resize: none;
  border: 1px solid #e4e9f2;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  line-height: 1.6;
  color: #2b3244;
  outline: none;
  font-family: inherit;
  overflow-y: hidden;
  transition: border-color 0.15s;
  /* 内容过长时可滚动，但不显示滚动条，免得输入框看着脏 */
  scrollbar-width: none;
}
.chat-foot__input::-webkit-scrollbar {
  display: none;
}
.chat-foot__input:focus {
  border-color: #9dbdff;
}
.chat-foot__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
}
.chat-foot__hint {
  font-size: 11px;
  color: #b9bfca;
}

/* ---------- 历史会话 ---------- */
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
  padding: 8px 30px 8px 10px;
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
.chat-sessions__sub {
  font-size: 11px;
  color: #a6aebd;
  margin-top: 2px;
}
.chat-sessions__del {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  color: #c0c6d1;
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

/* ---------- 通用确认卡片 ---------- */
.chat-generic-confirm {
  margin: 8px 12px;
  padding: 10px 12px;
  border: 1px solid #f3d19e;
  border-radius: 10px;
  background: #fdf6ec;
  flex-shrink: 0;
}
.chat-generic-confirm__title {
  font-size: 13px;
  font-weight: 600;
  color: #b88230;
  margin-bottom: 6px;
}
.chat-generic-confirm__body {
  margin: 0 0 8px;
  max-height: 160px;
  overflow: auto;
  font-size: 11px;
  line-height: 1.6;
  color: #7a5b24;
  white-space: pre-wrap;
  word-break: break-word;
}
.chat-generic-confirm__actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

/* ---------- 动画 ---------- */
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

/* ---------- 窄屏（<1024）：贴边，不允许拖动 ---------- */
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

/* ---------- 手机铺满 ---------- */
@media (max-width: 768px) {
  .chat-panel {
    right: 0;
    bottom: 0;
    width: 100vw;
    height: 100vh;
    max-height: 100vh;
    border-radius: 0;
    border: none;
  }
  /* 窄屏位置已在 <1024 断点统一到左下，这里不再覆盖 right/bottom */
}
</style>
