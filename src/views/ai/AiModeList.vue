<!--
 * AI 智能体列表页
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
        <el-button type="primary" size="small" @click="openAddDialog">新增智能体</el-button>
      </template>
    </SearchBar>

    <!-- 智能体表格 -->
    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        show-actions
        :action-width="180"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <!-- 智能体名称列：多 Agent 标签 -->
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
          <el-empty description="暂无智能体，请点击右上角新增" />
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
      edit-title="编辑智能体"
      create-title="新增智能体"
      width="760px"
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

      <!-- 多 Agent 角色编辑器（2~8 个，每角色可单独配模型） -->
      <template #field-agentRoles>
        <div class="roles-editor">
          <div v-for="(role, idx) in form.agentRoles" :key="idx" class="role-item">
            <div class="role-head">
              <el-input v-model="role.key" placeholder="标识（如 bull）" size="small" style="width: 130px;" />
              <el-input v-model="role.name" placeholder="角色名（如 多头分析师）" size="small" style="width: 160px;" />
              <el-select
                v-model="role.modelId"
                placeholder="跟随运行模型"
                clearable
                size="small"
                style="width: 160px;"
              >
                <el-option
                  v-for="opt in modelOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>
              <el-button
                size="small"
                type="danger"
                text
                :disabled="form.agentRoles.length <= 2"
                @click="form.agentRoles.splice(idx, 1)"
              >删除</el-button>
            </div>
            <el-input
              v-model="role.systemPrompt"
              type="textarea"
              :rows="2"
              placeholder="该角色的系统提示词"
              size="small"
            />
          </div>
          <el-button size="small" :disabled="form.agentRoles.length >= 8" @click="addRole">
            + 添加角色（{{ form.agentRoles.length }}/8）
          </el-button>
        </div>
      </template>

      <!-- 汇总模型选择 -->
      <template #field-synthModelId>
        <el-select v-model="form.synthModelId" placeholder="跟随运行所选模型" clearable style="width: 100%;">
          <el-option
            v-for="opt in modelOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
      </template>

      <!-- 汇总保留完整输入开关 -->
      <template #field-keepInputInSynth>
        <el-switch v-model="form.keepInputInSynth" />
        <span class="text-muted" style="margin-left: 8px;">开启后汇总步发送完整输入（调试用，更费 token）</span>
      </template>
    </EditDialog>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiModes' })

import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getAiModesPage, createAiMode, updateAiMode, toggleAiMode, deleteAiMode } from '@/api/aiMode'
import { getAiSkills } from '@/api/aiSkills'
import { getAiModels } from '@/api/aiModel'
import { SearchBar, BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiModeRecord, AiAgentRole } from '@/types'

const router = useRouter()
const list = ref<AiModeRecord[]>([])
const loading = ref(false)
const saving = ref(false)

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '智能体名称', type: 'input', placeholder: '搜索智能体名称', width: '200px' },
]

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'modeName', label: '智能体名称', minWidth: 140 },
  { prop: 'id', label: '智能体ID', width: 90, align: 'center' },
  { prop: 'skills', label: '绑定技能', minWidth: 200 },
  { prop: 'description', label: '说明', minWidth: 280, ellipsis: true },
  { prop: 'enabled', label: '状态', width: 90, align: 'center' },
]

/** 分页状态 */
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

/** 搜索过滤状态（keyword 交给后端过滤） */
const filters = ref({ searchQuery: '' })
const keywordRef = ref('')

function handleSearch() {
  keywordRef.value = filters.value.searchQuery
  page.value = 1
  loadModes()
}

function handleReset() {
  filters.value.searchQuery = ''
  keywordRef.value = ''
  page.value = 1
  loadModes()
}

/** 页码切换：更新当前页并重新加载 */
function handlePageChange(p: number) {
  page.value = p
  loadModes()
}

/** 每页条数变化：回到第一页并重新加载 */
function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadModes()
}

/** 表单校验规则 */
const formRules = {
  modeName: [{ required: true, message: '智能体名称不能为空', trigger: 'blur' }],
}

/** 技能下拉选项（来自 ai_skills） */
const skillOptions = computed(() =>
  skillsList.value.map((s) => ({ label: `${s.skillName}（${s.skillKey}）`, value: s.id }))
)

/** 大模型下拉选项（角色/汇总单独配模型用） */
const modelsList = ref<any[]>([])
const modelOptions = computed(() =>
  modelsList.value.map((m) => ({ label: `${m.modelName}（${m.model}）`, value: m.id }))
)

/** 表单字段配置（skillIds/角色编辑器用插槽渲染；多Agent字段按 runMode 动态出现） */
const formFields = computed<FieldConfig[]>(() => {
  const fields: FieldConfig[] = [
    { prop: 'modeName', label: '智能体名称', type: 'input', placeholder: '如 短信解析调试' },
    { prop: 'description', label: '说明', type: 'input', placeholder: '角色：…｜擅长：…｜用途一句话' },
    {
      prop: 'runMode',
      label: '运行方式',
      type: 'select',
      placeholder: '单次调用 / 多Agent',
      options: [
        { label: '单次调用', value: 'single' },
        { label: '多Agent（角色并行+汇总）', value: 'multi_agent' },
      ],
    },
    { prop: 'systemPrompt', label: '系统提示词', type: 'textarea', rows: 6, placeholder: '开篇建议含【AI角色】【擅长领域】【表达-小白可读】；绑定技能内容会自动追加在后；多Agent时为汇总提示词' },
    { prop: 'skillIds', label: '绑定技能', type: 'select', placeholder: '选择要绑定的技能（可多选）' },
  ]
  if (form.value.runMode === 'multi_agent') {
    fields.push(
      { prop: 'agentRoles', label: 'Agent 角色', type: 'select', placeholder: '2~8 个角色' },
      { prop: 'synthModelId', label: '汇总模型', type: 'select', placeholder: '跟随运行所选模型' },
      { prop: 'keepInputInSynth', label: '汇总完整输入', type: 'select', placeholder: '' },
    )
  }
  fields.push(
    { prop: 'temperature', label: '采样温度', type: 'number', placeholder: '默认 0.1', min: 0, max: 2, step: 0.1 },
    { prop: 'maxTokens', label: '输出上限', type: 'number', placeholder: 'tokens，默认 6000，汇总步 ×2', min: 500, step: 500 },
  )
  return fields
})

/** 弹窗状态 */
const dialogVisible = ref(false)
const isEditing = ref(false)

interface ModeForm {
  id: number
  modeName: string
  description: string
  systemPrompt: string
  skillIds: number[]
  runMode: 'single' | 'multi_agent'
  agentRoles: AiAgentRole[]
  synthModelId: number | null
  keepInputInSynth: boolean
  temperature: number | null
  maxTokens: number | null
}

const emptyRole = (): AiAgentRole => ({ key: '', name: '', systemPrompt: '', modelId: null })

const emptyForm = (): ModeForm => ({
  id: 0,
  modeName: '',
  description: '',
  systemPrompt: '',
  skillIds: [],
  runMode: 'single',
  agentRoles: [emptyRole(), emptyRole()],
  synthModelId: null,
  keepInputInSynth: false,
  temperature: null,
  maxTokens: null,
})

const form = ref<ModeForm>(emptyForm())

function addRole() {
  if (form.value.agentRoles.length < 8) form.value.agentRoles.push(emptyRole())
}

/** 加载智能体列表（后端分页＋关键词过滤） */
async function loadModes() {
  loading.value = true
  try {
    const res = await getAiModesPage({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keywordRef.value || undefined,
    })
    list.value = res.data.list || []
    total.value = res.data.total || 0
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
    skillsList.value = (res.data || []) as any[]
  } catch (e: any) {
    ElMessage.error(e?.message || '加载技能失败')
  }
}

/** 大模型列表（角色/汇总单独配模型的下拉数据源） */
async function loadModels() {
  try {
    const res = await getAiModels()
    modelsList.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载模型失败')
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

/** 新增智能体 */
function openAddDialog() {
  isEditing.value = false
  form.value = emptyForm()
  dialogVisible.value = true
}

/** 编辑智能体（skillIds 从逗号串解析；multi_agent 时把 agentConfig JSON 拆回角色编辑器） */
function openEditDialog(row: AiModeRecord) {
  isEditing.value = true
  let agentRoles = [emptyRole(), emptyRole()]
  let synthModelId: number | null = null
  let keepInputInSynth = false
  if (row.agentConfig) {
    try {
      const cfg = JSON.parse(row.agentConfig)
      if (Array.isArray(cfg?.roles) && cfg.roles.length) {
        agentRoles = cfg.roles.map((r: any) => ({
          key: r.key || '',
          name: r.name || '',
          systemPrompt: r.systemPrompt || '',
          modelId: r.modelId ?? null,
        }))
      }
      synthModelId = cfg?.synthModelId ?? null
      keepInputInSynth = !!cfg?.keepInputInSynth
    } catch {
      // 配置损坏时用默认角色，保存时后端会重新校验
    }
  }
  form.value = {
    id: row.id,
    modeName: row.modeName || '',
    description: row.description || '',
    systemPrompt: row.systemPrompt || '',
    skillIds: (row.skillIds || '').split(',').filter(Boolean).map(Number),
    runMode: row.runMode || 'single',
    agentRoles,
    synthModelId,
    keepInputInSynth,
    temperature: row.temperature != null ? Number(row.temperature) : null,
    maxTokens: row.maxTokens != null ? Number(row.maxTokens) : null,
  }
  dialogVisible.value = true
}

function handleFormDialogClosed() {
  form.value = emptyForm()
}

/** 校验多 Agent 角色配置，通过则返回 agentConfig JSON 字符串 */
function buildAgentConfig(): string | null {
  if (form.value.runMode !== 'multi_agent') return null
  const roles = form.value.agentRoles
  if (roles.length < 2 || roles.length > 8) {
    throw new Error('多 Agent 运行方式需要 2~8 个角色')
  }
  const keys = new Set<string>()
  for (const [i, r] of roles.entries()) {
    if (!r.key?.trim()) throw new Error(`第 ${i + 1} 个角色缺少 key`)
    if (!/^[a-z][a-z0-9_]*$/.test(r.key.trim())) {
      throw new Error(`第 ${i + 1} 个角色的 key「${r.key}」只能是小写字母/数字/下划线，且以字母开头`)
    }
    if (keys.has(r.key.trim())) throw new Error(`角色 key「${r.key}」重复`)
    keys.add(r.key.trim())
    if (!r.name?.trim()) throw new Error(`第 ${i + 1} 个角色缺少名称`)
    if (!r.systemPrompt?.trim()) throw new Error(`第 ${i + 1} 个角色缺少系统提示词`)
  }
  return JSON.stringify({
    roles: roles.map((r) => ({
      key: r.key.trim(),
      name: r.name.trim(),
      systemPrompt: r.systemPrompt.trim(),
      ...(r.modelId ? { modelId: r.modelId } : {}),
    })),
    ...(form.value.synthModelId ? { synthModelId: form.value.synthModelId } : {}),
    ...(form.value.keepInputInSynth ? { keepInputInSynth: true } : {}),
  })
}

async function handleFormSave() {
  saving.value = true
  try {
    const payload = {
      modeName: form.value.modeName,
      description: form.value.description,
      systemPrompt: form.value.systemPrompt,
      skillIds: form.value.skillIds,
      runMode: form.value.runMode,
      agentConfig: buildAgentConfig(),
      temperature: form.value.temperature,
      maxTokens: form.value.maxTokens,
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

/** 删除智能体 */
async function handleDelete(row: AiModeRecord) {
  try {
    await ElMessageBox.confirm(`确定删除智能体「${row.modeName}」吗？历史调试记录将保留。`, '确认删除', {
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
  loadModels()
})
</script>

<style scoped>
.text-muted {
  color: var(--text-secondary);
  font-size: 12px;
}

.roles-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.role-item {
  border: 1px solid var(--border-color, #e4e7ed);
  border-radius: 6px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.role-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
