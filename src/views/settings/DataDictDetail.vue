<!--
 * 数据字典 - 详情页
 * 展示指定 Key 下的所有字典值，支持增删启停查
 * 使用基础组件：BaseCard 卡片、BaseTable 表格、EditDialog 弹窗
-->
<template>
  <div>
    <!-- 顶部操作栏 -->
    <BaseCard body-padding="14px 20px" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; gap: 12px;">
        <el-button @click="goBack">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
        <h2 style="font-size: 16px; font-weight: 500; margin: 0;">{{ pageTitle }}</h2>
        <div style="flex: 1;" />
        <el-form :model="filters" inline size="small" style="margin: 0;">
          <el-form-item>
            <el-input v-model="filters.searchQuery" placeholder="搜索标签或值" clearable style="width: 200px;" @keyup.enter="handleSearch" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="handleSearch">查询</el-button>
            <el-button @click="handleReset">重置</el-button>
          </el-form-item>
        </el-form>
        <el-button type="primary" @click="openDialog(null)">新增字典值</el-button>
      </div>
    </BaseCard>

    <!-- 字典值表格 -->
    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="currentPageData"
        :loading="loading"
        show-actions
        :action-width="140"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <!-- 状态列：开关 -->
        <template #col-enabled="{ row }">
          <el-switch v-model="row.enabled" @change="handleToggle(row)" />
        </template>

        <!-- 空数据 -->
        <template #empty>
          <el-empty description="暂无字典值" />
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button size="small" type="primary" text @click="openDialog(row)">编辑</el-button>
          <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 新增/编辑弹窗 -->
    <EditDialog
      v-model="dialogVisible"
      :is-edit="isEditing"
      edit-title="编辑字典值"
      create-title="新增字典值"
      width="500px"
      :fields="formFields"
      :model="form"
      :rules="formRules"
      columns="1"
      :submitting="saving"
      label-width="100px"
      @confirm="handleSave"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'SettingsDataDictDetail' })

import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { getDataDicts, createDataDict, updateDataDict, deleteDataDict, toggleDataDict } from '@/api/dataDict'
import { BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'

/** 字典项 */
interface DataDictItem {
  id: number
  dictName: string | null
  dictKey: string | null
  dictLabel: string
  dictValue: string
  sort: number
  enabled: boolean
  description: string | null
  createdAt: string
  updatedAt: string
}

const route = useRoute()
const router = useRouter()
const dictKey = ref(decodeURIComponent(route.query.dictKey as string))

/** 从 query 参数获取 dictName */
const queryDictName = route.query.dictName as string | undefined

const list = ref<DataDictItem[]>([])
const loading = ref(false)
const filters = ref({ searchQuery: '', keyword: '' })

const dialogVisible = ref(false)
const isEditing = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)

const form = ref({ dictLabel: '', dictValue: '', sort: 0, description: '' })

/** 表单字段配置 */
const formFields = computed<FieldConfig[]>(() => [
  { prop: 'dictKey', label: 'Key 值', type: 'input', disabled: true },
  { prop: 'dictLabel', label: '字典标签', type: 'input', placeholder: '显示名称，如 银行' },
  { prop: 'dictValue', label: '字典值', type: 'input', placeholder: '存储值，如 BANK', disabled: isEditing.value },
  { prop: 'sort', label: '排序', type: 'number', min: 0, max: 999 },
  { prop: 'description', label: '描述', type: 'textarea', rows: 2, placeholder: '可选' },
])

/** 表单校验规则 */
const formRules = {
  dictLabel: [{ required: true, message: '字典标签不能为空', trigger: 'blur' }],
  dictValue: [
    { required: true, message: '字典值不能为空', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_\-./]+$/, message: '字典值只能包含英文、数字、下划线和常用标点符号', trigger: 'blur' },
  ],
}

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'dictLabel', label: '字典标签', width: 140 },
  { prop: 'dictValue', label: '字典值', width: 140 },
  { prop: 'sort', label: '排序', width: 70, align: 'center' },
  { prop: 'enabled', label: '状态', width: 80, align: 'center' },
  { prop: 'description', label: '描述', minWidth: 160 },
]

/** 页面标题：优先使用 query 传入的 dictName */
const pageTitle = computed(() => {
  if (queryDictName) return `${queryDictName} (${dictKey.value})`
  if (list.value.length > 0 && list.value[0].dictName) return `${list.value[0].dictName} (${dictKey.value})`
  return dictKey.value
})

/** 分页状态 */
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)

function handlePageChange(p: number) {
  page.value = p
}

/** 每页条数变化：重置第一页 */
function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

const filteredList = computed(() => {
  if (!filters.value.keyword) return list.value
  const q = filters.value.keyword.toLowerCase()
  return list.value.filter((item) =>
    item.dictLabel.toLowerCase().includes(q) || item.dictValue.toLowerCase().includes(q)
  )
})

/** 当前页数据（前端分页） */
const currentPageData = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

async function loadData() {
  loading.value = true
  try {
    const res = await getDataDicts(dictKey.value)
    list.value = (res.data || []) as DataDictItem[]
  } catch (e: any) {
    ElMessage.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
  page.value = 1
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
  page.value = 1
}

function goBack() {
  router.push('/settings/data-dict')
}

/** 打开新增/编辑弹窗 */
function openDialog(row: DataDictItem | null) {
  if (row) {
    isEditing.value = true
    editingId.value = row.id
    form.value = { dictLabel: row.dictLabel, dictValue: row.dictValue, sort: row.sort, description: row.description || '' }
    // 设置 Key 值字段（用于弹窗中显示）
    ;(form.value as any).dictKey = dictKey.value
  } else {
    isEditing.value = false
    editingId.value = null
    form.value = { dictLabel: '', dictValue: '', sort: 0, description: '' }
    ;(form.value as any).dictKey = dictKey.value
  }
  dialogVisible.value = true
}

/** 保存（新增/编辑） */
async function handleSave() {
  saving.value = true
  try {
    if (isEditing.value && editingId.value !== null) {
      // 编辑时不发送 dictValue（后端不允许修改字典值）
      const { dictValue: _dv, ...rest } = form.value
      const res = await updateDataDict(editingId.value, rest)
      if (res.code !== 0) { ElMessage.error(res.message || '更新失败'); return }
      ElMessage.success('更新成功')
    } else {
      const res = await createDataDict({
        ...form.value,
        dictKey: dictKey.value,
      })
      if (res.code !== 0) { ElMessage.error(res.message || '创建失败'); return }
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '操作失败')
  } finally {
    saving.value = false
  }
}

/** 删除 */
async function handleDelete(row: DataDictItem) {
  try {
    await ElMessageBox.confirm(`确定删除字典值「${row.dictLabel}」吗？`, '确认删除', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
    await deleteDataDict(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/** 切换启用状态 */
async function handleToggle(row: DataDictItem) {
  const original = row.enabled
  try {
    await toggleDataDict(row.id)
    ElMessage.success(row.enabled ? '已启用' : '已停用')
  } catch {
    row.enabled = original
    ElMessage.error('操作失败')
  }
}

/** 数据加载后更新总条数 */
watch(filteredList, (list) => {
  total.value = list.length
}, { immediate: true })

/** 监听路由参数变化重新加载数据 */
watch(() => route.query.dictKey, (newVal) => {
  if (newVal) {
    dictKey.value = decodeURIComponent(newVal as string)
    loadData()
  }
})

onMounted(() => loadData())
</script>
