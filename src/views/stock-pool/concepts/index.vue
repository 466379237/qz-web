<!--
 * 概念板块列表
 * 管理独立概念知识库（非持仓标的）
-->
<template>
  <ListPage>
    <template #toolbar>
      <el-button type="primary" size="small" @click="handleAdd">+ 新增概念</el-button>
    </template>

    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <template #table>
      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        stripe
        show-actions
        :action-width="160"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="page = $event; fetchList()"
        @size-change="handleSizeChange"
      >
        <template #col-updatedAt="{ row }">
          {{ formatDateTime(row.updatedAt) }}
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleDetail(row)">详情</el-button>
          <el-button size="small" type="primary" link @click="handleEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>
  </ListPage>

  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteConfirm"
  />

  <EditDialog
    v-model="formDialogVisible"
    :title="editingId ? '编辑概念' : '新增概念'"
    width="480px"
    submit-text="确定"
    :submitting="formSaving"
    :fields="formFields"
    :model="formModel"
    :rules="formRules"
    @confirm="handleFormConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'StockPoolConcepts' })

import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ListPage, SearchBar, BaseTable, ConfirmDialog, EditDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import {
  getConceptBoardList,
  createConceptBoard,
  updateConceptBoard,
  deleteConceptBoard,
} from '@/api/conceptBoard'
import type { ConceptBoardItem } from '@/types'
import { formatDateTime } from '@/utils/format'

const router = useRouter()

const loading = ref(false)
const list = ref<ConceptBoardItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

const filters = reactive({
  name: '',
})

const searchFields: FieldConfig[] = [
  { prop: 'name', label: '概念名称', type: 'input', width: '200px', placeholder: '概念名称' },
]

const columns: ColumnConfig[] = [
  { prop: 'name', label: '概念名称', minWidth: 160 },
  { prop: 'boardCode', label: '板块码', width: 100, formatter: (row) => row.boardCode || '-' },
  { prop: 'stockCount', label: '成分数', width: 90, align: 'center' },
  { prop: 'remark', label: '备注', minWidth: 200, formatter: (row) => row.remark || '-' },
  { prop: 'updatedAt', label: '更新时间', width: 180 },
]

async function fetchList() {
  loading.value = true
  try {
    const res = await getConceptBoardList({
      page: page.value,
      pageSize: pageSize.value,
      name: filters.name || undefined,
    })
    list.value = res.data.list || []
    total.value = res.data.total || 0
    page.value = res.data.page || 1
    pageSize.value = res.data.pageSize || 10
  } catch {
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  fetchList()
}

function handleReset() {
  filters.name = ''
  page.value = 1
  fetchList()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  fetchList()
}

function handleDetail(row: ConceptBoardItem) {
  router.push({ name: 'StockPoolConceptDetail', query: { id: String(row.id) } })
}

/** 新增/编辑弹窗 */
const formDialogVisible = ref(false)
const formSaving = ref(false)
const editingId = ref<number | null>(null)
const formModel = reactive({
  name: '',
  boardCode: '',
  remark: '',
})
const formFields: FieldConfig[] = [
  { prop: 'name', label: '概念名称', type: 'input', placeholder: '如：人工智能' },
  { prop: 'boardCode', label: '板块码', type: 'input', placeholder: '如：BK1408（可选）' },
  { prop: 'remark', label: '备注', type: 'textarea', placeholder: '可选备注' },
]
const formRules = {
  name: [{ required: true, message: '请输入概念名称', trigger: 'blur' }],
}

function handleAdd() {
  editingId.value = null
  formModel.name = ''
  formModel.boardCode = ''
  formModel.remark = ''
  formDialogVisible.value = true
}

function handleEdit(row: ConceptBoardItem) {
  editingId.value = row.id
  formModel.name = row.name
  formModel.boardCode = row.boardCode || ''
  formModel.remark = row.remark || ''
  formDialogVisible.value = true
}

async function handleFormConfirm() {
  formSaving.value = true
  try {
    const payload = {
      name: formModel.name.trim(),
      boardCode: formModel.boardCode.trim() || null,
      remark: formModel.remark.trim() || undefined,
    }
    if (editingId.value) {
      await updateConceptBoard(editingId.value, payload)
      ElMessage.success('更新成功')
    } else {
      await createConceptBoard(payload)
      ElMessage.success('创建成功')
    }
    formDialogVisible.value = false
    await fetchList()
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    formSaving.value = false
  }
}

/** 删除 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<ConceptBoardItem | null>(null)
const deleteMessage = ref('')

function handleDelete(row: ConceptBoardItem) {
  deleteTarget.value = row
  deleteMessage.value = `确定删除概念「${row.name}」吗？`
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  if (!deleteTarget.value) return
  try {
    await deleteConceptBoard(deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
    await fetchList()
  } catch {
    /* 错误已由 request 拦截器提示 */
  }
}

onMounted(() => {
  fetchList()
})
</script>
