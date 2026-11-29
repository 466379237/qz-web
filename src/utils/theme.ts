/**
 * 主题色应用工具
 *
 * 只负责把 CSS 变量写到 :root 与 localStorage，不依赖 Pinia，
 * 以便 main.ts 在挂载应用前同步调用（首屏/登录页防闪烁）。
 */
import {
  THEME_STORAGE_KEY,
  getThemePreset,
  resolveThemeKey,
  type ThemeKey,
} from '@/constants/theme'

/** 逐项覆盖 :root 上的 CSS 变量（内联样式优先级高于 main.css 的 :root 规则） */
export function applyThemeVars(vars: Record<string, string>) {
  const root = document.documentElement
  Object.entries(vars).forEach(([name, value]) => {
    root.style.setProperty(name, value)
  })
}

/** 按主题 key 应用颜色，返回实际生效的 key（非法 key 回退默认） */
export function applyThemeByKey(key: unknown): ThemeKey {
  const themeKey = resolveThemeKey(key)
  applyThemeVars(getThemePreset(themeKey).vars)
  return themeKey
}

/** 读取本地缓存的主题 key（读写异常静默：隐私模式不影响页面） */
export function readCachedThemeKey(): ThemeKey {
  try {
    return resolveThemeKey(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return resolveThemeKey(null)
  }
}

/** 写入本地缓存的主题 key（失败静默，仅失去首屏防闪烁） */
export function writeCachedThemeKey(key: ThemeKey) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, key)
  } catch {
    /* ignore */
  }
}
