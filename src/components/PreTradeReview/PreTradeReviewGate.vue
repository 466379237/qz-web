<!--
 * 交易前复习遮罩
 * 挂载在 AppLayout（受保护路由）：刷新 / 直接访问内页 / 复用 token 都会走同一套服务端判定。
 * 交互硬约束：不可 ESC、不可点遮罩关闭；内容一次只显示一条，必须逐条点「知道了」，
 * 全部点完才出现最终出口「我已复习，进入系统」，避免一键划过。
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
            <span v-if="totalCount">第 {{ currentIndex + 1 }} / {{ totalCount }} 条</span>
          </p>
        </header>

        <!-- tabindex=0 让键盘可直接滚动内容；滚动只发生在卡片内部 -->
        <div ref="contentRef" class="ptr-gate__body" tabindex="0" @scroll="handleScroll">
          <PreTradeReviewContent :item="currentItem" />
        </div>

        <footer class="ptr-gate__footer">
          <p v-if="submitError" class="ptr-gate__error" role="alert">{{ submitError }}</p>
          <p v-else-if="needScroll && !atBottom" class="ptr-gate__hint">
            请滚动到内容底部后再{{ isLast ? '确认' : '继续' }}
          </p>
          <el-button
            class="ptr-gate__button"
            type="primary"
            size="large"
            :loading="submitting"
            :disabled="!canProceed || submitting"
            @click="handleAction"
          >{{ isLast ? '我已复习，进入系统' : '知道了' }}</el-button>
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
import type { PreTradeReviewContentItem } from '@/types/preTradeReview'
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
/** 内容是否超过一屏：超过时必须滚到底才能推进 */
const needScroll = ref(false)
const atBottom = ref(true)
const canProceed = computed(() => !needScroll.value || atBottom.value)

/** 逐条复习：惨案教训在前、交易规则在后，各自按 sortOrder 升序（后端已排序，这里兜底） */
const orderedItems = computed<PreTradeReviewContentItem[]>(() => {
  const byOrder = (list: PreTradeReviewContentItem[]) => [...list].sort((a, b) => a.sortOrder - b.sortOrder)
  return [
    ...byOrder(items.value.filter((item) => item.category === 'LESSON')),
    ...byOrder(items.value.filter((item) => item.category === 'RULE')),
  ]
})
const totalCount = computed(() => orderedItems.value.length)
const currentIndex = ref(0)
const currentItem = computed(() => orderedItems.value[currentIndex.value] ?? null)
/** 没有内容时不需要逐条确认，直接走最终确认 */
const isLast = computed(() => currentIndex.value >= totalCount.value - 1)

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

/** 切到下一条：复位滚动位置并重新判定是否需要滚到底 */
async function goToStep(index: number) {
  currentIndex.value = index
  await nextTick()
  if (contentRef.value) contentRef.value.scrollTop = 0
  measure()
}

function teardown() {
  window.removeEventListener('resize', measure)
  document.removeEventListener('keydown', handleKeydown, true)
}

watch(
  visible,
  async (value) => {
    if (value) {
      // 每次打开都从第一条开始，避免上次进度残留
      currentIndex.value = 0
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

// 内容版本/时段变化（管理员改内容或跨到下午）：重新从第一条开始复习
watch(
  () => `${tradeDate.value}:${store.session}:${contentVersion.value}`,
  async () => {
    if (!visible.value) return
    await goToStep(0)
  },
)

/** 「知道了」逐条推进；全部点完后才允许最终提交关闭遮罩 */
async function handleAction() {
  if (submitting.value || !canProceed.value) return
  if (!isLast.value) {
    await goToStep(currentIndex.value + 1)
    return
  }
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
