<!--
 * 工作流列表明细卡片（只读）
 * 数据源：GET /ai-workflows/workflows（后端瘦投影，不含 definition/config）
-->
<template>
  <div class="workflow-list">
    <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset">
      <template #extra>
        <el-tooltip :disabled="canCreate" content="仅超级管理员可新建工作流（服务端 403 兜底）" placement="bottom">
          <span class="workflow-list__guard">
            <el-button size="small" type="primary" :disabled="!canCreate" @click="$emit('create')">新建工作流</el-button>
          </span>
        </el-tooltip>
      </template>
    </SearchBar>

    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="currentPageData"
        :loading="loading"
        show-actions
        :action-width="285"
        :total="total"
        :page="page"
        :page-size="pageSize"
        empty-text="暂无工作流"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-currentVersionNo="{ row }">
          <el-tag v-if="row.currentVersionNo != null" size="small" type="primary">v{{ row.currentVersionNo }}</el-tag>
          <span v-else>—</span>
          <el-tag v-if="row.draftVersionNo != null" size="small" type="warning" class="workflow-list__draft">
            待发布 v{{ row.draftVersionNo }}
          </el-tag>
        </template>

        <template #col-status="{ row }">
          <el-tag size="small" :type="row.status === 'PUBLISHED' ? 'success' : 'info'">{{ row.status }}</el-tag>
        </template>

        <template #col-enabled="{ row }">
          <el-tag size="small" :type="row.enabled ? 'success' : 'info'">{{ row.enabled ? '启用' : '停用' }}</el-tag>
        </template>

        <template #col-updatedAt="{ row }">
          {{ formatDateTime(row.updatedAt) }}
        </template>

        <template #action="{ row }">
          <el-button size="small" type="success" text @click="$emit('open-editor', row)">编辑</el-button>
          <el-button size="small" type="primary" text @click="$emit('open-detail', row)">结构</el-button>
          <el-button size="small" type="info" text @click="$emit('open-runs', row)">执行记录</el-button>
          <el-button size="small" type="warning" text @click="$emit('open-audit', row)">审计</el-button>
        </template>
      </BaseTable>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowListCard' })

import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getAiWorkflows } from '@/api/aiWorkflowRegistry'
import { SearchBar, BaseCard, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiWorkflowListItem } from '@/types'
import { formatDateTime } from '@/utils/format'

defineProps<{
  /** 写操作权限位：false 时新建按钮禁用；服务端 403 才是安全边界 */
  canCreate: boolean
}>()

defineEmits<{
  (e: 'open-detail', row: AiWorkflowListItem): void
  (e: 'open-runs', row: AiWorkflowListItem): void
  (e: 'open-audit', row: AiWorkflowListItem): void
  (e: 'open-editor', row: AiWorkflowListItem): void
  (e: 'create'): void
}>()

const list = ref<AiWorkflowListItem[]>([])
const loading = ref(false)

const searchFields: FieldConfig[] = [
  { prop: 'keyword', label: '关键词', type: 'input', placeholder: '名称 / 标识 / 场景', width: '220px' },
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    placeholder: '全部',
    width: '140px',
    clearable: true,
    options: [
      { label: 'DRAFT', value: 'DRAFT' },
      { label: 'PUBLISHED', value: 'PUBLISHED' },
      { label: 'ARCHIVED', value: 'ARCHIVED' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'workflowName', label: '工作流名称', minWidth: 160 },
  { prop: 'workflowKey', label: '标识', minWidth: 140 },
  { prop: 'bizScene', label: '业务场景', minWidth: 120 },
  { prop: 'currentVersionNo', label: '当前版本', width: 100, align: 'center' },
  { prop: 'nodeCount', label: '节点数', width: 90, align: 'center' },
  { prop: 'status', label: '状态', width: 110 },
  { prop: 'enabled', label: '开关', width: 90 },
  { prop: 'updatedAt', label: '更新时间', width: 150 },
]

const filters = ref({ keyword: '', status: '', appliedKeyword: '' })

/** 工作流数量有限，按关键词/状态做前端过滤，避免为列表再加后端参数 */
const filteredList = computed(() => {
  const kw = filters.value.appliedKeyword.trim().toLowerCase()
  return list.value.filter((item) => {
    const matchedKw = !kw
      || item.workflowName?.toLowerCase().includes(kw)
      || item.workflowKey?.toLowerCase().includes(kw)
      || item.bizScene?.toLowerCase().includes(kw)
    const matchedStatus = !filters.value.status || item.status === filters.value.status
    return matchedKw && matchedStatus
  })
})

const page = ref(1)
const pageSize = ref(10)
const total = computed(() => filteredList.value.length)

const currentPageData = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

function handlePageChange(p: number) {
  page.value = p
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

function handleSearch() {
  filters.value.appliedKeyword = filters.value.keyword
  page.value = 1
}

function handleReset() {
  filters.value.keyword = ''
  filters.value.appliedKeyword = ''
  filters.value.status = ''
  page.value = 1
}

async function loadData() {
  loading.value = true
  try {
    const res = await getAiWorkflows()
    list.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载工作流列表失败')
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
</script>

<style scoped>
.workflow-list__draft {
  margin-left: 4px;
}
.workflow-list__guard {
  display: inline-flex;
}
</style>
