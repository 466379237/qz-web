<!--
 * 系统设置 / 数据源管理
 * 仅 SUPER_ADMIN 可写；页面只负责数据源的增删启停与源级参数（超时/重试），
 * 源顺序由工作流（market_quote_v1 / market_kline_v1 / market_sector_v1）决定。
-->
<template>
  <div class="data-source-page">
    <el-card shadow="never" class="header-card">
      <div class="header-row">
        <div class="header-title">
          <span class="title-dot"></span>
          <h2 class="title-text">数据源管理</h2>
        </div>
        <el-button type="primary" @click="handleCreate">新增数据源</el-button>
      </div>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        style="margin-top: 6px;"
        title="本页只管「有没有 / 开不开 / 超时多少」；先调哪个源、失败后调哪个源由工作流画布决定。新增协议需先开发 adapter。"
      />
    </el-card>

    <el-card shadow="never" class="table-card">
      <div class="filter-bar">
        <el-input
          v-model="query.keyword"
          placeholder="源 ID / 名称 / 主机"
          clearable
          style="width: 220px;"
          @keyup.enter="loadList"
          @clear="loadList"
        />
        <el-select v-model="query.category" placeholder="全部分类" clearable style="width: 150px;" @change="loadList">
          <el-option label="实时行情" value="QUOTE" />
          <el-option label="日K" value="KLINE" />
          <el-option label="板块" value="SECTOR" />
        </el-select>
        <el-select v-model="query.enabled" placeholder="全部状态" clearable style="width: 130px;" @change="loadList">
          <el-option label="启用" value="true" />
          <el-option label="停用" value="false" />
        </el-select>
        <el-button @click="loadList">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </div>

      <el-table v-loading="loading" :data="list" stripe border size="default">
        <el-table-column prop="sourceKey" label="源 ID" width="180" />
        <el-table-column prop="sourceName" label="名称" min-width="150" />
        <el-table-column prop="category" label="分类" width="110">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ CATEGORY_LABEL[row.category] || row.category }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="level" label="等级" width="80" align="center" />
        <el-table-column prop="host" label="主机" min-width="170" show-overflow-tooltip />
        <el-table-column prop="timeoutMs" label="超时(ms)" width="100" align="right" />
        <el-table-column prop="retryCount" label="重试" width="80" align="right" />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.enabled ? 'success' : 'info'" size="small">
              {{ row.enabled ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button link :type="row.enabled ? 'warning' : 'success'" size="small" @click="handleToggle(row)">
              {{ row.enabled ? '停用' : '启用' }}
            </el-button>
            <el-button link type="primary" size="small" :loading="testingId === row.id" @click="handleTest(row)">
              测试
            </el-button>
            <el-button link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <DataSourceEditDialog
      v-model="dialogVisible"
      :row="editingRow"
      :catalog="catalog"
      @saved="loadList"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'SettingsDataSources' })

import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import DataSourceEditDialog from './DataSourceEditDialog.vue'
import {
  deleteDataSource,
  getDataSourceCatalog,
  getDataSources,
  testDataSource,
  toggleDataSource,
  type DataSourceCatalogItem,
  type DataSourceCategory,
  type DataSourceItem,
  type DataSourceQuery,
} from '@/api/dataSources'

const CATEGORY_LABEL: Record<string, string> = {
  QUOTE: '实时行情',
  KLINE: '日K',
  SECTOR: '板块',
}

const loading = ref(false)
const testingId = ref<number | null>(null)
const list = ref<DataSourceItem[]>([])
const catalog = ref<DataSourceCatalogItem[]>([])
const dialogVisible = ref(false)
const editingRow = ref<DataSourceItem | null>(null)

const query = reactive<DataSourceQuery>({
  keyword: '',
  category: '' as DataSourceCategory | '',
  enabled: '',
})

async function loadList() {
  loading.value = true
  try {
    const res = await getDataSources(query)
    if (res?.code === 0) list.value = res.data || []
  } catch (error) {
    console.warn('[DataSourceManage] 加载列表失败:', error)
  } finally {
    loading.value = false
  }
}

async function loadCatalog() {
  try {
    const res = await getDataSourceCatalog()
    if (res?.code === 0) catalog.value = res.data || []
  } catch (error) {
    // 目录失败不阻断列表（新增时会提示）
    console.warn('[DataSourceManage] 加载目录失败:', error)
  }
}

function handleReset() {
  query.keyword = ''
  query.category = ''
  query.enabled = ''
  loadList()
}

function handleCreate() {
  editingRow.value = null
  dialogVisible.value = true
  if (!catalog.value.length) loadCatalog()
}

function handleEdit(row: DataSourceItem) {
  editingRow.value = row
  dialogVisible.value = true
  if (!catalog.value.length) loadCatalog()
}

async function handleToggle(row: DataSourceItem) {
  try {
    const res = await toggleDataSource(row.id)
    if (res?.code === 0) {
      ElMessage.success(res.data?.enabled ? '已启用' : '已停用')
      await loadList()
    } else {
      ElMessage.error(res?.message || '操作失败')
    }
  } catch (error) {
    console.warn('[DataSourceManage] 切换状态失败:', error)
  }
}

async function handleTest(row: DataSourceItem) {
  testingId.value = row.id
  try {
    const res = await testDataSource(row.id)
    if (res?.code === 0 && res.data) {
      if (res.data.ok) {
        ElMessage.success(`连通正常（${res.data.costMs}ms）`)
      } else {
        ElMessage.error(`连通失败：${res.data.error || '未知错误'}`)
      }
    } else {
      ElMessage.error(res?.message || '测试失败')
    }
  } catch (error) {
    console.warn('[DataSourceManage] 测试失败:', error)
  } finally {
    testingId.value = null
  }
}

async function handleDelete(row: DataSourceItem) {
  try {
    await ElMessageBox.confirm(
      `删除后工作流调用该源会返回 SOURCE_DISABLED 并自动降级到下一个源。确认删除「${row.sourceName}」？`,
      '删除数据源',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    const res = await deleteDataSource(row.id)
    if (res?.code === 0) {
      ElMessage.success('已删除')
      await loadList()
    } else {
      ElMessage.error(res?.message || '删除失败')
    }
  } catch (error) {
    console.warn('[DataSourceManage] 删除失败:', error)
  }
}

onMounted(() => {
  loadList()
  loadCatalog()
})
</script>

<style scoped>
.data-source-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.header-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.title-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--el-color-primary);
}
.title-text {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
</style>
