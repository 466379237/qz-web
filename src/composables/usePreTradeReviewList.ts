/**
 * 交易前复习维护页的列表与增删改逻辑
 *
 * 抽成 composable 的原因：
 * 1. 维护页模板 + 逻辑超过 300 行上限，按项目规范拆出组合式函数；
 * 2. 列表状态、弹窗状态与写操作耦合紧密，放在一起便于页面只保留展示职责。
 */
import { ref, reactive, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import { useAuthStore } from '@/stores/auth'
import {
  getPreTradeReviewItems,
  createPreTradeReviewItem,
  updatePreTradeReviewItem,
  togglePreTradeReviewItem,
  deletePreTradeReviewItem,
} from '@/api/preTradeReview'
import type {
  PreTradeReviewCategory,
  PreTradeReviewItem,
  PreTradeReviewItemPayload,
} from '@/types/preTradeReview'

export function usePreTradeReviewList() {
  const authStore = useAuthStore()
  /** 写权限：仅 SUPER_ADMIN；ADMIN 只读（后端路由层仍会二次校验） */
  const canWrite = computed(() => authStore.isSuperAdmin)

  const loading = ref(false)
  const submitting = ref(false)
  const list = ref<PreTradeReviewItem[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)
  const contentVersion = ref(1)

  const dialogVisible = ref(false)
  const readonlyView = ref(false)
  const editingItem = ref<PreTradeReviewItem | null>(null)

  const filters = reactive({
    keyword: '',
    category: '',
    enabled: '',
  })

  const searchFields: FieldConfig[] = [
    { prop: 'keyword', label: '关键字', type: 'input', placeholder: '标题或内容', width: '200px' },
    {
      prop: 'category',
      label: '类型',
      type: 'select',
      width: '130px',
      options: [
        { label: '惨案教训', value: 'LESSON' },
        { label: '交易规则', value: 'RULE' },
      ],
    },
    {
      prop: 'enabled',
      label: '状态',
      type: 'select',
      width: '110px',
      options: [
        { label: '启用', value: 'true' },
        { label: '停用', value: 'false' },
      ],
    },
  ]

  const columns: ColumnConfig[] = [
    { prop: 'title', label: '标题', minWidth: 160 },
    { prop: 'category', label: '类型', width: 100, align: 'center' },
    { prop: 'content', label: '内容摘要', minWidth: 280 },
    { prop: 'sortOrder', label: '排序', width: 80, align: 'center' },
    { prop: 'enabled', label: '状态', width: 90, align: 'center' },
    { prop: 'updatedAt', label: '更新时间', width: 160 },
  ]

  function categoryLabel(category: PreTradeReviewCategory) {
    return category === 'LESSON' ? '惨案教训' : '交易规则'
  }

  async function loadList() {
    loading.value = true
    try {
      const res = await getPreTradeReviewItems({
        page: page.value,
        pageSize: pageSize.value,
        keyword: filters.keyword || undefined,
        category: filters.category || undefined,
        enabled: filters.enabled || undefined,
      })
      if (res.code !== 0) {
        ElMessage.error(res.message || '加载复习内容失败')
        return
      }
      list.value = res.data?.list || []
      total.value = res.data?.total || 0
      contentVersion.value = res.data?.contentVersion || 1
    } catch {
      // request.ts 已按网络/HTTP 错误给出提示，这里补业务兜底文案
      ElMessage.error('加载复习内容失败，请稍后重试')
    } finally {
      loading.value = false
    }
  }

  function handleSearch() {
    page.value = 1
    loadList()
  }

  function handleReset() {
    filters.keyword = ''
    filters.category = ''
    filters.enabled = ''
    page.value = 1
    loadList()
  }

  function handlePageChange(next: number) {
    page.value = next
    loadList()
  }

  function handleSizeChange(next: number) {
    pageSize.value = next
    page.value = 1
    loadList()
  }

  function handleCreate() {
    editingItem.value = null
    readonlyView.value = false
    dialogVisible.value = true
  }

  function handleEdit(row: PreTradeReviewItem) {
    editingItem.value = row
    readonlyView.value = false
    dialogVisible.value = true
  }

  function handleView(row: PreTradeReviewItem) {
    editingItem.value = row
    readonlyView.value = true
    dialogVisible.value = true
  }

  async function handleSubmit(payload: PreTradeReviewItemPayload) {
    submitting.value = true
    try {
      const res = editingItem.value
        ? await updatePreTradeReviewItem(editingItem.value.id, payload)
        : await createPreTradeReviewItem(payload)
      if (res.code !== 0) {
        ElMessage.error(res.message || '保存失败')
        return
      }
      ElMessage.success('保存成功，内容版本已更新')
      dialogVisible.value = false
      await loadList()
    } catch {
      ElMessage.error('保存失败，请稍后重试')
    } finally {
      submitting.value = false
    }
  }

  async function handleToggle(row: PreTradeReviewItem) {
    try {
      const res = await togglePreTradeReviewItem(row.id)
      if (res.code !== 0) {
        ElMessage.error(res.message || '操作失败')
        return
      }
      ElMessage.success(row.enabled ? '已停用' : '已启用')
      await loadList()
    } catch {
      ElMessage.error('操作失败，请稍后重试')
    }
  }

  async function handleDelete(row: PreTradeReviewItem) {
    try {
      await ElMessageBox.confirm(
        `确认删除「${row.title}」？删除后该内容不再参与复习。`,
        '删除确认',
        { type: 'warning' },
      )
    } catch {
      return
    }
    try {
      const res = await deletePreTradeReviewItem(row.id)
      if (res.code !== 0) {
        ElMessage.error(res.message || '删除失败')
        return
      }
      ElMessage.success('删除成功')
      if (list.value.length === 1 && page.value > 1) page.value -= 1
      await loadList()
    } catch {
      ElMessage.error('删除失败，请稍后重试')
    }
  }

  return {
    canWrite,
    loading,
    submitting,
    list,
    total,
    page,
    pageSize,
    contentVersion,
    dialogVisible,
    readonlyView,
    editingItem,
    filters,
    searchFields,
    columns,
    categoryLabel,
    loadList,
    handleSearch,
    handleReset,
    handlePageChange,
    handleSizeChange,
    handleCreate,
    handleEdit,
    handleView,
    handleSubmit,
    handleToggle,
    handleDelete,
  }
}
