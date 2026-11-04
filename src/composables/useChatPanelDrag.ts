/**
 * 聊天面板拖动（标题栏为手柄）
 *
 * 只做「位置」这一件事：视口内夹取、位置记忆、复位、窄屏禁用。
 * 面板宽高由 CSS 控制，这里只按实际矩形夹取，避免拖动时算出屏幕外坐标。
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, type Ref } from 'vue'

const STORAGE_KEY = 'qz-chat-panel-pos-v1'
/** 窄屏断点：<1024 退化为贴边/全屏，不允许拖动 */
const NARROW_BREAKPOINT = 1024
/** 面板隐藏时 offsetWidth 为 0，用 CSS 默认尺寸兜底 */
const FALLBACK_WIDTH = 392
const FALLBACK_HEIGHT = 580
/** 位移超过该像素才算拖动，避免标题栏轻微抖动被当成拖动 */
const DRAG_THRESHOLD = 3

interface PanelPosition {
  x: number
  y: number
}

function getPanelSize(el: HTMLElement | null): { width: number; height: number } {
  return {
    width: el?.offsetWidth || FALLBACK_WIDTH,
    height: el?.offsetHeight || FALLBACK_HEIGHT,
  }
}

export function useChatPanelDrag(panelRef: Ref<HTMLElement | null>) {
  const dragging = ref(false)
  const isNarrow = ref(typeof window !== 'undefined' && window.innerWidth < NARROW_BREAKPOINT)
  /** 自定义位置（left/top）；null 表示沿用 CSS 默认 right/bottom */
  const pos = reactive<{ x: number | null; y: number | null }>({ x: null, y: null })

  let startRect = { ox: 0, oy: 0, px: 0, py: 0 }
  let moved = false
  let prevUserSelect = ''
  let prevCursor = ''

  const hasCustomPos = computed(() => !isNarrow.value && pos.x != null && pos.y != null)

  const panelStyle = computed(() => {
    if (!hasCustomPos.value) return undefined
    return {
      left: `${pos.x}px`,
      top: `${pos.y}px`,
      right: 'auto',
      bottom: 'auto',
    }
  })

  /** 夹取到视口内：整块面板都不能越界 */
  function clampPosition(x: number, y: number): PanelPosition {
    const { width, height } = getPanelSize(panelRef.value)
    return {
      x: Math.min(Math.max(x, 0), Math.max(window.innerWidth - width, 0)),
      y: Math.min(Math.max(y, 0), Math.max(window.innerHeight - height, 0)),
    }
  }

  function applyPosition(x: number, y: number): void {
    const next = clampPosition(x, y)
    pos.x = next.x
    pos.y = next.y
  }

  function persistPosition(): void {
    if (pos.x == null || pos.y == null) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ x: pos.x, y: pos.y }))
    } catch {
      /* 隐私模式等写入失败时忽略，不影响拖动 */
    }
  }

  function restorePosition(): void {
    if (isNarrow.value) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as Partial<PanelPosition>
      if (typeof saved.x !== 'number' || typeof saved.y !== 'number') return
      applyPosition(saved.x, saved.y)
    } catch {
      /* 脏数据直接忽略，回到默认位置 */
    }
  }

  /** 复位到 CSS 默认位置并清掉记忆 */
  function resetPosition(): void {
    pos.x = null
    pos.y = null
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* 忽略 */
    }
  }

  /** 视口变化后重新夹取（从窄屏回到宽屏时也要保证不越界） */
  function reclampPosition(): void {
    if (isNarrow.value || pos.x == null || pos.y == null) return
    applyPosition(pos.x, pos.y)
  }

  function setBodyDragState(on: boolean): void {
    if (on) {
      prevUserSelect = document.body.style.userSelect
      prevCursor = document.body.style.cursor
      document.body.style.userSelect = 'none'
      document.body.style.cursor = 'move'
      return
    }
    document.body.style.userSelect = prevUserSelect
    document.body.style.cursor = prevCursor
  }

  function detachListeners(): void {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
  }

  function onPointerDown(e: PointerEvent): void {
    // 窄屏不拖动；仅响应左键/触摸；标题栏按钮与输入框不触发拖动
    if (isNarrow.value || e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, input, textarea')) return
    const el = panelRef.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    startRect = { ox: rect.left, oy: rect.top, px: e.clientX, py: e.clientY }
    moved = false
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
  }

  function onPointerMove(e: PointerEvent): void {
    const dx = e.clientX - startRect.px
    const dy = e.clientY - startRect.py
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (!moved) {
      moved = true
      dragging.value = true
      setBodyDragState(true)
    }
    applyPosition(startRect.ox + dx, startRect.oy + dy)
  }

  function finishDrag(commit: boolean): void {
    detachListeners()
    if (dragging.value) {
      dragging.value = false
      setBodyDragState(false)
    }
    if (commit && moved) persistPosition()
    moved = false
  }

  function onPointerUp(): void {
    finishDrag(true)
  }

  function onPointerCancel(): void {
    finishDrag(false)
  }

  function onResize(): void {
    const narrow = window.innerWidth < NARROW_BREAKPOINT
    if (narrow === isNarrow.value) {
      reclampPosition()
      return
    }
    isNarrow.value = narrow
    if (!narrow) reclampPosition()
  }

  onMounted(() => {
    restorePosition()
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    detachListeners()
    window.removeEventListener('resize', onResize)
    if (dragging.value) setBodyDragState(false)
  })

  return {
    panelStyle,
    dragging,
    isNarrow,
    hasCustomPos,
    startDrag: onPointerDown,
    resetPosition,
    reclampPosition,
  }
}
