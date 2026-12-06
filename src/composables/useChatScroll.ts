import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/** 距离底部小于该像素时视为“跟随中”，给 Markdown 撑高留出余量 */
const NEAR_BOTTOM_PX = 72

/**
 * 聊天滚动：只有用户贴近底部才跟随流式增量，上翻时保留阅读位置。
 * delta 与消息回填统一合并到 rAF，避免每个 chunk 都触发一次滚动布局。
 */
export function useChatScroll(scrollRef: Ref<HTMLElement | null>, getTrigger: () => string) {
  const showBackToBottom = ref(false)
  let nearBottom = true
  let frame: number | null = null
  let settleFrame: number | null = null

  function cancelFrames() {
    if (frame !== null) cancelAnimationFrame(frame)
    if (settleFrame !== null) cancelAnimationFrame(settleFrame)
    frame = null
    settleFrame = null
  }

  function applyBottom() {
    const el = scrollRef.value
    if (el) el.scrollTop = el.scrollHeight
  }

  function scrollToBottom(force = false) {
    if (!force && !nearBottom) {
      showBackToBottom.value = true
      return
    }
    if (force) {
      nearBottom = true
      showBackToBottom.value = false
    }
    if (frame !== null) return
    frame = requestAnimationFrame(() => {
      frame = null
      applyBottom()
      // Markdown 可能在同帧完成渲染，第二帧再补一次，避免停在半截
      settleFrame = requestAnimationFrame(() => {
        settleFrame = null
        applyBottom()
      })
    })
  }

  function resetScroll() {
    cancelFrames()
    scrollToBottom(true)
  }

  function onScroll() {
    const el = scrollRef.value
    if (!el) return
    nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_PX
    showBackToBottom.value = !nearBottom
    if (!nearBottom) cancelFrames()
  }

  watch(getTrigger, () => scrollToBottom(false), { flush: 'post' })
  onBeforeUnmount(cancelFrames)

  return {
    showBackToBottom,
    onScroll,
    scrollToBottom,
    resetScroll,
  }
}
