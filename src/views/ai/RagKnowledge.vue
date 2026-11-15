<!--
 * 数据库管理（个人 RAG 知识库）
 * 维护 embedding 配置 + 知识文档（粘贴文本 / 上传 md、txt），并提供分块预览与检索测试
 * 检索能力已注册为只读工具 knowledge.search，供 AI 工作流 / 智能体调用
-->
<template>
  <div>
    <!-- RAG 配置：端点 / embedding 模型 / Key / 超时 -->
    <RagConfigCard />

    <!-- 查询栏 -->
    <SearchBar
      class="rag-page__search"
      :model="filters"
      :fields="searchFields"
      @search="handleSearch"
      @reset="handleReset"
    >
      <template #extra>
        <el-button size="small" @click="searchDialogVisible = true">检索测试</el-button>
        <el-button type="primary" size="small" @click="documentDialogVisible = true">新增知识</el-button>
      </template>
    </SearchBar>

    <!-- 知识文档列表 -->
    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        show-actions
        :action-width="210"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-sourceType="{ row }">
          <el-tag size="small" :type="row.sourceType === 'FILE' ? 'warning' : 'info'">
            {{ row.sourceType === 'FILE' ? '文件' : '文本' }}
          </el-tag>
        </template>

        <template #col-status="{ row }">
          <el-tooltip v-if="row.status === 'FAILED'" :content="row.errorMessage || '向量化失败'" placement="top">
            <el-tag size="small" type="danger">失败</el-tag>
          </el-tooltip>
          <el-tag v-else size="small" type="success">成功</el-tag>
        </template>

        <template #col-createdAt="{ row }">
          {{ formatDateTime(row.createdAt) }}
        </template>

        <template #empty>
          <el-empty description="暂无知识，请点击右上角新增" />
        </template>

        <template #action="{ row }">
          <el-button size="small" type="primary" text @click="openChunks(row)">查看分块</el-button>
          <el-button size="small" type="info" text @click="searchDialogVisible = true">检索测试</el-button>
          <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 新增知识 -->
    <RagDocumentDialog v-model="documentDialogVisible" @success="loadDocuments" />
    <!-- 分块预览 -->
    <RagChunksDialog v-model="chunksDialogVisible" :document="currentDocument" />
    <!-- 检索测试 -->
    <RagSearchDialog v-model="searchDialogVisible" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiRagKnowledge' })

import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { SearchBar, BaseCard, BaseTable } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import RagConfigCard from './components/RagConfigCard.vue'
import RagDocumentDialog from './components/RagDocumentDialog.vue'
import RagChunksDialog from './components/RagChunksDialog.vue'
import RagSearchDialog from './components/RagSearchDialog.vue'
import { deleteRagDocument, getRagDocuments } from '@/api/rag'
import { formatDateTime } from '@/utils/format'
import type { RagDocumentRecord } from '@/types'

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '标题', type: 'input', placeholder: '搜索标题 / 文件名', width: '200px' },
]

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'title', label: '标题', minWidth: 200, ellipsis: true },
  { prop: 'sourceType', label: '来源', width: 90, align: 'center' },
  { prop: 'fileName', label: '文件名', minWidth: 160, ellipsis: true },
  { prop: 'charCount', label: '字符数', width: 100, align: 'right' },
  { prop: 'chunkCount', label: '分块数', width: 90, align: 'right' },
  { prop: 'status', label: '状态', width: 90, align: 'center' },
  { prop: 'createdAt', label: '创建时间', minWidth: 160 },
]

const filters = ref({ searchQuery: '', keyword: '' })
const list = ref<RagDocumentRecord[]>([])
const loading = ref(false)
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)

const documentDialogVisible = ref(false)
const chunksDialogVisible = ref(false)
const searchDialogVisible = ref(false)
const currentDocument = ref<RagDocumentRecord | null>(null)

/** 拉取文档列表（keyword 走服务端过滤） */
async function loadDocuments() {
  loading.value = true
  try {
    const res = await getRagDocuments({
      page: page.value,
      pageSize: pageSize.value,
      keyword: filters.value.keyword || undefined,
    })
    list.value = res.data.list
    total.value = res.data.total
  } catch {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
  page.value = 1
  loadDocuments()
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
  page.value = 1
  loadDocuments()
}

function handlePageChange(nextPage: number) {
  page.value = nextPage
  loadDocuments()
}

function handleSizeChange(nextSize: number) {
  pageSize.value = nextSize
  page.value = 1
  loadDocuments()
}

function openChunks(row: RagDocumentRecord) {
  currentDocument.value = row
  chunksDialogVisible.value = true
}

async function handleDelete(row: RagDocumentRecord) {
  try {
    await ElMessageBox.confirm(`确认删除「${row.title}」？删除后检索将不再命中该知识。`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    // 用户取消
    return
  }
  try {
    await deleteRagDocument(row.id)
    ElMessage.success('删除成功')
    // 删除最后一页最后一条时回退一页，避免停留在空页
    if (list.value.length === 1 && page.value > 1) page.value -= 1
    loadDocuments()
  } catch {
    // 错误提示已由 request 拦截器统一处理
  }
}

onMounted(loadDocuments)
</script>

<style scoped>
.rag-page__search {
  margin-top: 8px;
}
</style>
