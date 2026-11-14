<!--
 * 交易前复习遮罩
 * 挂载在 AppLayout（受保护路由）：刷新 / 直接访问内页 / 复用 token 都会走同一套服务端判定。
 * 交互硬约束：不可 ESC、不可点遮罩关闭，只有「我已复习，进入系统」一个出口；
 * 长内容必须滚动到底才能确认，避免一键划过。
-->
<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="ptr-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ptr-gate-title"
    >
      <section ref="cardRef" class="ptr-gate__card">
        <header class="ptr-gate__header">
          <div class="ptr-gate__title-row">
            <h2 id="ptr-gate-title" class="ptr-gate__title">交易前复习</h2>
            <span class="ptr-gate__badge">不可跳过</span>
          </div>
          <p class="ptr-gate__meta">
            <span>交易日 {{ tradeDate }}</span>
            <span>{{ sessionLabel }}</span>
            <span>内容版本 v{{ contentVersion }}</span>
          </p>
        </header>

        <!-- tabindex=0 让键盘可直接滚动内容；滚动只发生在卡片内部 -->
        <div ref="contentRef" class="ptr-gate__body" tabindex="0" @scroll="handleScroll">
          <PreTradeReviewContent :items="items" />
        </div>

        <footer class="ptr-gate__footer">
          <p v-if="submitError" class="ptr-gate__error" role="alert">{{ submitError }}</p>
          <p v-else-if="needScroll && !atBottom" class="ptr-gate__hint">请滚动到内容底部后再确认</p>
          <el-button
            class="ptr-gate__button"
            type="primary"
            size="large"
            :loading="submitting"
            :disabled="!canConfirm || submitting"
            @click="handleConfirm"
          >我已复习，进入系统</el-button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
defineOptions({ name: 'PreTradeReviewGate' })

import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { usePreTradeReviewStore } from '@/stores/preTradeReview'
import { useTradingSessionGuard } from '@/composables/useTradingSessionGuard'
import PreTradeReviewContent from './PreTradeReviewContent.vue'

const store = usePreTradeReviewStore()
const { confirm } = useTradingSessionGuard()

const visible = computed(() => store.visible)
const items = computed(() => store.items)
const tradeDate = computed(() => store.tradeDate)
const contentVersion = computed(() => store.contentVersion)
const submitting = computed(() => store.submitting)
const submitError = computed(() => store.submitError)
const sessionLabel = computed(() => (store.session === 'AM' ? '上午时段' : '下午时段'))

const cardRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
/** 内容是否超过一屏：超过时必须滚到底才能点确认 */
const needScroll = ref(false)
const atBottom = ref(true)
const canConfirm = computed(() => !needScroll.value || atBottom.value)

/* ---------------- 滚动锁：遮罩打开时冻结底层页面的滚动 ---------------- */
let bodyOverflow = ''
let mainOverflow = ''
let mainEl: HTMLElement | null = null

function lockScroll() {
  bodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  // 页面内容滚动在 .el-main 上，只锁 body 仍会穿透
  mainEl = document.querySelector<HTMLElement>('.el-main')
  if (mainEl) {
    mainOverflow = mainEl.style.overflow
    mainEl.style.overflow = 'hidden'
  }
}

function unlockScroll() {
  document.body.style.overflow = bodyOverflow
  if (mainEl) {
    mainEl.style.overflow = mainOverflow
    mainEl = null
  }
}

/* ---------------- 滚动到底判定 ---------------- */
function measure() {
  const el = contentRef.value
  if (!el) return
  needScroll.value = el.scrollHeight > el.clientHeight + 4
  atBottom.value = !needScroll.value || el.scrollTop + el.clientHeight >= el.scrollHeight - 4
}

function handleScroll() {
  const el = contentRef.value
  if (!el) return
  atBottom.value = el.scrollTop + el.clientHeight >= el.scrollHeight - 4
}

/* ---------------- 键盘：拦截 ESC、限制 Tab 在卡片内、避免滚动穿透 ---------------- */
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

function focusables(): HTMLElement[] {
  const root = cardRef.value
  if (!root) return []
  return Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"]'))
}

function handleKeydown(event: KeyboardEvent) {
  if (!visible.value) return
  // 放行浏览器组合键（Ctrl+S 等），不干扰用户的其他操作
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (event.key === 'Tab') {
    const list = focusables()
    if (!list.length) return
    const first = list[0]
    const last = list[list.length - 1]
    const active = document.activeElement as HTMLElement | null
    if (event.shiftKey && (active === first || !active)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
    return
  }
  // 翻页/方向键只允许作用于内容区，其余位置拦截，避免底层页面被键盘滚动
  if (SCROLL_KEYS.has(event.key)) {
    const el = contentRef.value
    if (el && el.contains(event.target as Node)) return
    event.preventDefault()
  }
}

/* ---------------- 打开/关闭 ---------------- */
async function prepare() {
  await nextTick()
  const el = contentRef.value
  if (el) {
    el.scrollTop = 0
    measure()
    el.focus()
  }
  window.addEventListener('resize', measure)
}

function teardown() {
  window.removeEventListener('resize', measure)
  document.removeEventListener('keydown', handleKeydown, true)
}

watch(
  visible,
  async (value) => {
    if (value) {
      lockScroll()
      document.addEventListener('keydown', handleKeydown, true)
      await prepare()
    } else {
      teardown()
      unlockScroll()
    }
  },
  { immediate: true },
)

// 内容版本/时段变化（管理员改内容或跨到下午）：重新回到顶部并重新判定是否需滚到底
watch(
  () => `${tradeDate.value}:${store.session}:${contentVersion.value}`,
  async () => {
    if (!visible.value) return
    await nextTick()
    if (contentRef.value) contentRef.value.scrollTop = 0
    measure()
  },
)

async function handleConfirm() {
  if (submitting.value || !canConfirm.value) return
  await confirm()
}

onBeforeUnmount(() => {
  teardown()
  unlockScroll()
})
</script>

<style scoped>
.ptr-gate {
  position: fixed;
  inset: 0;
  z-index: var(--z-index-pre-trade-review, 4000);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.55);
}

.ptr-gate__card {
  display: flex;
  flex-direction: column;
  width: min(880px, calc(100vw - 32px));
  max-height: min(82vh, 720px);
  overflow: hidden;
  background: var(--bg-card);
  border-radius: var(--radius-lg);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.24);
}

.ptr-gate__header {
  flex-shrink: 0;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--border-light);
}

.ptr-gate__title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ptr-gate__title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.ptr-gate__badge {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--danger-light);
  color: var(--danger);
  font-size: 11px;
}

.ptr-gate__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-tertiary);
}

.ptr-gate__body {
  flex: 1;
  min-height: 0;
  padding: 12px 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  outline: none;
}

.ptr-gate__footer {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 20px 16px;
  border-top: 1px solid var(--border-light);
  background: var(--bg-card);
}

.ptr-gate__hint,
.ptr-gate__error {
  margin: 0;
  text-align: center;
  font-size: 12px;
}

.ptr-gate__hint {
  color: var(--text-tertiary);
}

.ptr-gate__error {
  color: var(--danger);
}

.ptr-gate__button {
  width: 100%;
}

/* 移动端：卡片铺满全屏，底部按钮吸底，避免小屏上内容区被压扁 */
@media (max-width: 640px) {
  .ptr-gate {
    padding: 0;
  }

  .ptr-gate__card {
    width: 100%;
    height: 100dvh;
    max-height: none;
    border-radius: 0;
  }

  .ptr-gate__body {
    padding: 10px 14px;
  }

  .ptr-gate__footer {
    padding-bottom: calc(12px + env(safe-area-inset-bottom));
  }
}
</style>
