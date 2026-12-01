import { computed, onActivated, onDeactivated, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { Ref } from 'vue'

/**
 * 日内做T 列表页的「交互编排」：自动轮询生命周期 + 路由筛选监听
 *
 * 为什么抽出来：这些逻辑与渲染无关，放在 index.vue 会把单组件撑过 300 行；
 * 页面只负责把 ref / 回调传进来，并渲染模板。
 */

interface DoTEntryDialogs {
  detailVisible: Ref<boolean>
  drawerVisible: Ref<boolean>
  markVisible: Ref<boolean>
  watchDialogVisible: Ref<boolean>
  stockPickerVisible: Ref<boolean>
}

export interface DoTEntryPageBridgeOptions {
  loadData: (silent?: boolean) => Promise<unknown>
  loadHoldingsForEntry: () => Promise<void>
  startAutoRefresh: () => void
  stopAutoRefresh: () => void
  setAutoRefreshPaused: (paused: boolean) => void
  applyRouteQuery: () => void
  applyAlertRouteQuery: () => void
  dialogs: DoTEntryDialogs
}

export function useDoTEntryPageBridge(options: DoTEntryPageBridgeOptions) {
  const route = useRoute()

  /** 任一弹窗/抽屉打开时暂停自动轮询，避免表格在遮罩下重渲染 */
  const autoRefreshPaused = computed(() => Boolean(
    options.dialogs.detailVisible.value
    || options.dialogs.drawerVisible.value
    || options.dialogs.markVisible.value
    || options.dialogs.watchDialogVisible.value
    || options.dialogs.stockPickerVisible.value,
  ))
  watch(autoRefreshPaused, options.setAutoRefreshPaused, { immediate: true })

  /** keep-alive 页面再次从首页/提醒进入时，重新应用路由筛选 */
  watch(
    () => [route.query.dateFrom, route.query.dateTo, route.query.entryType, route.query.recordId],
    () => {
      const hasQuery = [route.query.dateFrom, route.query.dateTo, route.query.entryType, route.query.recordId]
        .some((value) => typeof value === 'string' && value !== '')
      if (!hasQuery) return
      options.applyRouteQuery()
      options.applyAlertRouteQuery()
      void options.loadData()
    },
  )

  /**
   * 聊天窗直接确认做T登记后，列表要能立刻看到新记录（不用 F5）
   *
   * 事件由 chat store 在确认成功时派发；这里只做静默重载，不打断当前筛选/分页。
   * 收盘后自动轮询本来就不跑，所以不能只靠轮询。
   */
  function handleDoTRecordsChanged() {
    void options.loadData(true)
  }
  onMounted(() => window.addEventListener('qz:dot-records-changed', handleDoTRecordsChanged))
  onUnmounted(() => window.removeEventListener('qz:dot-records-changed', handleDoTRecordsChanged))

  let activatedOnce = false

  onMounted(() => {
    options.applyRouteQuery()
    options.applyAlertRouteQuery()
    void options.loadData()
    void options.loadHoldingsForEntry()
    options.startAutoRefresh()
  })

  onActivated(() => {
    options.startAutoRefresh()
    // 首次激活与 onMounted 重叠，跳过；再次进入时静默补一次最新行情
    if (!activatedOnce) {
      activatedOnce = true
      return
    }
    void options.loadData(true)
  })
  onDeactivated(options.stopAutoRefresh)
  onUnmounted(options.stopAutoRefresh)
}
