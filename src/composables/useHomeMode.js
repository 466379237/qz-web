/*
 * 首页模式状态（交易日 / 周复盘 / 月复盘 / 外盘）
 * 持久化到 localStorage（home_mode）；无历史记录时按当天是否为交易日自动落默认：
 * 交易日 → trading，非交易日 → weekly。
 */
import { ref } from 'vue'
import { HOME_MODES, normalizeHomeMode } from '@/constants/homeConfig'
import { isWorkingDay } from '@/utils/holidays'

const HOME_MODE_STORAGE_KEY = 'home_mode'

/** 无历史记录时的默认模式：交易日 → trading，非交易日 → weekly */
function defaultMode() {
  try {
    const stored = localStorage.getItem(HOME_MODE_STORAGE_KEY)
    if (stored) return normalizeHomeMode(stored)
  } catch {
    // localStorage 不可用时按交易日自动判断
  }
  const today = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const dateStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  return isWorkingDay(dateStr) ? 'trading' : 'weekly'
}

/** 模式状态（模块级单例，首页多个区块共用同一份） */
const mode = ref(defaultMode())

export function useHomeMode() {
  /** 当前模式 */
  const currentMode = mode

  /** 切换模式并持久化 */
  function setMode(next) {
    mode.value = normalizeHomeMode(next)
    try {
      localStorage.setItem(HOME_MODE_STORAGE_KEY, mode.value)
    } catch {
      // 持久化失败不影响本次会话内的模式切换
    }
  }

  return { currentMode, setMode, modes: HOME_MODES }
}
