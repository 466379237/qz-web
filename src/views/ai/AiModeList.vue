<!--
 * AI 模式列表页
 * 管理「大模型 + Skills 调试台」的调试配置（名称/说明/系统提示词/绑定技能/启停）
 * 操作：新增 / 编辑 / 启停 / 删除 / 进入调试台（详情页）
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
        <el-button type="primary" size="small" @click="openAddDialog">新增模式</el-button>
      </template>
    </SearchBar>

    <!-- 模式表格 -->
    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="filteredList"
        :loading="loading"
        :show-pagination="false"
        show-actions
        :action-width="180"
      >
        <!-- 模式名称列：多 Agent 标签 -->
        <template #col-modeName="{ row }">
          <span>{{ row.modeName }}</span>
          <el-tag v-if="row.runMode === 'multi_agent'" size="small" type="warning" style="margin-left: 6px;">多Agent</el-tag>
        </template>

        <!-- 绑定技能列 -->
        <template #col-skills="{ row }">
          <el-tag
            v-for="skill in row.skills"
            :key="skill.id"
            size="small"
            type="info"
            style="margin-right: 4px; margin-bottom: 2px;"
          >{{ skill.skillName }}</el-tag>
          <span v-if="!row.skills?.length" class="text-muted">未绑定</span>
        </template>

        <!-- 状态列：开关 -->
        <template #col-enabled="{ row }">
          <el-switch v-model="row.enabled" @change="handleToggle(row)" />
        </template>

        <!-- 空数据 -->
        <template #empty>
          <el-empty description="暂无 AI 模式，请点击右上角新增" />
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button size="small" type="success" text @click="goDebug(row)">调试</el-button>
          <el-button size="small" type="primary" text @click="openEditDialog(row)">编辑</el-button>
          <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 新增/编辑弹窗 -->
    <EditDialog
      v-model="dialogVisible"
      :is-edit="isEditing"
      edit-title="编辑模式"
      create-title="新增模式"
      width="620px"
      :fields="formFields"
      :model="form"
      :rules="formRules"
      :submitting="saving"
      label-width="110px"
      :columns="1"
      @confirm="handleFormSave"
      @close="handleFormDialogClosed"
    >
      <!-- 绑定技能：BaseForm 原生 select 不支持多选，用字段插槽渲染多选 -->
      <template #field-skillIds>
        <el-select
          v-model="form.skillIds"
          multiple
          clearable
          collapse-tags
          placeholder="选择要绑定的技能（可多选）"
          style="width: 100%;"
        >
          <el-option
            v-for="opt in skillOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
      </template>
    </EditDialog>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiModes' })

import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getAiModes, createAiMode, updateAiMode, toggleAiMode, deleteAiMode } from '@/api/aiMode'
import { getAiSkills } from '@/api/aiSkills'
import { SearchBar, BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiModeRecord } from '@/types'

const router = useRouter()
const list = ref<AiModeRecord[]>([])
const loading = ref(false)
const saving = ref(false)

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '模式名称', type: 'input', placeholder: '搜索模式名称', width: '200px' },
]

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'modeName', label: '模式名称', minWidth: 140 },
  { prop: 'id', label: '模式ID', width: 90, align: 'center' },
  { prop: 'skills', label: '绑定技能', minWidth: 200 },
  { prop: 'description', label: '说明', minWidth: 280, ellipsis: true },
  { prop: 'enabled', label: '状态', width: 90, align: 'center' },
]

/** 搜索过滤（前端按名称关键词） */
const filters = ref({ searchQuery: '', keyword: '' })

const filteredList = computed(() => {
  if (!filters.value.keyword) return list.value
  const q = filters.value.keyword.toLowerCase()
  return list.value.filter((item) => item.modeName?.toLowerCase().includes(q))
})

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
}

/** 表单校验规则 */
const formRules = {
  modeName: [{ required: true, message: '模式名称不能为空', trigger: 'blur' }],
}

/** 技能下拉选项（来自 ai_skills） */
const skillOptions = computed(() =>
  skillsList.value.map((s) => ({ label: `${s.skillName}（${s.skillKey}）`, value: s.id }))
)

/** 表单字段配置（skillIds 用插槽渲染多选） */
const formFields: FieldConfig[] = [
  { prop: 'modeName', label: '模式名称', type: 'input', placeholder: '如 短信解析调试' },
  { prop: 'description', label: '说明', type: 'input', placeholder: '角色：…｜擅长：…｜用途一句话' },
  { prop: 'systemPrompt', label: '系统提示词', type: 'textarea', rows: 8, placeholder: '开篇建议含【AI角色】【擅长领域】【表达-小白可读】；绑定技能内容会自动追加在后' },
  { prop: 'skillIds', label: '绑定技能', type: 'select', placeholder: '选择要绑定的技能（可多选）' },
]

/** 弹窗状态 */
const dialogVisible = ref(false)
const isEditing = ref(false)
const form = ref<{ id: number; modeName: string; description: string; systemPrompt: string; skillIds: number[] }>({
  id: 0,
  modeName: '',
  description: '',
  systemPrompt: '',
  skillIds: [],
})

/** 加载模式列表 */
async function loadModes() {
  loading.value = true
  try {
    const res = await getAiModes()
    list.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

/** 技能列表（下拉选项数据源） */
const skillsList = ref<any[]>([])

async function loadSkills() {
  try {
    const res = await getAiSkills()
    skillsList.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载技能失败')
  }
}

/** 切换启用状态 */
async function handleToggle(row: AiModeRecord) {
  try {
    const res = await toggleAiMode(row.id)
    ElMessage.success(res.data?.enabled ? '已启用' : '已停用')
  } catch (e: any) {
    row.enabled = !row.enabled
    ElMessage.error(e?.message || '操作失败')
  }
}

/** 进入调试台（详情页） */
function goDebug(row: AiModeRecord) {
  router.push({ path: '/ai/modes/detail', query: { modeId: row.id } })
}

/** 新增模式 */
function openAddDialog() {
  isEditing.value = false
  form.value = { id: 0, modeName: '', description: '', systemPrompt: '', skillIds: [] }
  dialogVisible.value = true
}

/** 编辑模式（skillIds 从逗号分隔字符串解析为数组） */
function openEditDialog(row: AiModeRecord) {
  isEditing.value = true
  form.value = {
    id: row.id,
    modeName: row.modeName || '',
    description: row.description || '',
    systemPrompt: row.systemPrompt || '',
    skillIds: (row.skillIds || '').split(',').filter(Boolean).map(Number),
  }
  dialogVisible.value = true
}

function handleFormDialogClosed() {
  form.value = { id: 0, modeName: '', description: '', systemPrompt: '', skillIds: [] }
}

async function handleFormSave() {
  saving.value = true
  try {
    const payload = {
      modeName: form.value.modeName,
      description: form.value.description,
      systemPrompt: form.value.systemPrompt,
      skillIds: form.value.skillIds,
    }
    if (isEditing.value) {
      await updateAiMode(form.value.id, payload)
      ElMessage.success('更新成功')
    } else {
      await createAiMode(payload)
      ElMessage.success('新增成功')
    }
    dialogVisible.value = false
    await loadModes()
  } catch (e: any) {
    ElMessage.error(e?.message || (isEditing.value ? '更新失败' : '创建失败'))
  } finally {
    saving.value = false
  }
}

/** 删除模式 */
async function handleDelete(row: AiModeRecord) {
  try {
    await ElMessageBox.confirm(`确定删除模式「${row.modeName}」吗？历史调试记录将保留。`, '确认删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
    await deleteAiMode(row.id)
    ElMessage.success('删除成功')
    await loadModes()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

onMounted(() => {
  loadModes()
  loadSkills()
})
</script>

<style scoped>
.text-muted {
  color: var(--text-secondary);
  font-size: 12px;
}
</style>
