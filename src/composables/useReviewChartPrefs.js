/**
 * useReviewChartPrefs 个人复盘「合并主图」展示偏好
 * 纯 UI 偏好（价格/盈亏维度、图例勾选、副图展开），只落 localStorage，不进 store、不上后端。
 * 为什么需要：用户反复勾选指标、切换维度后，希望刷新页面或切股回来仍保持同一视角，
 * 否则每只股票都要重新点一遍；共享 store 又太重，localStorage 足够。
 *
 * 模块级单例：主图与筹码副图两个组件各调用一次 useReviewChartPrefs()，
 * 若各自持有一份 reactive 副本，A 写盘会覆盖 B 的改动（互相冲掉），故统一共享同一个实例。
 */
import { reactive, watch, effectScope } from 'vue'
import { QUANTITY_AVG_DAY_OPTIONS } from '@/constants/stockIndicator'

/** 存储键：与方案约定的 key 保持一致 */
const STORAGE_KEY = 'personal-review-overview-chart-prefs'

/** 默认偏好：与预览确认的口径一致（价格模式、成交量/MA/参考线/股数默认开，BOLL 默认关） */
const DEFAULTS = {
  mode: 'price', // 'price' 价格模式 / 'pnl' 盈亏模式
  volume: true, // 成交量副图
  ma3: true, // MA3 均线
  ma8: true, // MA8 均线
  boll: false, // BOLL 三轨
  refs: true, // 成本/警戒/撤离参考线
  quantity: true, // 右轴持有股数阶梯线
  quantityAvgDays: 3, // 平均持股数周期（交易日）：3 / 8 / 20，默认3日
  chipExpanded: false, // 筹码副图展开（210 → 320）
}

/**
 * 读取并校正本地偏好
 * 逐字段校验类型，避免旧版本残留值（如 mode 被写成非法字符串）把图表带崩
 * @returns {typeof DEFAULTS}
 */
function readPrefs() {
  const prefs = { ...DEFAULTS }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return prefs
    const parsed = JSON.parse(raw)
    Object.keys(DEFAULTS).forEach((key) => {
      if (typeof parsed?.[key] === typeof DEFAULTS[key]) prefs[key] = parsed[key]
    })
    if (prefs.mode !== 'price' && prefs.mode !== 'pnl') prefs.mode = DEFAULTS.mode
    if (!QUANTITY_AVG_DAY_OPTIONS.includes(prefs.quantityAvgDays)) {
      prefs.quantityAvgDays = DEFAULTS.quantityAvgDays
    }
  } catch {
    // 解析失败（被手动改坏 / 隐私模式）时静默回退默认值，不阻断页面
  }
  return prefs
}

/** 模块级共享实例（懒初始化，避免每次调用都读写 localStorage） */
let sharedPrefs = null

/** 写入 localStorage（失败静默：隐私模式下配额/权限异常不影响图表使用） */
function persistPrefs(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch { /* ignore */ }
}

/**
 * @returns {{ prefs: typeof DEFAULTS }} prefs 为 reactive 对象，可直接 v-model
 */
export function useReviewChartPrefs() {
  if (!sharedPrefs) {
    sharedPrefs = reactive(readPrefs())
    // 深监听：勾选/切换任意字段后自动落盘，调用方无需关心持久化。
    // 必须放进脱离组件的作用域（detached scope）：否则 watcher 会随「首次调用它的组件」卸载而销毁，
    // 单例却还在——离开复盘页再回来，偏好就静默不再写盘（HMR 重载也会触发同样问题）
    effectScope(true).run(() => {
      watch(sharedPrefs, (val) => persistPrefs(val), { deep: true })
    })
  }
  return { prefs: sharedPrefs }
}
