<!--
 * 数据字典 - 详情页
 * 展示指定 Key 下的所有字典值，支持增删启停查
-->
<template>
  <div>
    <!-- 顶部操作栏 -->
    <el-card shadow="never" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; gap: 12px;">
        <el-button @click="goBack">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
        <h2 style="font-size: 16px; font-weight: 500; margin: 0;">{{ pageTitle }}</h2>
        <div style="flex: 1;" />
        <el-form :model="filters" inline size="small" style="margin: 0;">
          <el-form-item>
            <el-input v-model="filters.searchQuery" placeholder="搜索标签或值" clearable style="width: 200px;" @keyup.enter="handleSearch" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="handleSearch">查询</el-button>
            <el-button @click="handleReset">重置</el-button>
          </el-form-item>
        </el-form>
        <el-button type="primary" @click="openDialog(null)">新增字典值</el-button>
      </div>
    </el-card>

    <!-- 字典值表格 -->
    <el-table
      v-loading="loading"
      :data="filteredList"
      stripe
      style="width: 100%; font-size: 13px;"
    >
      <el-table-column prop="dictLabel" label="字典标签" width="140" />
      <el-table-column prop="dictValue" label="字典值" width="140" />
      <el-table-column prop="sort" label="排序" width="70" align="center" />
      <el-table-column label="状态" width="80" align="center">
        <template #default="{ row }">
          <el-switch v-model="row.enabled" @change="handleToggle(row)" />
        </template>
      </el-table-column>
      <el-table-column prop="description" label="描述" min-width="160" />
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button size="small" type="primary" text @click="openDialog(row)">编辑</el-button>
          <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无字典值" />
      </template>
    </el-table>

    <!-- 新增/编辑弹窗 -->
    <el-dialog v-model="dialogVisible" :title="isEditing ? '编辑字典值' : '新增字典值'" width="500px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px" label-position="left" style="padding-right: 20px;">
        <el-form-item label="Key 值">
          <el-input :model-value="dictKey" disabled />
        </el-form-item>
        <el-form-item label="字典标签" prop="dictLabel">
          <el-input v-model="form.dictLabel" placeholder="显示名称，如 银行" />
        </el-form-item>
        <el-form-item label="字典值" prop="dictValue">
          <el-input v-model="form.dictValue" placeholder="存储值，如 BANK" />
        </el-form-item>
        <el-form-item label="排序" prop="sort">
          <el-input-number v-model="form.sort" :min="0" :max="999" />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { getDataDicts, createDataDict, updateDataDict, deleteDataDict, toggleDataDict } from '@/api/dataDict'

/** 字典项 */
interface DataDictItem {
  id: number
  dictName: string | null
  dictKey: string | null
  dictLabel: string
  dictValue: string
  sort: number
  enabled: boolean
  description: string | null
  createdAt: string
  updatedAt: string
}

const route = useRoute()
const router = useRouter()
const dictKey = ref(decodeURIComponent(route.params.dictKey as string))

/** 从 query 参数获取 dictName */
const queryDictName = route.query.dictName as string | undefined

const list = ref<DataDictItem[]>([])
const loading = ref(false)
const filters = ref({ searchQuery: '', keyword: '' })

const dialogVisible = ref(false)
const isEditing = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)

const form = ref({ dictLabel: '', dictValue: '', sort: 0, description: '' })
const formRef = ref<any>(null)
const formRules = {
  dictLabel: [{ required: true, message: '字典标签不能为空', trigger: 'blur' }],
  dictValue: [{ required: true, message: '字典值不能为空', trigger: 'blur' }],
}

/** 页面标题：优先使用 query 传入的 dictName */
const pageTitle = computed(() => {
  if (queryDictName) return `${queryDictName} (${dictKey.value})`
  if (list.value.length > 0 && list.value[0].dictName) return `${list.value[0].dictName} (${dictKey.value})`
  return dictKey.value
})

const filteredList = computed(() => {
  if (!filters.value.keyword) return list.value
  const q = filters.value.keyword.toLowerCase()
  return list.value.filter((item) =>
    item.dictLabel.toLowerCase().includes(q) || item.dictValue.toLowerCase().includes(q)
  )
})

async function loadData() {
  loading.value = true
  try {
    const res = await getDataDicts(dictKey.value)
    list.value = (res.data || []) as DataDictItem[]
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

function goBack() {
  router.push('/settings/data-dict')
}

function openDialog(row: DataDictItem | null) {
  if (row) {
    isEditing.value = true
    editingId.value = row.id
    form.value = { dictLabel: row.dictLabel, dictValue: row.dictValue, sort: row.sort, description: row.description || '' }
  } else {
    isEditing.value = false
    editingId.value = null
    form.value = { dictLabel: '', dictValue: '', sort: 0, description: '' }
  }
  dialogVisible.value = true
}

async function handleSave() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    if (isEditing.value && editingId.value !== null) {
      const res = await updateDataDict(editingId.value, form.value)
      if (res.code !== 0) { ElMessage.error(res.message || '更新失败'); return }
      ElMessage.success('更新成功')
    } else {
      const res = await createDataDict({
        ...form.value,
        dictKey: dictKey.value,
      })
      if (res.code !== 0) { ElMessage.error(res.message || '创建失败'); return }
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '操作失败')
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: DataDictItem) {
  try {
    await ElMessageBox.confirm(`确定删除字典值「${row.dictLabel}」吗？`, '确认删除', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
    await deleteDataDict(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch { /* 用户取消 */ }
}

async function handleToggle(row: DataDictItem) {
  const original = row.enabled
  try {
    await toggleDataDict(row.id)
    ElMessage.success(row.enabled ? '已启用' : '已停用')
  } catch {
    row.enabled = original
    ElMessage.error('操作失败')
  }
}

/** 监听路由参数变化重新加载数据 */
watch(() => route.params.dictKey, (newVal) => {
  if (newVal) {
    dictKey.value = decodeURIComponent(newVal as string)
    loadData()
  }
})

onMounted(() => loadData())
</script>
