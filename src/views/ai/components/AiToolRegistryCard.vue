<!--
 * 工具注册清单卡片（只读）
 * 列表：GET /ai/tools（瘦投影，含 read_only 标记）
 * 详情：GET /ai/tools/:key（含 input_schema）
 * 不提供任何开启/关闭/编辑入口；前端不拼 url/method，工具只按 tool_key + params 读取注册信息
-->
<template>
  <div class="tool-registry">
    <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />

    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        show-actions
        :action-width="100"
        :total="total"
        :page="page"
        :page-size="pageSize"
        empty-text="暂无工具注册记录"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-readOnly="{ row }">
          <el-tag size="small" :type="row.readOnly ? 'success' : 'danger'">
            {{ row.readOnly ? '只读' : '可写' }}
          </el-tag>
        </template>
        <template #col-aiEnabled="{ row }">
          <el-tag size="small" :type="row.aiEnabled ? 'success' : 'info'">{{ row.aiEnabled ? '已开放' : '未开放' }}</el-tag>
        </template>
        <template #col-riskLevel="{ row }">
          <el-tag size="small" :type="row.riskLevel === 'READ' ? 'success' : 'warning'">{{ row.riskLevel }}</el-tag>
        </template>
        <template #action="{ row }">
          <el-button size="small" type="info" text @click="openSchema(row.toolKey)">Schema</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 工具 Schema（只读展示） -->
    <el-dialog v-model="schemaVisible" :title="`工具详情 - ${activeTool?.toolName || activeToolKey}`" width="760px" destroy-on-close>
      <div v-if="activeTool" class="tool-registry__schema">
        <el-descriptions :column="2" size="small" border>
          <el-descriptions-item label="tool_key">{{ activeTool.toolKey }}</el-descriptions-item>
          <el-descriptions-item label="分组">{{ activeTool.toolGroup }}</el-descriptions-item>
          <el-descriptions-item label="风险级别">{{ activeTool.riskLevel }}</el-descriptions-item>
          <el-descriptions-item label="只读">{{ activeTool.readOnly ? '是' : '否' }}</el-descriptions-item>
          <el-descriptions-item label="AI 开放">{{ activeTool.aiEnabled ? '是' : '否' }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ activeTool.status }}</el-descriptions-item>
          <el-descriptions-item label="能力说明" :span="2">{{ activeTool.capabilityBrief || '—' }}</el-descriptions-item>
        </el-descriptions>
        <span class="tool-registry__schema-title">input_schema</span>
        <pre class="tool-registry__schema-pre">{{ activeTool.inputSchema || '—' }}</pre>
      </div>
      <template #footer>
        <el-button size="small" @click="schemaVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiToolRegistryCard' })

import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { getAiToolDetail, getAiTools } from '@/api/aiWorkflowRegistry'
import { SearchBar, BaseCard, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiToolDetail, AiToolListItem } from '@/types'

const list = ref<AiToolListItem[]>([])
const loading = ref(false)
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const filters = ref({ keyword: '', aiEnabled: '' as '' | '1' | '0' })

const activeTool = ref<AiToolDetail | null>(null)
const activeToolKey = ref('')
const schemaVisible = ref(false)

const searchFields: FieldConfig[] = [
  { prop: 'keyword', label: '关键词', type: 'input', placeholder: 'tool_key / 名称', width: '200px' },
  {
    prop: 'aiEnabled',
    label: 'AI 开放',
    type: 'select',
    placeholder: '全部',
    width: '140px',
    clearable: true,
    options: [
      { label: '已开放', value: '1' },
      { label: '未开放', value: '0' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'toolKey', label: 'tool_key', minWidth: 190 },
  { prop: 'toolName', label: '工具名称', minWidth: 140 },
  { prop: 'toolGroup', label: '分组', width: 120 },
  { prop: 'riskLevel', label: '风险级别', width: 100, align: 'center' },
  { prop: 'readOnly', label: 'read_only', width: 100, align: 'center' },
  { prop: 'aiEnabled', label: 'AI 开放', width: 100, align: 'center' },
  { prop: 'status', label: '状态', width: 100 },
  { prop: 'ownerModule', label: '归属模块', minWidth: 140 },
]

function handlePageChange(p: number) {
  page.value = p
  loadData()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadData()
}

function handleSearch() {
  page.value = 1
  loadData()
}

function handleReset() {
  filters.value.keyword = ''
  filters.value.aiEnabled = ''
  page.value = 1
  loadData()
}

async function loadData() {
  loading.value = true
  try {
    const params: Record<string, any> = { page: page.value, pageSize: pageSize.value }
    if (filters.value.keyword) params.keyword = filters.value.keyword
    if (filters.value.aiEnabled === '1') params.aiEnabled = true
    if (filters.value.aiEnabled === '0') params.aiEnabled = false
    const res = await getAiTools(params)
    list.value = res.data.list || []
    total.value = res.data.total || 0
  } catch (e: any) {
    ElMessage.error(e?.message || '加载工具清单失败')
  } finally {
    loading.value = false
  }
}

async function openSchema(toolKey: string) {
  activeToolKey.value = toolKey
  try {
    const res = await getAiToolDetail(toolKey)
    activeTool.value = res.data
    schemaVisible.value = true
  } catch (e: any) {
    ElMessage.error(e?.message || '加载工具详情失败')
  }
}

onMounted(loadData)
</script>

<style scoped>
.tool-registry__schema {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.tool-registry__schema-title {
  font-size: 12px;
  color: var(--text-secondary, #606266);
}
.tool-registry__schema-pre {
  max-height: 260px;
  overflow: auto;
  margin: 0;
  padding: 8px;
  font-size: 12px;
  line-height: 1.5;
  background: var(--bg-muted, #f5f7fa);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
