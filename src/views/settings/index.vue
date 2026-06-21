<!--
 * 系统设置模块 - 仅信号来源管理
 * 后端无 export、device 相关接口
-->
<template>
  <div>
    <el-card shadow="never">
      <template #header>
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <span style="font-size: 14px; font-weight: 500;">信号来源管理</span>
          <el-button size="small" type="primary" @click="showCreate">新增来源</el-button>
        </div>
      </template>
      <el-table :data="sources" v-loading="loading" stripe style="width: 100%; font-size: 13px;">
        <el-table-column prop="sourceName" label="来源名称" width="120" />
        <el-table-column prop="sourcePhone" label="来源号码" width="130" />
        <el-table-column prop="keywordPattern" label="关键词模板" min-width="180" />
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <el-switch v-model="row.enabled" @change="handleToggle(row)" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="showEdit(row)">编辑</el-button>
            <el-button size="small" text type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <SourceDialog v-model="dialogVisible" :source="editingSource" @confirm="handleConfirm" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { getSignalSources, createSignalSource, updateSignalSource, deleteSignalSource } from '@/api/signal'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { SignalSource } from '@/types'
import SourceDialog from './SourceDialog.vue'

const sources = ref<SignalSource[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const editingSource = ref<SignalSource | null>(null)

onMounted(() => fetchSources())

async function fetchSources() {
  loading.value = true
  try {
    const res = await getSignalSources()
    sources.value = res.data
  } finally {
    loading.value = false
  }
}

function showCreate() {
  editingSource.value = null
  dialogVisible.value = true
}

function showEdit(row: SignalSource) {
  editingSource.value = row
  dialogVisible.value = true
}

async function handleConfirm(data: Partial<SignalSource>) {
  try {
    if (editingSource.value) {
      await updateSignalSource(editingSource.value.id, data)
      ElMessage.success('更新成功')
    } else {
      await createSignalSource(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await fetchSources()
  } catch { /* ignore */ }
}

async function handleToggle(row: SignalSource) {
  try {
    await updateSignalSource(row.id, { enabled: row.enabled })
    ElMessage.success(row.enabled ? '已启用' : '已禁用')
  } catch {
    row.enabled = !row.enabled
  }
}

async function handleDelete(row: SignalSource) {
  try {
    await ElMessageBox.confirm(`确定删除信号来源「${row.sourceName}」吗？`, '确认删除')
    await deleteSignalSource(row.id)
    ElMessage.success('删除成功')
    await fetchSources()
  } catch { /* cancelled */ }
}
</script>
