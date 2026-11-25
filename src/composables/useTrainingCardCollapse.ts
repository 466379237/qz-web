/**
 * 训练页卡片折叠状态
 *
 * 纯 UI 偏好，只落 localStorage，不进 store、不上后端。
 * 为什么需要：用户收起不关注的卡片后，刷新页面或切换训练会话仍应保持上次视角，
 * 否则每次进页都要重新收一遍；共享 store 又太重，localStorage 足够。
 *
 * 模块级单例：训练页所有 TrainingCard 共用同一份 reactive 状态，
 * 避免各卡片各持一份副本导致写盘互相覆盖。
 */
import { effectScope, reactive, watch } from 'vue'

/** 可折叠卡片 key，新增卡片时在这里登记并补默认值 */
export type TrainingCardKey = 'history' | 'kline' | 'dayGrid' | 'orderList' | 'stats'

/** 存储键：与页面约定保持一致 */
const STORAGE_KEY = 'training-card-collapse'

/** 默认全部展开（false 表示未收起），与改造前的页面状态一致 */
const DEFAULTS: Record<TrainingCardKey, boolean> = {
  history: false,
  kline: false,
  dayGrid: false,
  orderList: false,
  stats: false,
}

/**
 * 读取并校正本地折叠状态
 * 逐字段校验类型，避免旧版本残留值或手动改坏的数据让卡片状态异常
 */
function readCollapsed(): Record<TrainingCardKey, boolean> {
  const state = { ...DEFAULTS }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return state
    const parsed = JSON.parse(raw)
    ;(Object.keys(DEFAULTS) as TrainingCardKey[]).forEach((key) => {
      if (typeof parsed?.[key] === 'boolean') state[key] = parsed[key]
    })
  } catch {
    // 解析失败（隐私模式 / 被手动改坏）时静默回退默认值，不阻断页面
  }
  return state
}

/** 写入 localStorage（失败静默：隐私模式下配额或权限异常不影响页面） */
function persistCollapsed(value: Record<TrainingCardKey, boolean>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

/** 模块级共享实例（懒初始化，避免每次调用都读写 localStorage） */
let sharedCollapsed: Record<TrainingCardKey, boolean> | null = null

export function useTrainingCardCollapse() {
  if (!sharedCollapsed) {
    sharedCollapsed = reactive(readCollapsed())
    // 放进脱离组件的作用域：否则 watcher 会随首个调用组件的卸载而销毁，
    // 单例却还在，离开训练页再回来就静默不再写盘
    effectScope(true).run(() => {
      watch(sharedCollapsed as Record<TrainingCardKey, boolean>, (val) => persistCollapsed(val), {
        deep: true,
      })
    })
  }
  return { collapsed: sharedCollapsed }
}
