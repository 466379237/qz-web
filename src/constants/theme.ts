/**
 * 系统主题色预设
 *
 * 为什么用「预设 + 全量色阶写死」而不是运行时按主色算色阶：
 * 1. 「正常」主题必须与改造前的源力蓝视觉完全一致，算法混色会带来轻微色差；
 * 2. 只有三套固定主题，显式列出比维护混色公式更直观、可审查。
 *
 * 主题值统一存后端 sys_configs（config_key = ui_theme），实现全系统统一。
 */

/** 主题 key */
export type ThemeKey = 'normal' | 'relax' | 'alert'

/** 主题预设：vars 为需要覆盖到 :root 的 CSS 变量集合 */
export interface ThemePreset {
  key: ThemeKey
  /** 展示名称 */
  name: string
  /** 展示说明 */
  desc: string
  /** 主色（用于色块展示） */
  primary: string
  /** 需要写入 document.documentElement 的 CSS 变量 */
  vars: Record<string, string>
}

/** 后端 sys_configs 的配置键（全局唯一） */
export const THEME_CONFIG_KEY = 'ui_theme'
/** 主题配置所属分组（常用设置页左侧「外观设置」） */
export const THEME_CONFIG_GROUP = 'appearance'
/** 主题配置名称 */
export const THEME_CONFIG_NAME = '系统主题色'
/** localStorage 缓存键：用于首屏/登录页防闪烁 */
export const THEME_STORAGE_KEY = 'qz_theme'
/** 默认主题 */
export const DEFAULT_THEME_KEY: ThemeKey = 'normal'

/**
 * 由主色与色阶拼装 CSS 变量
 * 变量名与 main.css / Element Plus 保持一致，覆盖后即全站生效
 */
function buildThemeVars(params: {
  primary: string
  rgb: string
  light3: string
  light5: string
  light7: string
  light8: string
  light9: string
  dark2: string
}): Record<string, string> {
  return {
    '--el-color-primary': params.primary,
    '--el-color-primary-light-3': params.light3,
    '--el-color-primary-light-5': params.light5,
    '--el-color-primary-light-7': params.light7,
    '--el-color-primary-light-8': params.light8,
    '--el-color-primary-light-9': params.light9,
    '--el-color-primary-dark-2': params.dark2,
    // 业务侧主色变量
    '--info': params.primary,
    '--info-light': params.light7,
    // 侧边栏选中态
    '--sidebar-active': params.primary,
    // 半透明主色（rgba(var(--primary-rgb), .15)）
    '--primary-rgb': params.rgb,
  }
}

/** 三套固定主题：正常（默认源力蓝）/ 轻松（青绿）/ 警戒（橙色） */
export const THEME_PRESETS: ThemePreset[] = [
  {
    key: 'normal',
    name: '正常',
    desc: '源力蓝，默认主题',
    primary: '#387bff',
    vars: buildThemeVars({
      primary: '#387bff',
      rgb: '56, 123, 255',
      light3: '#a0c0ff',
      light5: '#ccddff',
      light7: '#ebf1ff',
      light8: '#f3f7ff',
      light9: '#f8faff',
      dark2: '#1664ff',
    }),
  },
  {
    key: 'relax',
    name: '轻松',
    desc: '青绿色，低压力盯盘',
    primary: '#13c2c2',
    vars: buildThemeVars({
      primary: '#13c2c2',
      rgb: '19, 194, 194',
      light3: '#89e0e0',
      light5: '#c4f0f0',
      light7: '#e7f9f9',
      light8: '#f3fcfc',
      light9: '#f7fdfd',
      dark2: '#0f9b9b',
    }),
  },
  {
    key: 'alert',
    name: '警戒',
    desc: '橙色，高风险时段提醒',
    primary: '#fa8c16',
    vars: buildThemeVars({
      primary: '#fa8c16',
      rgb: '250, 140, 22',
      light3: '#fdc68b',
      light5: '#fee2c5',
      light7: '#fff4e8',
      light8: '#fff9f3',
      light9: '#fffcf7',
      dark2: '#c87012',
    }),
  },
]

/** 把任意输入收敛为合法主题 key（非法/空值回退默认） */
export function resolveThemeKey(key: unknown): ThemeKey {
  const value = typeof key === 'string' ? key.trim() : ''
  return THEME_PRESETS.some((item) => item.key === value) ? (value as ThemeKey) : DEFAULT_THEME_KEY
}

/** 按 key 取主题预设（非法 key 返回默认主题） */
export function getThemePreset(key: unknown): ThemePreset {
  const themeKey = resolveThemeKey(key)
  return THEME_PRESETS.find((item) => item.key === themeKey) || THEME_PRESETS[0]
}
