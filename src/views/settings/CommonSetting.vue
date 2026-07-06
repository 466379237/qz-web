<!--
 * 常用设置页面（列表页）
 * 展示系统配置项，支持搜索、新增、编辑、删除、启停
-->
<template>
  <div>
    <!-- 查询栏 -->
    <el-card shadow="never" style="margin-bottom: 16px;">
      <el-form :model="filters" inline size="small">
        <el-form-item label="配置名称">
          <el-input v-model="filters.searchQuery" placeholder="搜索配置名称" clearable style="width: 200px;" @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
        <el-form-item style="margin-left: auto;">
          <el-button type="primary" @click="openAddDialog">新增配置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 配置表格 -->
    <el-card shadow="never">
      <el-table v-loading="loading" :data="filteredList" stripe style="width: 100%; font-size: 13px;">
        <el-table-column prop="configName" label="配置名称" min-width="140" />
        <el-table-column prop="configKey" label="配置键" min-width="140" />
        <el-table-column prop="configValue" label="配置值" min-width="140" />
        <el-table-column prop="configGroup" label="分组" width="120">
          <template #default="{ row }">
            {{ groupMap[row.configGroup] || row.configGroup }}
          </template>
        </el-table-column>
        <el-table-column prop="description" label="说明" min-width="160" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-switch v-model="row.enabled" @change="handleToggle(row)" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" text @click="openEditDialog(row)">编辑</el-button>
            <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无系统配置" />
        </template>
      </el-table>
    </el-card>

    <!-- 新增配置弹窗 -->
    <el-dialog v-model="addDialogVisible" title="新增配置" width="480px" :close-on-click-modal="false" @closed="handleAddDialogClosed">
      <el-form ref="addFormRef" :model="addForm" :rules="formRules" label-width="90px" label-position="left" style="padding-right: 20px;">
        <el-form-item label="配置名称" prop="configName">
          <el-input v-model="addForm.configName" placeholder="如 同步频率" />
        </el-form-item>
        <el-form-item label="配置键" prop="configKey">
          <el-input v-model="addForm.configKey" placeholder="如 sync_interval，字母数字下划线" />
        </el-form-item>
        <el-form-item label="配置值" prop="configValue">
          <el-input v-model="addForm.configValue" placeholder="配置值" />
        </el-form-item>
        <el-form-item label="分组" prop="configGroup">
          <el-select v-model="addForm.configGroup" placeholder="选择分组" style="width: 100%;">
            <el-option label="系统参数" value="system" />
            <el-option label="通知设置" value="notification" />
          </el-select>
        </el-form-item>
        <el-form-item label="说明" prop="description">
          <el-input v-model="addForm.description" placeholder="配置说明（选填）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleAddSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- 编辑配置弹窗 -->
    <el-dialog v-model="editDialogVisible" title="编辑配置" width="480px" :close-on-click-modal="false" @closed="handleEditDialogClosed">
      <el-form ref="editFormRef" :model="editForm" :rules="formRules" label-width="90px" label-position="left" style="padding-right: 20px;">
        <el-form-item label="配置名称" prop="configName">
          <el-input v-model="editForm.configName" placeholder="配置名称" />
        </el-form-item>
        <el-form-item label="配置键">
          <el-input :model-value="editForm.configKey" disabled />
        </el-form-item>
        <el-form-item label="配置值" prop="configValue">
          <el-input v-model="editForm.configValue" placeholder="配置值" />
        </el-form-item>
        <el-form-item label="分组" prop="configGroup">
          <el-select v-model="editForm.configGroup" placeholder="选择分组" style="width: 100%;">
            <el-option label="系统参数" value="system" />
            <el-option label="通知设置" value="notification" />
          </el-select>
        </el-form-item>
        <el-form-item label="说明" prop="description">
          <el-input v-model="editForm.description" placeholder="配置说明（选填）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleEditSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getSysConfigs, createSysConfig, updateSysConfig, toggleSysConfig, deleteSysConfig } from '@/api/sysConfig'

const configs = ref<any[]>([])
const loading = ref(false)
const saving = ref(false)

/** 分组映射 */
const groupMap: Record<string, string> = {
  system: '系统参数',
  notification: '通知设置',
}

/** 搜索过滤 */
const filters = ref({ searchQuery: '', keyword: '' })

const filteredList = computed(() => {
  if (!filters.value.keyword) return configs.value
  const q = filters.value.keyword.toLowerCase()
  return configs.value.filter((item) => item.configName?.toLowerCase().includes(q))
})

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
}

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

// === 表单校验规则 ===
const formRules = {
  configName: [{ required: true, message: '配置名称不能为空', trigger: 'blur' }],
  configKey: [
    { required: true, message: '配置键不能为空', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_]+$/, message: '只允许字母、数字、下划线', trigger: 'blur' },
  ],
  configValue: [{ required: true, message: '配置值不能为空', trigger: 'blur' }],
  configGroup: [{ required: true, message: '请选择分组', trigger: 'change' }],
}

// === 新增配置 ===
const addDialogVisible = ref(false)
const addFormRef = ref<any>(null)
const addForm = ref({ configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' })

function openAddDialog() {
  addForm.value = { configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' }
  addDialogVisible.value = true
}

function handleAddDialogClosed() {
  addForm.value = { configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' }
  addFormRef.value?.clearValidate()
}

async function handleAddSave() {
  const valid = await addFormRef.value.validate().catch(() => false)
  if (!valid) return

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

// === 编辑配置 ===
const editDialogVisible = ref(false)
const editFormRef = ref<any>(null)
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
  editFormRef.value?.clearValidate()
}

async function handleEditSave() {
  const valid = await editFormRef.value.validate().catch(() => false)
  if (!valid) return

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

// === 删除配置 ===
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
  } catch { /* 用户取消 */ }
}

onMounted(() => loadConfigs())
</script>
