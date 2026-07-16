<!--
 * 数据字典 - 类目列表页
 * 展示所有字典类型，支持增删启停查和勾选批量操作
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
        <el-button type="primary" size="small" @click="openFormDialog(null)">新增类目</el-button>
      </template>

      <!-- 批量操作区 -->
      <template v-if="selectedKeys.length > 0" #bottom>
        <div style="display: flex; gap: 8px; align-items: center; padding-top: 8px;">
          <el-button size="small" @click="handleBatchToggle(true)">启用</el-button>
          <el-button size="small" @click="handleBatchToggle(false)">停用</el-button>
          <el-button size="small" type="danger" @click="handleBatchDelete">删除</el-button>
          <span style="font-size: 12px; color: var(--text-secondary);">已选 {{ selectedKeys.length }} 项</span>
        </div>
      </template>
    </SearchBar>

    <!-- 类目表格（保留原生 el-table 以支持批量勾选） -->
    <BaseCard>
      <el-table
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
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" text @click.stop="openFormDialog(row)">编辑</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无字典类型" />
        </template>
      </el-table>
    </BaseCard>

    <!-- 新增/编辑类目弹窗 -->
    <div class="dict-edit-dialog">
      <EditDialog
      v-model="dialogVisible"
      :is-edit="isEditing"
      edit-title="编辑类目"
      create-title="新增类目"
      width="60%"
      :fields="formFields"
      :model="form"
      :rules="formRules"
      :submitting="saving"
      label-width="90px"
      @confirm="handleFormSave"
      @close="handleFormDialogClosed"
    />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getDataDictTypesSummary, deleteDataDictType, toggleDataDictType, createDataDictType, updateDataDictTypeName } from '@/api/dataDict'
import { SearchBar, BaseCard, EditDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'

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

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '字典名称', type: 'input', placeholder: '搜索字典名称', width: '200px' },
]

/** 表格列配置（保留原生 el-table，因需支持批量勾选） */

/** 弹窗状态 */
const dialogVisible = ref(false)
const isEditing = ref(false)
const form = ref({ dictName: '', dictKey: '' })
const editingRow = ref<DictTypeSummary | null>(null)
const saving = ref(false)

/** 表单字段配置 */
const formFields = computed<FieldConfig[]>(() => [
  { prop: 'dictName', label: '字典名称', type: 'input', placeholder: '如 行业分类' },
  { prop: 'dictKey', label: 'Key 值', type: 'input', placeholder: '如 industry_cat，下拉框引用标识', disabled: isEditing.value },
])

/** 表单校验规则 */
const formRules = {
  dictName: [{ required: true, message: '字典名称不能为空', trigger: 'blur' }],
  dictKey: [
    { required: true, message: 'Key 值不能为空', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_]+$/, message: '只允许字母、数字、下划线', trigger: 'blur' },
  ],
}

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

/** 处理勾选行变化 */
function handleSelectionChange(rows: any[]) {
  selectedKeys.value = rows.map(r => r.dictKey)
}

/** 批量操作：启用/停用 */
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

/** 批量删除 */
async function handleBatchDelete() {
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedKeys.value.length} 个类目吗？`, '批量删除', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
    for (const dictKey of selectedKeys.value) {
      await deleteDataDictType(dictKey)
    }
    ElMessage.success('删除成功')
    selectedKeys.value = []
    await loadData()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/** 跳转详情页 */
function goToDetail(row: DictTypeSummary) {
  router.push({
    path: `/settings/data-dict/${encodeURIComponent(row.dictKey || '')}`,
    query: { dictName: row.dictName || '', dictKey: row.dictKey || '' }
  })
}

/** 打开新增/编辑弹窗 */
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
}

/** 保存（新增/编辑） */
async function handleFormSave() {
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

<style scoped>
/* 编辑弹窗输入框最小宽度，防止列宽过窄 */
.dict-edit-dialog :deep(.el-input__wrapper) {
  min-width: 100px;
}
</style>
