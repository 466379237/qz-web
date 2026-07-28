<!--
 * 常用设置页面（列表页）
 * 展示系统配置项，支持搜索、新增、编辑、删除、启停
 * 使用基础组件：SearchBar 查询栏、BaseTable 表格、EditDialog 弹窗
-->
<template>
  <div>
    <!-- 查询栏 -->
    <SearchBar
      :model="filters"
      :fields="searchFields"
      @search="handleSearch"
      @reset="handleReset"
    >
      <!-- 右侧新增按钮 -->
      <template #extra>
        <el-button type="primary" size="small" @click="openAddDialog">新增配置</el-button>
      </template>
    </SearchBar>

    <!-- 配置表格 -->
    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="currentPageData"
        :loading="loading"
        show-actions
        :action-width="160"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <!-- 分组列：自定义渲染 -->
        <template #col-configGroup="{ row }">
          {{ groupMap[row.configGroup] || row.configGroup }}
        </template>

        <!-- 状态列：开关 -->
        <template #col-enabled="{ row }">
          <el-switch v-model="row.enabled" @change="handleToggle(row)" />
        </template>

        <!-- 空数据 -->
        <template #empty>
          <el-empty description="暂无系统配置" />
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button size="small" type="primary" text @click="openEditDialog(row)">编辑</el-button>
          <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 新增配置弹窗 -->
    <EditDialog
      v-model="addDialogVisible"
      create-title="新增配置"
      width="480px"
      :fields="formFields"
      :model="addForm"
      :rules="formRules"
      :submitting="saving"
      label-width="90px"
      :columns="1"
      @confirm="handleAddSave"
      @close="handleAddDialogClosed"
    />

    <!-- 编辑配置弹窗 -->
    <EditDialog
      v-model="editDialogVisible"
      edit-title="编辑配置"
      width="480px"
      :is-edit="true"
      :fields="editFormFields"
      :model="editForm"
      :rules="formRules"
      :submitting="saving"
      label-width="90px"
      :columns="1"
      @confirm="handleEditSave"
      @close="handleEditDialogClosed"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getSysConfigs, createSysConfig, updateSysConfig, toggleSysConfig, deleteSysConfig } from '@/api/sysConfig'
import { SearchBar, BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'

const configs = ref<any[]>([])
const loading = ref(false)
const saving = ref(false)

/** 分组映射 */
const groupMap: Record<string, string> = {
  system: '系统参数',
  notification: '通知设置',
  grid_trading: '网格交易',
}

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '配置名称', type: 'input', placeholder: '搜索配置名称', width: '200px' },
]

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'configName', label: '配置名称', minWidth: 140 },
  { prop: 'configKey', label: '配置键', minWidth: 140 },
  { prop: 'configValue', label: '配置值', minWidth: 140 },
  { prop: 'configGroup', label: '分组', width: 120 },
  { prop: 'description', label: '说明', minWidth: 160 },
  { prop: 'enabled', label: '状态', width: 100 },
]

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

/** 搜索过滤 */
const filters = ref({ searchQuery: '', keyword: '' })

const filteredList = computed(() => {
  if (!filters.value.keyword) return configs.value
  const q = filters.value.keyword.toLowerCase()
  return configs.value.filter((item) => item.configName?.toLowerCase().includes(q))
})

/** 当前页数据（前端分页） */
const currentPageData = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
  page.value = 1
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
  page.value = 1
}

/** 数据加载后更新总条数 */
watch(filteredList, (list) => {
  total.value = list.length
}, { immediate: true })

async function loadConfigs() {
  loading.value = true
  try {
    const res = await getSysConfigs()
    configs.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

/** 切换启用状态 */
async function handleToggle(row: any) {
  try {
    await toggleSysConfig(row.id)
    ElMessage.success(row.enabled ? '已启用' : '已停用')
  } catch {
    row.enabled = !row.enabled
  }
}

/** 表单校验规则 */
const formRules = {
  configName: [{ required: true, message: '配置名称不能为空', trigger: 'blur' }],
  configKey: [
    { required: true, message: '配置键不能为空', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_]+$/, message: '只允许字母、数字、下划线', trigger: 'blur' },
  ],
  configValue: [{ required: true, message: '配置值不能为空', trigger: 'blur' }],
  configGroup: [{ required: true, message: '请选择分组', trigger: 'change' }],
}

/** 新增表单字段配置 */
const formFields: FieldConfig[] = [
  { prop: 'configName', label: '配置名称', type: 'input', placeholder: '如 同步频率' },
  { prop: 'configKey', label: '配置键', type: 'input', placeholder: '如 sync_interval，字母数字下划线' },
  { prop: 'configValue', label: '配置值', type: 'input', placeholder: '配置值' },
  { prop: 'configGroup', label: '分组', type: 'select', options: [
    { label: '系统参数', value: 'system' },
    { label: '通知设置', value: 'notification' },
    { label: '网格交易', value: 'grid_trading' },
  ] },
  { prop: 'description', label: '说明', type: 'input', placeholder: '配置说明（选填）' },
]

/** 编辑表单字段配置（configKey 禁用） */
const editFormFields: FieldConfig[] = [
  { prop: 'configName', label: '配置名称', type: 'input', placeholder: '配置名称' },
  { prop: 'configKey', label: '配置键', type: 'input', disabled: true },
  { prop: 'configValue', label: '配置值', type: 'input', placeholder: '配置值' },
  { prop: 'configGroup', label: '分组', type: 'select', options: [
    { label: '系统参数', value: 'system' },
    { label: '通知设置', value: 'notification' },
    { label: '网格交易', value: 'grid_trading' },
  ] },
  { prop: 'description', label: '说明', type: 'input', placeholder: '配置说明（选填）' },
]

/** 新增配置 */
const addDialogVisible = ref(false)
const addForm = ref({ configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' })

function openAddDialog() {
  addForm.value = { configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' }
  addDialogVisible.value = true
}

function handleAddDialogClosed() {
  addForm.value = { configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' }
}

async function handleAddSave() {
  saving.value = true
  try {
    await createSysConfig(addForm.value)
    ElMessage.success('新增成功')
    addDialogVisible.value = false
    await loadConfigs()
  } catch (e: any) {
    ElMessage.error(e?.message || '创建失败')
  } finally {
    saving.value = false
  }
}

/** 编辑配置 */
const editDialogVisible = ref(false)
const editForm = ref({ id: 0, configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' })

function openEditDialog(row: any) {
  editForm.value = {
    id: row.id,
    configName: row.configName || '',
    configKey: row.configKey || '',
    configValue: row.configValue || '',
    configGroup: row.configGroup || 'system',
    description: row.description || '',
  }
  editDialogVisible.value = true
}

function handleEditDialogClosed() {
  editForm.value = { id: 0, configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' }
}

async function handleEditSave() {
  saving.value = true
  try {
    await updateSysConfig(editForm.value.id, {
      configName: editForm.value.configName,
      configValue: editForm.value.configValue,
      configGroup: editForm.value.configGroup,
      description: editForm.value.description,
    })
    ElMessage.success('更新成功')
    editDialogVisible.value = false
    await loadConfigs()
  } catch (e: any) {
    ElMessage.error(e?.message || '更新失败')
  } finally {
    saving.value = false
  }
}

/** 删除配置 */
async function handleDelete(row: any) {
  try {
    await ElMessageBox.confirm(`确定删除配置「${row.configName}」吗？`, '确认删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
    await deleteSysConfig(row.id)
    ElMessage.success('删除成功')
    await loadConfigs()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

onMounted(() => loadConfigs())
</script>
