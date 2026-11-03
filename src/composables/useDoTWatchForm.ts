import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { addDoTWatch, renewDoTWatch, updateDoTWatch } from '@/api/doT'
import { getHoldings } from '@/api/holding'
import { lookupStock } from '@/api/stockPool'
import {
  computeMonitorEnd,
  formatMonitorDateTime,
  formatWatchRemaining,
} from '@/utils/doTWatchWindow'
import type { DoTMonitorDuration, DoTWatchItem } from '@/types/doT'
import type { HoldingItem } from '@/types'

/**
 * 做T 监听名单表单逻辑（DoTWatchDialog 专用）
 *
 * 为什么抽出来：弹窗同时要支撑「添加（持仓下拉/非持仓手输）/ 编辑 / 续期」三态，
 * 状态与提交分支放在组件里会让单文件超过 300 行；抽到 composable 后组件只保留模板与事件接线。
 *
 * 口径：到期预览用 utils/doTWatchWindow.ts（与后端同口径）；提交后仍以后端返回为准。
 */

export interface WatchSuggestion {
  value: string
  code: string
  name: string
}

export interface SubmitResult {
  ok: boolean
  item: DoTWatchItem | null
}

export function useDoTWatchForm() {
  const holdingsRef = ref<HoldingItem[]>([])
  const holdingsLoadingRef = ref(false)
  const manualModeRef = ref(false)
  const selectedHoldingCodeRef = ref('')
  const keywordRef = ref('')
  const selectedCodeRef = ref('')
  const selectedNameRef = ref('')
  const durationRef = ref<DoTMonitorDuration>('DAY')
  const noteRef = ref('')
  const targetPriceRef = ref<number | undefined>(undefined)
  const submittingRef = ref(false)
  const errorRef = ref('')

  /** 到期预览：使用前端同口径纯函数（提交后仍以后端返回为准） */
  const previewEndRef = computed(() => computeMonitorEnd(durationRef.value))
  const previewTextRef = computed(() => {
    const end = previewEndRef.value
    return `预计监听到 ${formatMonitorDateTime(end)}（剩余 ${formatWatchRemaining(end)}）`
  })
  /** DAY 档剩余不足 30 分钟时提示改选 1周（不擅自延长） */
  const previewWarnRef = computed(() => {
    if (durationRef.value !== 'DAY') return false
    const minutesLeft = (previewEndRef.value.getTime() - Date.now()) / 60000
    return minutesLeft > 0 && minutesLeft < 30
  })

  /** 切换「持仓 / 非持仓」时清空另一端已选项，避免两边混用 */
  watch(manualModeRef, () => {
    selectedHoldingCodeRef.value = ''
    keywordRef.value = ''
    selectedCodeRef.value = ''
    selectedNameRef.value = ''
  })

  /** 打开弹窗时初始化；添加模式才拉取持仓（编辑/续期不需要） */
  function reset(item?: DoTWatchItem | null): void {
    errorRef.value = ''
    submittingRef.value = false
    manualModeRef.value = false
    selectedHoldingCodeRef.value = ''
    keywordRef.value = ''
    selectedCodeRef.value = ''
    selectedNameRef.value = ''
    durationRef.value = item?.monitorDuration ?? 'DAY'
    noteRef.value = item?.note ?? ''
    targetPriceRef.value = item?.targetPrice ?? undefined
    if (!item) void loadHoldings()
  }

  async function loadHoldings(): Promise<void> {
    holdingsLoadingRef.value = true
    try {
      const res = await getHoldings()
      holdingsRef.value = res.code === 0 ? (res.data ?? []) : []
      if (res.code !== 0) errorRef.value = res.message || '持仓加载失败，可手动输入非持仓代码'
    } catch {
      holdingsRef.value = []
      errorRef.value = '持仓加载失败，请打开下方开关手动输入代码'
    } finally {
      holdingsLoadingRef.value = false
    }
  }

  /** 手动联想（复用 /stocks/lookup，不另造股票搜索） */
  async function fetchSuggestions(query: string, cb: (items: WatchSuggestion[]) => void): Promise<void> {
    const kw = String(query || '').trim()
    if (!kw) {
      cb([])
      return
    }
    try {
      const res = await lookupStock(kw)
      const matches = res.data?.matches ?? []
      cb(matches.slice(0, 10).map((m) => ({ value: `${m.code} ${m.name}`, code: m.code, name: m.name })))
    } catch {
      cb([])
    }
  }

  function handleSelect(suggestion: WatchSuggestion): void {
    selectedCodeRef.value = suggestion.code
    selectedNameRef.value = suggestion.name
  }

  /** 添加时取最终代码与名称：持仓下拉优先，其次联想/手填 6 位代码 */
  function resolveStock(): { code: string; name: string } {
    if (!manualModeRef.value) {
      const hit = holdingsRef.value.find((h) => h.stockCode === selectedHoldingCodeRef.value)
      return { code: hit?.stockCode ?? '', name: hit?.stockName ?? '' }
    }
    const code = selectedCodeRef.value || keywordRef.value.trim().match(/^\d{6}/)?.[0] || ''
    return { code, name: selectedNameRef.value }
  }

  /**
   * 提交：续期 / 编辑 / 添加三态。
   * 返回 ok=false 时错误已写入 errorRef，由弹窗原样展示。
   */
  async function submit(options: {
    item?: DoTWatchItem | null
    renew: boolean
  }): Promise<SubmitResult> {
    errorRef.value = ''
    const item = options.item ?? null
    const note = noteRef.value.trim()

    if (options.renew && item) {
      submittingRef.value = true
      try {
        const res = await renewDoTWatch(item.id, { monitorDuration: durationRef.value })
        if (res.code !== 0) {
          errorRef.value = res.message || '续期失败，请稍后重试'
          return { ok: false, item: null }
        }
        ElMessage.success('已续期监听')
        return { ok: true, item: res.data?.item ?? item }
      } catch {
        errorRef.value = '网络异常，请稍后重试'
        return { ok: false, item: null }
      } finally {
        submittingRef.value = false
      }
    }

    if (item) {
      submittingRef.value = true
      try {
        const res = await updateDoTWatch(item.id, {
          note: note || null,
          targetPrice: targetPriceRef.value ?? null,
        })
        if (res.code !== 0) {
          errorRef.value = res.message || '保存失败，请稍后重试'
          return { ok: false, item: null }
        }
        ElMessage.success('已更新监听信息')
        return { ok: true, item: res.data?.item ?? item }
      } catch {
        errorRef.value = '网络异常，请稍后重试'
        return { ok: false, item: null }
      } finally {
        submittingRef.value = false
      }
    }

    const { code, name } = resolveStock()
    if (!code) {
      errorRef.value = manualModeRef.value
        ? '请输入 6 位股票代码，或从联想列表中选择'
        : '请从当前持仓中选择股票'
      return { ok: false, item: null }
    }

    submittingRef.value = true
    try {
      const res = await addDoTWatch({
        stockCode: code,
        stockName: name || undefined,
        note: note || undefined,
        targetPrice: targetPriceRef.value ?? undefined,
        monitorDuration: durationRef.value,
      })
      if (res.code !== 0) {
        errorRef.value = res.message || '添加失败，请稍后重试'
        return { ok: false, item: null }
      }
      if (res.data?.duplicated) {
        ElMessage.warning('该股票已在监听名单中，可在列表续期或编辑')
      } else {
        ElMessage.success('已加入监听名单')
      }
      return { ok: true, item: res.data?.item ?? null }
    } catch {
      errorRef.value = '网络异常，请稍后重试'
      return { ok: false, item: null }
    } finally {
      submittingRef.value = false
    }
  }

  return {
    holdingsRef,
    holdingsLoadingRef,
    manualModeRef,
    selectedHoldingCodeRef,
    keywordRef,
    durationRef,
    noteRef,
    targetPriceRef,
    submittingRef,
    errorRef,
    previewTextRef,
    previewWarnRef,
    reset,
    fetchSuggestions,
    handleSelect,
    submit,
  }
}
