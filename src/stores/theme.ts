/**
 * 系统主题色 store
 *
 * 数据流：
 * 1. 启动：main.ts 调 applyCached()，用 localStorage 缓存先上色（防闪烁）；
 * 2. 登录后：AppLayout 调 loadFromServer()，以后端 sys_configs 为准校正（全系统统一）；
 * 3. 切换：saveTheme() 先本地即时生效，再写后端；失败回滚。
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { ElMessage } from 'element-plus'
import { createSysConfig, getSysConfigByKey, updateSysConfig } from '@/api/sysConfig'
import {
  DEFAULT_THEME_KEY,
  THEME_CONFIG_GROUP,
  THEME_CONFIG_KEY,
  THEME_CONFIG_NAME,
  getThemePreset,
  resolveThemeKey,
  type ThemeKey,
} from '@/constants/theme'
import { applyThemeByKey, readCachedThemeKey, writeCachedThemeKey } from '@/utils/theme'

export const useThemeStore = defineStore('theme', () => {
  /** 当前生效的主题 key */
  const themeKey = ref<ThemeKey>(DEFAULT_THEME_KEY)
  /** 保存中（切换按钮 loading / 防重复提交） */
  const saving = ref(false)
  /** 是否正在从后端同步（避免重复请求） */
  const syncing = ref(false)
  /** 已持久化的配置记录 id（存在则更新，不存在则创建） */
  const configId = ref<number | null>(null)
  /** 是否由持仓风险驱动配色：期间不让后端全局配置覆盖本地显示 */
  const riskDriven = ref(false)
  /** 风险驱动前的主题，退出登录/清空风险时恢复 */
  const preRiskThemeKey = ref<ThemeKey | null>(null)

  /** 当前主题预设（供页面展示名称/说明） */
  const currentPreset = computed(() => getThemePreset(themeKey.value))

  /**
   * 按持仓风险等级应用整站配色：只改本地显示，不写后端全局配置
   * 映射：警戒/注意 → alert（橙），正常 → normal（蓝），待评估 → 保持现状
   */
  function applyRiskTheme(level: unknown) {
    const key: ThemeKey | null =
      level === 'danger' || level === 'warning' ? 'alert'
        : level === 'safe' ? 'normal'
          : null
    if (!key) return
    if (!riskDriven.value) preRiskThemeKey.value = themeKey.value
    riskDriven.value = true
    applyLocal(key as ThemeKey)
  }

  /** 取消风险驱动，恢复进入复盘前的主题（退出登录时调用） */
  function clearRiskTheme() {
    if (!riskDriven.value) return
    riskDriven.value = false
    if (preRiskThemeKey.value) applyLocal(preRiskThemeKey.value)
    preRiskThemeKey.value = null
  }

  /** 应用主题到页面并刷新本地缓存 */
  function applyLocal(key: unknown): ThemeKey {
    const effectiveKey = applyThemeByKey(key)
    themeKey.value = effectiveKey
    writeCachedThemeKey(effectiveKey)
    return effectiveKey
  }

  /** 启动时按本地缓存上色（main.ts 在 mount 前调用） */
  function applyCached() {
    applyLocal(readCachedThemeKey())
  }

  /** 登录后从后端读取全局主题；失败静默，保留缓存主题 */
  async function loadFromServer() {
    if (syncing.value) return
    syncing.value = true
    try {
      const res = await getSysConfigByKey(THEME_CONFIG_KEY)
      if (res.code === 0 && res.data) {
        configId.value = res.data.id ?? null
        // 风险驱动期间以后端配置为准会覆盖本地风险配色，这里跳过覆盖（配置 id 仍要记录）
        if (res.data.configValue && !riskDriven.value) applyLocal(res.data.configValue)
      }
    } catch {
      // 读取失败不影响使用：沿用本地缓存/默认主题
    } finally {
      syncing.value = false
    }
  }

  /**
   * 切换主题：先本地生效，再落库；失败回滚并返回 false
   * 错误提示由 request 拦截器统一处理，这里不再重复弹窗。
   */
  async function saveTheme(key: unknown): Promise<boolean> {
    const targetKey = resolveThemeKey(key)
    if (targetKey === themeKey.value) return true
    const previousKey = themeKey.value
    // 用户主动切主题 = 覆盖风险自动配色，直到下次风险等级变化才重新接管
    riskDriven.value = false
    preRiskThemeKey.value = null
    applyLocal(targetKey)
    saving.value = true
    try {
      if (configId.value != null) {
        await updateSysConfig(configId.value, { configValue: targetKey })
      } else {
        await createSysConfig({
          configKey: THEME_CONFIG_KEY,
          configName: THEME_CONFIG_NAME,
          configValue: targetKey,
          configGroup: THEME_CONFIG_GROUP,
          description: '全系统主题色（normal=正常 / relax=轻松 / alert=警戒）',
        })
        // 创建成功后回读 id，避免下次切换重复创建（config_key 唯一）
        await loadFromServer()
      }
      ElMessage.success(`主题色已切换为「${getThemePreset(targetKey).name}」`)
      return true
    } catch {
      // config_key 唯一索引冲突（多标签同时首次保存）：回读后改为更新一次
      try {
        const res = await getSysConfigByKey(THEME_CONFIG_KEY)
        if (res.code === 0 && res.data) {
          configId.value = res.data.id ?? null
          if (configId.value != null) {
            await updateSysConfig(configId.value, { configValue: targetKey })
            ElMessage.success(`主题色已切换为「${getThemePreset(targetKey).name}」`)
            return true
          }
        }
      } catch {
        /* 二次失败走下方回滚 */
      }
      applyLocal(previousKey)
      return false
    } finally {
      saving.value = false
    }
  }

  return {
    themeKey,
    saving,
    syncing,
    configId,
    riskDriven,
    currentPreset,
    applyCached,
    applyLocal,
    loadFromServer,
    saveTheme,
    applyRiskTheme,
    clearRiskTheme,
  }
})
