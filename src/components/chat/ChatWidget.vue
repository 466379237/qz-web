<template>
  <!-- 悬浮气泡（按住可拖动，原地点击才打开面板） -->
  <div
    ref="fabRef"
    v-show="!store.visible"
    class="chat-fab"
    :class="{ 'is-dragging': fabDragging }"
    :style="fabStyle"
    @pointerdown="onFabPointerDown"
  >
    <el-icon :size="22"><ChatDotRound /></el-icon>
    <span class="chat-fab__label">问 AI</span>
  </div>

  <!-- 聊天面板 -->
  <transition name="chat-pop">
    <section v-show="store.visible" class="chat-panel">
      <!-- 标题栏 -->
      <header class="chat-panel__head">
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
          <el-tooltip content="关闭" placement="bottom">
            <el-button link size="small" @click="store.close()">
              <el-icon><Close /></el-icon>
            </el-button>
          </el-tooltip>
        </div>
      </header>

      <!-- 标的绑定栏 -->
      <div class="chat-stock">
        <template v-if="store.boundStock">
          <span class="chat-stock__chip">
            {{ store.boundStock.name }}
            <em v-if="stockQuote">{{ stockQuote.price }}（{{ stockQuote.changePct > 0 ? '+' : '' }}{{ stockQuote.changePct }}%）</em>
            <button class="chat-stock__x" title="取消绑定" @click="unbindStock">×</button>
          </span>
        </template>
        <template v-else>
          <el-input
            v-model="stockInput"
            size="small"
            placeholder="绑定一只股票（代码或名称），也可以直接问"
            clearable
            :disabled="store.streaming"
            @keyup.enter="onBindStock"
          >
            <template #append>
              <el-button size="small" :loading="binding" @click="onBindStock">绑定</el-button>
            </template>
          </el-input>
        </template>
      </div>

      <!-- 消息区 -->
      <div ref="scrollRef" class="chat-body">
        <div v-if="store.loading" class="chat-body__tip">加载中…</div>

        <template v-else>
          <div v-if="!store.messages.length" class="chat-empty">
            <div class="chat-empty__title">想聊点什么？</div>
            <div class="chat-empty__desc">
              绑定股票后，我会带上实时行情、量能、板块热度和你的持仓成本一起看。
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

          <ChatMessageItem v-for="m in store.messages" :key="m.uuid" :message="m" />
        </template>
      </div>

      <!-- 输入区 -->
      <footer class="chat-foot">
        <textarea
          ref="inputRef"
          v-model="draft"
          class="chat-foot__input"
          rows="1"
          placeholder="问问这只股票能不能买…（Enter 发送）"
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
              {{ c.stockName || '未绑定' }} · {{ c.messageCount }} 条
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
import { ref, computed, reactive, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ChatDotRound, Files, Plus, Close, Delete } from '@element-plus/icons-vue'
import { useChatStore } from '@/stores/chat'
import { previewStock } from '@/api/chat'
import ChatMessageItem from './ChatMessageItem.vue'

const store = useChatStore()

/* ---------- 悬浮球拖动 ---------- */
/** 位移超过该像素才判定为拖动，否则视为点击打开面板 */
const FAB_DRAG_THRESHOLD = 3

const fabRef = ref<HTMLElement | null>(null)
const fabDragging = ref(false)
/** 拖动后的位置（left/top），null 表示使用默认 right/bottom 定位 */
const fabPos = reactive<{ x: number | null; y: number | null }>({ x: null, y: null })
/** 拖动起始快照：指针起点 + 气泡原始位置 */
let fabDragStart = { px: 0, py: 0, ox: 0, oy: 0 }
/** 本次按压是否发生了真实拖动（区分点击） */
let fabMoved = false

const fabStyle = computed(() =>
  fabPos.x == null || fabPos.y == null
    ? undefined
    : { left: `${fabPos.x}px`, top: `${fabPos.y}px`, right: 'auto', bottom: 'auto' },
)

/** 限制气泡不被拖出视口 */
function clampFabPos(x: number, y: number) {
  const w = fabRef.value?.offsetWidth ?? 54
  const h = fabRef.value?.offsetHeight ?? 54
  return {
    x: Math.min(Math.max(x, 0), window.innerWidth - w),
    y: Math.min(Math.max(y, 0), window.innerHeight - h),
  }
}

function onFabPointerDown(e: PointerEvent) {
  // 仅响应鼠标左键 / 触摸 / 笔，排除右键
  if (e.button !== 0) return
  const el = fabRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  fabDragStart = { px: e.clientX, py: e.clientY, ox: rect.left, oy: rect.top }
  fabMoved = false
  // 按下即切到 left/top 定位，保证拖动过程中坐标系一致
  fabPos.x = rect.left
  fabPos.y = rect.top
  window.addEventListener('pointermove', onFabPointerMove)
  window.addEventListener('pointerup', onFabPointerUp)
}

function onFabPointerMove(e: PointerEvent) {
  const dx = e.clientX - fabDragStart.px
  const dy = e.clientY - fabDragStart.py
  // 位移过小不处理，避免轻微抖动误判为拖动
  if (!fabMoved && Math.hypot(dx, dy) < FAB_DRAG_THRESHOLD) return
  fabMoved = true
  fabDragging.value = true
  const p = clampFabPos(fabDragStart.ox + dx, fabDragStart.oy + dy)
  fabPos.x = p.x
  fabPos.y = p.y
}

function onFabPointerUp() {
  window.removeEventListener('pointermove', onFabPointerMove)
  window.removeEventListener('pointerup', onFabPointerUp)
  fabDragging.value = false
  // 未拖动 = 原地点击，保持原有开合行为
  if (!fabMoved) store.toggle()
}

onUnmounted(() => {
  window.removeEventListener('pointermove', onFabPointerMove)
  window.removeEventListener('pointerup', onFabPointerUp)
})

const draft = ref('')
const stockInput = ref('')
const inputRef = ref<HTMLTextAreaElement | null>(null)
const binding = ref(false)
const sending = ref(false)
const sessionVisible = ref(false)
const scrollRef = ref<HTMLElement | null>(null)
/** 绑定标的后拿到的实时行情（仅用于顶部展示，判断逻辑在后端） */
const stockQuote = ref<{ price: number; changePct: number } | null>(null)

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

/** 绑定标的：先预览解析，确认存在再绑到会话上 */
async function onBindStock() {
  const kw = stockInput.value.trim()
  if (!kw) return
  binding.value = true
  try {
    const res = await previewStock(kw)
    if (res.code !== 0 || !res.data?.found) {
      ElMessage.warning(`没找到「${kw}」，换个代码或名称试试`)
      return
    }
    const d = res.data
    await store.bindStock({ code: d.code!, name: d.name! })
    stockQuote.value =
      d.price != null ? { price: d.price, changePct: d.changePct ?? 0 } : null
    stockInput.value = ''
    ElMessage.success(
      d.holding ? `已绑定 ${d.name}（当前持有 ${d.quantity} 股）` : `已绑定 ${d.name}`,
    )
  } catch (e: any) {
    ElMessage.error(e?.message || '绑定失败')
  } finally {
    binding.value = false
  }
}

async function unbindStock() {
  await store.bindStock(null)
  stockQuote.value = null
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
  stockQuote.value = null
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

/** 切会话时同步顶部行情展示 */
watch(
  () => store.boundStock,
  async (stock) => {
    if (!stock) {
      stockQuote.value = null
      return
    }
    if (stockQuote.value) return
    try {
      const res = await previewStock(stock.code)
      const d = res.data
      if (d?.found && d.price != null) {
        stockQuote.value = { price: d.price, changePct: d.changePct ?? 0 }
      }
    } catch {
      /* 行情取不到不影响聊天 */
    }
  },
  { immediate: true },
)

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

/* ---------- 标的栏 ---------- */
.chat-stock {
  padding: 8px 12px;
  border-bottom: 1px solid #f5f7fb;
  flex-shrink: 0;
}
.chat-stock__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px 3px 10px;
  background: #eef3ff;
  border: 1px solid #d9e5ff;
  border-radius: 14px;
  font-size: 12px;
  color: #2f6bff;
  max-width: 100%;
}
.chat-stock__chip em {
  font-style: normal;
  color: #5a7fd6;
  font-size: 11px;
}
.chat-stock__x {
  border: none;
  background: transparent;
  color: #8aa6e6;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  padding: 0 2px;
}
.chat-stock__x:hover {
  color: #d9534f;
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

/* ---------- 窄屏铺满 ---------- */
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
  .chat-fab {
    right: 16px;
    bottom: 20px;
  }
}
</style>
