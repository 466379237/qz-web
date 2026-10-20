import type { Directive } from 'vue'
import { track } from '@/utils/track'

interface TrackOptions {
  /** 目标标识，如 home_weekly_card / review_submit */
  target: string
  /** 附加属性，只放 id 与枚举 */
  props?: Record<string, string | number | boolean | null | undefined>
}

/**
 * v-track：点击埋点
 * <el-button v-track="{ target: 'review_submit', props: { step: 'individual' } }">完成</el-button>
 */
export const vTrack: Directive<HTMLElement, TrackOptions> = {
  mounted(el, binding) {
    const handler = () => {
      track('click', binding.value?.props ?? {}, { target: binding.value?.target })
    }
    ;(el as any).__trackClick = handler
    el.addEventListener('click', handler, { passive: true })
  },
  unmounted(el) {
    const handler = (el as any).__trackClick
    if (handler) el.removeEventListener('click', handler)
  },
}

/**
 * v-track-expose：曝光埋点（元素露出 30% 且持续 1 秒才算看见）
 * 单靠 PV 会误判「进了首页 = 看了这张卡」，曝光才能算准 CTR。
 * <div v-track-expose="{ target: 'home_weekly_card' }">…</div>
 */
export const vTrackExpose: Directive<HTMLElement, TrackOptions> = {
  mounted(el, binding) {
    if (typeof IntersectionObserver === 'undefined') return

    let timer: ReturnType<typeof setTimeout> | null = null
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (timer) return
          timer = setTimeout(() => {
            timer = null
            ;(el as any).__trackTimer = null
            track('expose', binding.value?.props ?? {}, { target: binding.value?.target })
          }, 1000)
          ;(el as any).__trackTimer = timer
        } else if (timer) {
          // 露一下又划走的不算曝光
          clearTimeout(timer)
          timer = null
          ;(el as any).__trackTimer = null
        }
      },
      { threshold: 0.3 },
    )
    io.observe(el)
    ;(el as any).__trackIO = io
  },
  unmounted(el) {
    const io = (el as any).__trackIO as IntersectionObserver | undefined
    io?.disconnect()
    const timer = (el as any).__trackTimer as ReturnType<typeof setTimeout> | null
    if (timer) clearTimeout(timer)
  },
}
