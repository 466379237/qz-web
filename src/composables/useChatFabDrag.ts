/**
 * 聊天悬浮球拖动 + 位置记忆
 *
 * 与 useChatPanelDrag 同一套口径：视口内夹取、localStorage 记忆、复位、窄屏不拖动。
 * 为什么单独抽：悬浮球曾在表格右下角默认位置遮挡操作列，
 * 需要「记住用户拖走后的位置」并支持复位，否则每次刷新都会回到会误触的位置。
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, type Ref } from 'vue'

const STORAGE_KEY = 'qz-chat-fab-pos-v1'
/** 窄屏断点：<1024 不拖动，由 CSS 固定到左侧安全区 */
const NARROW_BREAKPOINT = 1024
/** 隐藏/未渲染时兜底尺寸（与 CSS 54px 一致） */
const FALLBACK_SIZE = 54
/** 位移超过该像素才判定为拖动，否则视为点击 */
const DRAG_THRESHOLD = 3

interface FabPosition {
  x: number
  y: number
}

export function useChatFabDrag(fabRef: Ref<HTMLElement | null>, onTap: () => void) {
  const dragging = ref(false)
  const isNarrow = ref(typeof window !== 'undefined' && window.innerWidth < NARROW_BREAKPOINT)
  /** 自定义位置（left/top）；null 表示沿用 CSS 默认位置 */
  const pos = reactive<{ x: number | null; y: number | null }>({ x: null, y: null })

  let start = { px: 0, py: 0, ox: 0, oy: 0 }
  let moved = false

  const hasCustomPos = computed(() => !isNarrow.value && pos.x != null && pos.y != null)

  const fabStyle = computed(() => {
    if (!hasCustomPos.value) return undefined
    return {
      left: `${pos.x}px`,
      top: `${pos.y}px`,
      right: 'auto',
      bottom: 'auto',
    }
  })

  function clamp(x: number, y: number): FabPosition {
    const width = fabRef.value?.offsetWidth || FALLBACK_SIZE
    const height = fabRef.value?.offsetHeight || FALLBACK_SIZE
    return {
      x: Math.min(Math.max(x, 0), Math.max(window.innerWidth - width, 0)),
      y: Math.min(Math.max(y, 0), Math.max(window.innerHeight - height, 0)),
    }
  }

  function persist(): void {
    if (pos.x == null || pos.y == null) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ x: pos.x, y: pos.y }))
    } catch {
      /* 隐私模式写入失败时忽略 */
    }
  }

  function restore(): void {
    if (isNarrow.value) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as Partial<FabPosition>
      if (typeof saved.x !== 'number' || typeof saved.y !== 'number') return
      const next = clamp(saved.x, saved.y)
      pos.x = next.x
      pos.y = next.y
    } catch {
      /* 脏数据忽略，回到默认位置 */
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

  function reclamp(): void {
    if (pos.x == null || pos.y == null || isNarrow.value) return
    const next = clamp(pos.x, pos.y)
    pos.x = next.x
    pos.y = next.y
  }

  function detach(): void {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
  }

  function onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return
    // 窄屏固定贴边、不允许拖动，但仍要保留「点击打开」能力
    if (isNarrow.value) {
      const onUp = () => {
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
        onTap()
      }
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
      return
    }
    const el = fabRef.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    start = { px: e.clientX, py: e.clientY, ox: rect.left, oy: rect.top }
    moved = false
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
  }

  function onPointerMove(e: PointerEvent): void {
    const dx = e.clientX - start.px
    const dy = e.clientY - start.py
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    moved = true
    dragging.value = true
    const next = clamp(start.ox + dx, start.oy + dy)
    pos.x = next.x
    pos.y = next.y
  }

  function finish(commit: boolean): void {
    detach()
    dragging.value = false
    if (commit && moved) persist()
    const tapped = !moved
    moved = false
    // 未拖动 = 原地点击，保持原有开合行为
    if (tapped && commit) onTap()
  }

  function onPointerUp(): void {
    finish(true)
  }

  function onPointerCancel(): void {
    finish(false)
  }

  function onResize(): void {
    const narrow = window.innerWidth < NARROW_BREAKPOINT
    if (narrow === isNarrow.value) {
      reclamp()
      return
    }
    isNarrow.value = narrow
    if (narrow) {
      // 窄屏回到 CSS 安全位置，但保留 localStorage 里的桌面位置
      pos.x = null
      pos.y = null
      return
    }
    restore()
  }

  onMounted(() => {
    restore()
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    detach()
    window.removeEventListener('resize', onResize)
  })

  return {
    fabStyle,
    dragging,
    hasCustomPos,
    onPointerDown,
    resetPosition,
  }
}
