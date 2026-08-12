<!--
 * skills 管理页面（列表页）
 * 管理 AI 技能清单，支持新增、编辑（版本+1）、删除、启停、搜索、分类筛选
 * 支持查看历史版本并回滚（回滚生成新版本，旧版本保留）
 * 使用基础组件：SearchBar 查询栏、BaseCard、BaseTable 表格、EditDialog 弹窗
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
        <el-button type="primary" size="small" @click="openFormDialog(null)">新增技能</el-button>
      </template>
    </SearchBar>

    <!-- 技能表格 -->
    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="currentPageData"
        :loading="loading"
        show-actions
        :action-width="200"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <!-- 分类列 -->
        <template #col-category="{ row }">
          <el-tag size="small" type="info">{{ row.category }}</el-tag>
        </template>

        <!-- 版本列 -->
        <template #col-version="{ row }">
          <el-tag size="small" type="primary">v{{ row.version }}</el-tag>
        </template>

        <!-- 状态列：开关 -->
        <template #col-enabled="{ row }">
          <el-switch v-model="row.enabled" @change="handleToggle(row)" />
        </template>

        <!-- 空数据 -->
        <template #empty>
          <el-empty description="暂无技能，请点击右上角新增" />
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button size="small" type="primary" text @click="openFormDialog(row)">编辑</el-button>
          <el-button size="small" type="info" text @click="openVersionsDialog(row)">历史版本</el-button>
          <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 新增/编辑弹窗 -->
    <EditDialog
      v-model="dialogVisible"
      :is-edit="isEditing"
      edit-title="编辑技能"
      create-title="新增技能"
      width="560px"
      :columns="1"
      :fields="formFields"
      :model="form"
      :rules="formRules"
      :submitting="saving"
      label-width="100px"
      @confirm="handleFormSave"
      @close="handleFormDialogClosed"
    />

    <!-- 历史版本弹窗 -->
    <el-dialog
      v-model="versionsDialogVisible"
      :title="`历史版本 - ${versionsDialogTitle}`"
      width="680px"
      destroy-on-close
    >
      <el-table :data="versionsList" v-loading="versionsLoading" size="small">
        <el-table-column prop="version" label="版本" width="80">
          <template #default="{ row }">
            <el-tag size="small" type="primary">v{{ row.version }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="changeNote" label="变更说明" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            <span :class="{ 'is-current': row.version === currentVersion }">
              {{ row.changeNote || '—' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="版本时间" min-width="160">
          <template #default="{ row }">
            {{ formatTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button
              size="small"
              type="warning"
              text
              :disabled="row.version === currentVersion"
              @click="handleRollback(row)"
            >回滚</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiSkills' })

import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getAiSkills, createAiSkill, updateAiSkill, toggleAiSkill,
  deleteAiSkill, getAiSkillVersions, rollbackAiSkill,
} from '@/api/aiSkills'
import { SearchBar, BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiSkillRecord } from '@/types'

const list = ref<AiSkillRecord[]>([])
const loading = ref(false)
const saving = ref(false)

/** 查询栏字段配置（分类选项动态取自现有列表） */
const searchFields = computed<FieldConfig[]>(() => [
  { prop: 'searchQuery', label: '技能名称', type: 'input', placeholder: '搜索名称/标识/描述', width: '220px' },
  { prop: 'category', label: '分类', type: 'select', options: categoryOptions.value, placeholder: '全部', width: '150px', clearable: true },
])

/** 分类选项（从列表动态提取） */
const categoryOptions = computed(() => {
  const set = new Set<string>()
  list.value.forEach((item) => item.category && set.add(item.category))
  return Array.from(set).map((c) => ({ label: c, value: c }))
})

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'skillName', label: '技能名称', minWidth: 140 },
  { prop: 'skillKey', label: '标识', minWidth: 140 },
  { prop: 'category', label: '分类', width: 110 },
  { prop: 'path', label: '路径', minWidth: 180, ellipsis: true },
  { prop: 'description', label: '描述', minWidth: 200, ellipsis: true },
  { prop: 'version', label: '版本', width: 80, align: 'center' },
  { prop: 'enabled', label: '状态', width: 90 },
]

/** 分页状态 */
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

function handlePageChange(p: number) {
  page.value = p
}

/** 每页条数变化：重置第一页 */
function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

/** 搜索过滤（前端过滤：关键词 + 分类） */
const filters = ref({ searchQuery: '', category: '', keyword: '' })

const filteredList = computed(() => {
  let result = list.value
  if (filters.value.keyword) {
    const q = filters.value.keyword.toLowerCase()
    result = result.filter((item) =>
      item.skillName?.toLowerCase().includes(q) ||
      item.skillKey?.toLowerCase().includes(q) ||
      item.description?.toLowerCase().includes(q)
    )
  }
  if (filters.value.category) {
    result = result.filter((item) => item.category === filters.value.category)
  }
  return result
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
  filters.value.category = ''
  page.value = 1
}

/** 数据加载后更新总条数 */
watch(filteredList, (data) => {
  total.value = data.length
}, { immediate: true })

async function loadData() {
  loading.value = true
  try {
    const res = await getAiSkills()
    list.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

/** 切换启用状态 */
async function handleToggle(row: AiSkillRecord) {
  try {
    await toggleAiSkill(row.id)
    ElMessage.success(row.enabled ? '已启用' : '已停用')
  } catch {
    row.enabled = !row.enabled
  }
}

/** 弹窗状态 */
const dialogVisible = ref(false)
const isEditing = ref(false)
const form = ref({ skillKey: '', skillName: '', category: 'general', path: '', description: '', content: '', changeNote: '' })
const editingRow = ref<AiSkillRecord | null>(null)

/** 表单字段配置 */
const formFields = computed<FieldConfig[]>(() => [
  { prop: 'skillName', label: '技能名称', type: 'input', placeholder: '如 开发计划生成器' },
  { prop: 'skillKey', label: '技能标识', type: 'input', placeholder: '如 qz-planner，创建后不可修改', disabled: isEditing.value },
  { prop: 'category', label: '分类', type: 'select', placeholder: '选择或输入分类', options: categoryOptions.value.length ? categoryOptions.value : undefined },
  { prop: 'path', label: '路径', type: 'input', placeholder: '如 .trae/skills/qz-planner（选填）' },
  { prop: 'description', label: '描述', type: 'input', placeholder: '技能功能描述（选填）' },
  {
    prop: 'content',
    label: '技能内容',
    type: 'textarea',
    rows: 12,
    placeholder: 'SKILL.md 全文内容，AI 评估时作为数据来源读取（选填）',
  },
  { prop: 'changeNote', label: '变更说明', type: 'input', placeholder: isEditing.value ? '本次修改说明（选填，保存后生成新版本）' : '初始版本说明（选填）' },
])

/** 表单校验规则 */
const formRules = {
  skillName: [{ required: true, message: '技能名称不能为空', trigger: 'blur' }],
  skillKey: [
    { required: true, message: '技能标识不能为空', trigger: 'blur' },
    { pattern: /^[a-zA-Z0-9_-]+$/, message: '只允许字母、数字、下划线、中划线', trigger: 'blur' },
  ],
}

/** 打开新增/编辑弹窗 */
function openFormDialog(row: AiSkillRecord | null) {
  isEditing.value = row !== null
  if (row) {
    editingRow.value = row
    form.value = {
      skillKey: row.skillKey,
      skillName: row.skillName,
      category: row.category || 'general',
      path: row.path || '',
      description: row.description || '',
      content: row.content || '',
      changeNote: '',
    }
  } else {
    editingRow.value = null
    form.value = { skillKey: '', skillName: '', category: 'general', path: '', description: '', content: '', changeNote: '' }
  }
  dialogVisible.value = true
}

function handleFormDialogClosed() {
  form.value = { skillKey: '', skillName: '', category: 'general', path: '', description: '', content: '', changeNote: '' }
  editingRow.value = null
}

/** 保存（新增/编辑） */
async function handleFormSave() {
  saving.value = true
  try {
    if (isEditing.value && editingRow.value) {
      await updateAiSkill(editingRow.value.id, {
        skillName: form.value.skillName,
        category: form.value.category,
        path: form.value.path,
        description: form.value.description,
        content: form.value.content,
        changeNote: form.value.changeNote,
      })
      ElMessage.success('更新成功（已生成新版本）')
    } else {
      await createAiSkill({
        skillKey: form.value.skillKey,
        skillName: form.value.skillName,
        category: form.value.category,
        path: form.value.path,
        description: form.value.description,
        content: form.value.content,
        changeNote: form.value.changeNote,
      })
      ElMessage.success('新增技能成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '操作失败')
  } finally {
    saving.value = false
  }
}

/** 删除技能 */
async function handleDelete(row: AiSkillRecord) {
  try {
    await ElMessageBox.confirm(`确定删除技能「${row.skillName}」吗？历史版本记录将保留。`, '确认删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
    await deleteAiSkill(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/** 历史版本弹窗 */
const versionsDialogVisible = ref(false)
const versionsDialogTitle = ref('')
const versionsList = ref<any[]>([])
const versionsLoading = ref(false)
const currentVersion = ref(0)

async function openVersionsDialog(row: AiSkillRecord) {
  versionsDialogVisible.value = true
  versionsDialogTitle.value = row.skillName
  currentVersion.value = row.version
  await loadVersions(row.id)
}

async function loadVersions(skillId: number) {
  versionsLoading.value = true
  try {
    const res = await getAiSkillVersions(skillId)
    versionsList.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载版本列表失败')
  } finally {
    versionsLoading.value = false
  }
}

/** 回滚到指定版本 */
async function handleRollback(row: any) {
  try {
    await ElMessageBox.confirm(
      `确定回滚到 v${row.version} 吗？当前内容将被覆盖并生成新版本（历史记录保留）。`,
      '确认回滚',
      { type: 'warning', confirmButtonText: '回滚', cancelButtonText: '取消' }
    )
    await rollbackAiSkill(row.skillId, row.version)
    ElMessage.success(`已回滚到 v${row.version}（生成新版本）`)
    versionsDialogVisible.value = false
    await loadData()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '回滚失败')
    }
  }
}

/** 时间格式化 */
function formatTime(time: string) {
  if (!time) return '—'
  const d = new Date(time)
  if (isNaN(d.getTime())) return time
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

onMounted(() => loadData())
</script>

<style scoped>
.is-current {
  font-weight: 600;
}
</style>
