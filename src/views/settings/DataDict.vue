<!--
 * 数据字典 - 类目列表页
 * 展示所有字典类型，支持增删启停查和勾选批量操作
-->
<template>
  <div>
    <!-- 查询栏 -->
    <el-card shadow="never" style="margin-bottom: 16px;">
      <el-form :model="filters" inline size="small">
        <el-form-item label="字典名称">
          <el-input v-model="filters.searchQuery" placeholder="搜索字典名称" clearable style="width: 200px;" @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
        <el-form-item style="margin-left: auto;">
          <el-button type="primary" @click="openFormDialog(null)">新增类目</el-button>
        </el-form-item>
        <template v-if="selectedKeys.length > 0">
          <el-form-item>
            <el-button @click="handleBatchToggle(true)">启用</el-button>
            <el-button @click="handleBatchToggle(false)">停用</el-button>
            <el-button type="danger" @click="handleBatchDelete">删除</el-button>
            <span style="font-size: 12px; color: var(--text-secondary); margin-left: 8px;">已选 {{ selectedKeys.length }} 项</span>
          </el-form-item>
        </template>
      </el-form>
    </el-card>

    <!-- 类目表格 -->
    <el-table
      ref="tableRef"
      v-loading="loading"
      :data="filteredList"
      stripe
      style="width: 100%; font-size: 13px;"
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="45" />
      <el-table-column label="字典名称" min-width="140">
        <template #default="{ row }">
          <el-link type="primary" :underline="false" @click.stop="goToDetail(row)">{{ row.dictName }}</el-link>
        </template>
      </el-table-column>
      <el-table-column prop="dictKey" label="Key 值" min-width="130" />
      <el-table-column prop="itemCount" label="项数" width="70" align="center" />
      <el-table-column prop="enabledCount" label="启用数" width="70" align="center" />
      <el-table-column label="状态" width="120" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.enabledCount === row.itemCount" type="success" size="small">全部启用</el-tag>
          <el-tag v-else-if="row.enabledCount === 0" type="danger" size="small">全部停用</el-tag>
          <el-tag v-else type="warning" size="small">部分启用</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="200" fixed="right" @click.stop>
        <template #default="{ row }">
          <el-button size="small" type="primary" text @click.stop="openFormDialog(row)">编辑</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无字典类型" />
      </template>
    </el-table>

    <!-- 新增/编辑类目弹窗 -->
    <el-dialog v-model="dialogVisible" :title="isEditing ? '编辑类目' : '新增类目'" width="420px" :close-on-click-modal="false" @closed="handleFormDialogClosed">
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="90px" label-position="left" style="padding-right: 20px;">
        <el-form-item label="字典名称" prop="dictName">
          <el-input v-model="form.dictName" placeholder="如 行业分类" />
        </el-form-item>
        <el-form-item label="Key 值" prop="dictKey">
          <el-input v-model="form.dictKey" :disabled="isEditing" placeholder="如 industry_cat，下拉框引用标识" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleFormSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getDataDictTypesSummary, deleteDataDictType, toggleDataDictType, createDataDictType, updateDataDictTypeName } from '@/api/dataDict'

/** 类型汇总 */
interface DictTypeSummary {
  dictName: string | null
  dictKey: string | null
  itemCount: number
  enabledCount: number
}

const router = useRouter()

const list = ref<DictTypeSummary[]>([])
const loading = ref(false)
const filters = ref({ searchQuery: '', keyword: '' })
const selectedKeys = ref<string[]>([])

// 统一弹窗
const dialogVisible = ref(false)
const isEditing = ref(false)
const formRef = ref<any>(null)
const form = ref({ dictName: '', dictKey: '' })
const formRules = {
  dictName: [{ required: true, message: '字典名称不能为空', trigger: 'blur' }],
  dictKey: [
    { required: true, message: 'Key 值不能为空', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_]+$/, message: '只允许字母、数字、下划线', trigger: 'blur' },
  ],
}
const editingRow = ref<DictTypeSummary | null>(null)

const saving = ref(false)

const filteredList = computed(() => {
  if (!filters.value.keyword) return list.value
  const q = filters.value.keyword.toLowerCase()
  return list.value.filter((item) =>
    item.dictName?.toLowerCase().includes(q) || item.dictKey?.toLowerCase().includes(q)
  )
})

async function loadData() {
  loading.value = true
  try {
    const res = await getDataDictTypesSummary()
    list.value = (res.data || []) as DictTypeSummary[]
  } catch (e: any) {
    ElMessage.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
}

function handleSelectionChange(rows: any[]) {
  selectedKeys.value = rows.map(r => r.dictKey)
}

async function handleBatchToggle(enabled: boolean) {
  try {
    await ElMessageBox.confirm(`确定${enabled ? '启用' : '停用'}选中的 ${selectedKeys.value.length} 个类目吗？`, '批量操作', { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' })
    for (const dictKey of selectedKeys.value) {
      await toggleDataDictType(dictKey)
    }
    ElMessage.success(`已${enabled ? '启用' : '停用'} ${selectedKeys.value.length} 个类目`)
    await loadData()
  } catch { /* 用户取消 */ }
}

async function handleBatchDelete() {
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedKeys.value.length} 个类目吗？`, '批量删除', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
    for (const dictKey of selectedKeys.value) {
      await deleteDataDictType(dictKey)
    }
    ElMessage.success('删除成功')
    selectedKeys.value = []
    await loadData()
  } catch { /* 用户取消 */ }
}

function goToDetail(row: DictTypeSummary) {
  // 使用 dictKey 作为路由参数，附加 dictName 和 dictKey 查询参数确保详情页标题显示正确
  router.push({
    path: `/settings/data-dict/${encodeURIComponent(row.dictKey || '')}`,
    query: { dictName: row.dictName || '', dictKey: row.dictKey || '' }
  })
}

// === 统一弹窗：新增/编辑 ===
function openFormDialog(row: DictTypeSummary | null) {
  isEditing.value = row !== null
  if (row) {
    editingRow.value = row
    form.value = { dictName: row.dictName || '', dictKey: row.dictKey || '' }
  } else {
    editingRow.value = null
    form.value = { dictName: '', dictKey: '' }
  }
  dialogVisible.value = true
}

function handleFormDialogClosed() {
  form.value = { dictName: '', dictKey: '' }
  editingRow.value = null
  formRef.value?.clearValidate()
}

async function handleFormSave() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    if (isEditing.value && editingRow.value) {
      const res = await updateDataDictTypeName(editingRow.value.dictKey || '', form.value.dictName)
      if (res.code !== 0) {
        ElMessage.error(res.message || '更新失败')
        return
      }
      ElMessage.success('更新成功')
    } else {
      const res = await createDataDictType(form.value.dictName, form.value.dictKey)
      if (res.code !== 0) {
        ElMessage.error(res.message || '创建失败')
        return
      }
      ElMessage.success('新增类目成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '操作失败')
  } finally {
    saving.value = false
  }
}

onMounted(() => loadData())
</script>
