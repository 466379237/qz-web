/**
 * 编辑器守卫：未保存离开确认 + 撤销重做快捷键
 *
 * - 路由离开：dirty 才拦截；保存成功/只读查看时 dirty=false，不会误弹
 * - 关闭/刷新标签页：靠 beforeunload，浏览器只允许自定义提示文案的展示形式
 * - 快捷键：Ctrl+Z 撤销、Ctrl+Shift+Z 重做（Windows 语义）；
 *   焦点在输入框/文本域/contenteditable 时让原生撤销生效，不抢键
 */
import { onMounted, onUnmounted } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { isForceLogoutInProgress } from '@/utils/forceLogout'

export function useEditorGuards(options: {
  isDirty: () => boolean
  undo: () => boolean
  redo: () => boolean
}) {
  /* ===== 路由离开确认 ===== */

  onBeforeRouteLeave(async () => {
    // 11:30 强制退出是系统行为，不能弹「未保存」阻断退出
    if (!options.isDirty() || isForceLogoutInProgress()) return true
    try {
      await ElMessageBox.confirm(
        '当前有未保存的改动，离开后这些改动会丢失。是否离开？',
        '未保存的改动',
        { type: 'warning', confirmButtonText: '仍然离开', cancelButtonText: '留在本页' },
      )
      return true
    } catch {
      return false
    }
  })

  /* ===== 关闭/刷新确认 ===== */

  function handleBeforeUnload(event: BeforeUnloadEvent) {
    if (!options.isDirty() || isForceLogoutInProgress()) return
    event.preventDefault()
    event.returnValue = ''
  }

  /* ===== 撤销/重做快捷键 ===== */

  function isEditableTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null
    if (!element) return false
    const tag = element.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || element.isContentEditable === true
  }

  function handleKeydown(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return
    if (String(event.key).toLowerCase() !== 'z') return
    if (isEditableTarget(event.target)) return
    event.preventDefault()
    if (event.shiftKey) {
      if (!options.redo()) ElMessage.info('没有可重做的操作')
      return
    }
    if (!options.undo()) ElMessage.info('没有可撤销的操作')
  }

  onMounted(() => {
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('keydown', handleKeydown)
  })

  onUnmounted(() => {
    window.removeEventListener('beforeunload', handleBeforeUnload)
    window.removeEventListener('keydown', handleKeydown)
  })
}
