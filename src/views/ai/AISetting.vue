<!--
 * AI 设置页面（大模型管理列表页）
 * 管理多个大模型配置（名称/API地址/Key/模型名/超时/备注），支持设置默认模型
 * 数据源：ai_models 表，接口 /api/v1/ai-models
 * 规则：
 *  - 首个模型自动设为默认；默认模型至多一个，禁止停用/删除
 *  - 编辑时 API Key 不回填，留空表示不修改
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
        <el-button type="primary" size="small" @click="openAddDialog">新增模型</el-button>
      </template>
    </SearchBar>

    <!-- 模型表格 -->
    <BaseCard>
      <BaseTable
        :columns="columns"
        :data="filteredList"
        :loading="loading"
        :show-pagination="false"
        show-actions
        :action-width="220"
      >
        <!-- 默认标签列 -->
        <template #col-isDefault="{ row }">
          <el-tag v-if="row.isDefault" type="warning" size="small">默认</el-tag>
          <span v-else>---</span>
        </template>

        <!-- 状态列：开关（默认模型禁用） -->
        <template #col-enabled="{ row }">
          <el-switch
            v-model="row.enabled"
            :disabled="row.isDefault"
            @change="handleToggle(row)"
          />
        </template>

        <!-- 空数据 -->
        <template #empty>
          <el-empty description="暂无模型配置，请点击右上角新增" />
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button
            size="small"
            type="success"
            text
            :loading="testingId === row.id"
            @click="handleTest(row)"
          >测试</el-button>
          <el-button v-if="!row.isDefault" size="small" type="primary" text @click="handleSetDefault(row)">
            设默认
          </el-button>
          <el-button size="small" type="primary" text @click="openEditDialog(row)">编辑</el-button>
          <el-button v-if="!row.isDefault" size="small" type="danger" text @click="handleDelete(row)">
            删除
          </el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 新增模型弹窗 -->
    <EditDialog
      v-model="addDialogVisible"
      create-title="新增模型"
      width="520px"
      :fields="addFields"
      :model="addForm"
      :rules="formRules"
      :submitting="saving"
      label-width="110px"
      :columns="1"
      @confirm="handleAddSave"
      @close="handleAddDialogClosed"
    />

    <!-- 编辑模型弹窗（apiKey 留空表示不修改） -->
    <EditDialog
      v-model="editDialogVisible"
      edit-title="编辑模型"
      width="520px"
      :is-edit="true"
      :fields="editFields"
      :model="editForm"
      :rules="formRules"
      :submitting="saving"
      label-width="110px"
      :columns="1"
      @confirm="handleEditSave"
      @close="handleEditDialogClosed"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'AiSettings' })

import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getAiModels, createAiModel, updateAiModel, toggleAiModel, setDefaultAiModel, deleteAiModel, testAiModel } from '@/api/aiModel'
import { SearchBar, BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiModelRecord } from '@/types'

const models = ref<AiModelRecord[]>([])
const loading = ref(false)
const saving = ref(false)

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '模型名称', type: 'input', placeholder: '搜索模型名称/模型名', width: '200px' },
]

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'modelName', label: '模型名称', minWidth: 140 },
  { prop: 'apiUrl', label: 'API 地址', minWidth: 220, ellipsis: true },
  { prop: 'model', label: '模型名', minWidth: 120 },
  { prop: 'apiKey', label: 'API Key', minWidth: 160 },
  { prop: 'timeout', label: '超时(ms)', width: 100 },
  { prop: 'isDefault', label: '默认', width: 80, align: 'center' },
  { prop: 'enabled', label: '状态', width: 90, align: 'center' },
  { prop: 'remark', label: '备注', minWidth: 140, ellipsis: true },
]

/** 搜索过滤 */
const filters = ref({ searchQuery: '', keyword: '' })

const filteredList = computed(() => {
  if (!filters.value.keyword) return models.value
  const q = filters.value.keyword.toLowerCase()
  return models.value.filter(
    (item) => item.modelName?.toLowerCase().includes(q) || item.model?.toLowerCase().includes(q)
  )
})

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
}

/** 表单校验规则（apiKey 在编辑时非必填，新增时必填由字段单独控制） */
const formRules = {
  modelName: [{ required: true, message: '模型名称不能为空', trigger: 'blur' }],
  apiUrl: [{ required: true, message: 'API 地址不能为空', trigger: 'blur' }],
  model: [{ required: true, message: '模型名不能为空', trigger: 'blur' }],
}

/** 新增表单字段（apiKey 必填） */
const addFields: FieldConfig[] = [
  { prop: 'modelName', label: '模型名称', type: 'input', placeholder: '如 DeepSeek-V3' },
  { prop: 'apiUrl', label: 'API 地址', type: 'input', placeholder: '如 https://api.deepseek.com/v1/chat/completions' },
  { prop: 'apiKey', label: 'API Key', type: 'input', placeholder: '模型 API Key' },
  { prop: 'model', label: '模型名', type: 'input', placeholder: '如 deepseek-chat' },
  { prop: 'timeout', label: '超时(ms)', type: 'number', placeholder: '请求超时，默认 10000', min: 1000, step: 1000 },
  { prop: 'priceInput', label: '输入单价', type: 'number', placeholder: '元/百万tokens，留空不计成本', min: 0, step: 0.1 },
  { prop: 'priceOutput', label: '输出单价', type: 'number', placeholder: '元/百万tokens，留空不计成本', min: 0, step: 0.1 },
  { prop: 'remark', label: '备注', type: 'input', placeholder: '备注说明（选填）' },
]

/** 编辑表单字段（apiKey 不回填，留空表示不修改） */
const editFields: FieldConfig[] = [
  { prop: 'modelName', label: '模型名称', type: 'input', placeholder: '模型名称' },
  { prop: 'apiUrl', label: 'API 地址', type: 'input', placeholder: 'API 地址' },
  { prop: 'apiKey', label: 'API Key', type: 'input', placeholder: '留空则不修改原 Key' },
  { prop: 'model', label: '模型名', type: 'input', placeholder: '模型名' },
  { prop: 'timeout', label: '超时(ms)', type: 'number', placeholder: '请求超时，默认 10000', min: 1000, step: 1000 },
  { prop: 'priceInput', label: '输入单价', type: 'number', placeholder: '元/百万tokens，留空不计成本', min: 0, step: 0.1 },
  { prop: 'priceOutput', label: '输出单价', type: 'number', placeholder: '元/百万tokens，留空不计成本', min: 0, step: 0.1 },
  { prop: 'remark', label: '备注', type: 'input', placeholder: '备注说明（选填）' },
]

/** 加载模型列表 */
async function loadModels() {
  loading.value = true
  try {
    const res = await getAiModels()
    models.value = res.data || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

/** 切换启用状态（默认模型后端会拒绝，前端已禁用开关） */
async function handleToggle(row: AiModelRecord) {
  try {
    const res = await toggleAiModel(row.id)
    ElMessage.success(res.data?.enabled ? '已启用' : '已停用')
  } catch (e: any) {
    row.enabled = !row.enabled
    ElMessage.error(e?.message || '操作失败')
  }
}

/** 测试模型连通性（正在测试的模型 id，控制按钮 loading） */
const testingId = ref<number | null>(null)

async function handleTest(row: AiModelRecord) {
  testingId.value = row.id
  try {
    const res = await testAiModel(row.id)
    if (res.code !== 0) {
      // 业务失败（HTTP 200 + code≠0），弹窗展示详细错误便于排查
      ElMessageBox.alert(res.message || '测试失败', '测试失败', {
        type: 'error',
        confirmButtonText: '知道了',
      })
      return
    }
    ElMessage.success(`连接正常：${res.data?.reply || '模型已响应'}`)
  } catch (e: any) {
    // HTTP 层错误（拦截器已统一提示），此处兜底
    ElMessage.error(e?.message || '测试失败')
  } finally {
    testingId.value = null
  }
}

/** 设置默认模型 */
async function handleSetDefault(row: AiModelRecord) {
  try {
    await ElMessageBox.confirm(`确定将「${row.modelName}」设为默认模型吗？切换后 LLM 调用将使用该模型。`, '设置默认模型', {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消',
    })
    await setDefaultAiModel(row.id)
    ElMessage.success('已设为默认模型')
    await loadModels()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '设置失败')
    }
  }
}

/** 新增模型 */
const addDialogVisible = ref(false)
const emptyModelForm = () => ({
  modelName: '', apiUrl: '', apiKey: '', model: '', timeout: 10000,
  priceInput: null as number | null, priceOutput: null as number | null, remark: '',
})
const addForm = ref(emptyModelForm())

function openAddDialog() {
  addForm.value = emptyModelForm()
  addDialogVisible.value = true
}

function handleAddDialogClosed() {
  addForm.value = emptyModelForm()
}

async function handleAddSave() {
  // 新增时 API Key 必填（编辑时留空表示不修改，故 rules 不统一强制）
  if (!addForm.value.apiKey) {
    ElMessage.warning('请输入 API Key')
    return
  }
  saving.value = true
  try {
    await createAiModel({ ...addForm.value })
    ElMessage.success('新增成功')
    addDialogVisible.value = false
    await loadModels()
  } catch (e: any) {
    ElMessage.error(e?.message || '创建失败')
  } finally {
    saving.value = false
  }
}

/** 编辑模型（apiKey 留空表示不修改原 Key） */
const editDialogVisible = ref(false)
const editForm = ref({ id: 0, ...emptyModelForm() })

function openEditDialog(row: AiModelRecord) {
  editForm.value = {
    id: row.id,
    modelName: row.modelName || '',
    apiUrl: row.apiUrl || '',
    apiKey: '', // 不回填 Key
    model: row.model || '',
    timeout: row.timeout || 10000,
    priceInput: row.priceInput != null ? Number(row.priceInput) : null,
    priceOutput: row.priceOutput != null ? Number(row.priceOutput) : null,
    remark: row.remark || '',
  }
  editDialogVisible.value = true
}

function handleEditDialogClosed() {
  editForm.value = { id: 0, ...emptyModelForm() }
}

async function handleEditSave() {
  saving.value = true
  try {
    await updateAiModel(editForm.value.id, {
      modelName: editForm.value.modelName,
      apiUrl: editForm.value.apiUrl,
      apiKey: editForm.value.apiKey,
      model: editForm.value.model,
      timeout: editForm.value.timeout,
      priceInput: editForm.value.priceInput,
      priceOutput: editForm.value.priceOutput,
      remark: editForm.value.remark,
    })
    ElMessage.success('更新成功')
    editDialogVisible.value = false
    await loadModels()
  } catch (e: any) {
    ElMessage.error(e?.message || '更新失败')
  } finally {
    saving.value = false
  }
}

/** 删除模型（默认模型后端会拒绝） */
async function handleDelete(row: AiModelRecord) {
  try {
    await ElMessageBox.confirm(`确定删除模型「${row.modelName}」吗？`, '确认删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
    await deleteAiModel(row.id)
    ElMessage.success('删除成功')
    await loadModels()
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

onMounted(() => loadModels())
</script>
