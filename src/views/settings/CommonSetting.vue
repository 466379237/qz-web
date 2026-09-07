<!--
 * 常用设置页面（列表页）
 * 左侧按 configGroup 一级分组导航，右侧展示该组配置项
 * 支持搜索、新增、编辑、删除、启停
-->
<template>
  <div class="common-setting">
    <!-- 左侧一级分组 -->
    <aside class="common-setting__nav">
      <el-menu
        :default-active="activeGroup"
        class="common-setting__menu"
        @select="handleGroupSelect"
      >
        <el-menu-item index="all">
          <span>全部</span>
          <span class="common-setting__badge">{{ configs.length }}</span>
        </el-menu-item>
        <el-menu-item v-for="g in groupList" :key="g.key" :index="g.key">
          <span>{{ g.label }}</span>
          <span class="common-setting__badge">{{ g.count }}</span>
        </el-menu-item>
      </el-menu>
    </aside>

    <!-- 右侧配置列表 -->
    <div class="common-setting__main">
      <SearchBar
        :model="filters"
        :fields="searchFields"
        @search="handleSearch"
        @reset="handleReset"
      >
        <template #extra>
          <el-button type="primary" size="small" @click="openAddDialog">新增配置</el-button>
        </template>
      </SearchBar>

      <BaseCard>
        <BaseTable
          :columns="displayColumns"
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
          <template #col-configGroup="{ row }">
            {{ groupLabel(row.configGroup) }}
          </template>

          <template #col-configValue="{ row }">
            {{ formatConfigValue(row) }}
          </template>

          <template #col-enabled="{ row }">
            <el-switch v-model="row.enabled" @change="handleToggle(row)" />
          </template>

          <template #empty>
            <el-empty description="暂无系统配置" />
          </template>

          <template #action="{ row }">
            <el-button size="small" type="primary" text @click="openEditDialog(row)">编辑</el-button>
            <el-button size="small" type="danger" text @click="handleDelete(row)">删除</el-button>
          </template>
        </BaseTable>
      </BaseCard>
    </div>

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
defineOptions({ name: 'SettingsCommon' })

import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getSysConfigs, createSysConfig, updateSysConfig, toggleSysConfig, deleteSysConfig } from '@/api/sysConfig'
import { getAiModes } from '@/api/aiMode'
import { getAiModels } from '@/api/aiModel'
import { SearchBar, BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { AiModeRecord, AiModelRecord } from '@/types'

/** 复盘管理选用的 AI 模式配置键（值为 ai_modes.id） */
const REVIEW_AI_MODE_CONFIG_KEY = 'review_ai_mode_id'
/** 热点风向选用的 AI 模式配置键 */
const HOTSPOT_AI_MODE_CONFIG_KEY = 'hotspot_ai_mode_id'
/** 热点风向选用的大模型配置键（空=全局默认） */
const HOTSPOT_AI_MODEL_CONFIG_KEY = 'hotspot_ai_model_id'
/** 股票测评选用的 AI 模式配置键 */
const STOCK_EVAL_AI_MODE_CONFIG_KEY = 'stock_eval_ai_mode_id'
/** 股票测评选用的大模型配置键（空=全局默认） */
const STOCK_EVAL_AI_MODEL_CONFIG_KEY = 'stock_eval_ai_model_id'
/** 股票 AI 模式（复盘 / 测评共用） */
const STOCK_AI_MODE_CONFIG_KEY = 'stock_ai_mode_id'
/** ETF 复盘 AI 模式（空则回退股票AI模式） */
const ETF_AI_MODE_CONFIG_KEY = 'etf_ai_mode_id'
/** 可转债复盘 AI 模式（空则回退股票AI模式） */
const CB_AI_MODE_CONFIG_KEY = 'cb_ai_mode_id'
/** 关注事件选用的 AI 模式配置键 */
const EVENT_AI_MODE_CONFIG_KEY = 'event_ai_mode_id'
/** 关注事件选用的大模型配置键（空=全局默认） */
const EVENT_AI_MODEL_CONFIG_KEY = 'event_ai_model_id'
/** 渠道商持仓检查选用的 AI 模式配置键（空则回退股票AI模式） */
const CHANNEL_HOLDING_AI_MODE_CONFIG_KEY = 'channel_holding_ai_mode_id'
/** 渠道商持仓检查选用的大模型配置键（空=全局默认） */
const CHANNEL_HOLDING_AI_MODEL_CONFIG_KEY = 'channel_holding_ai_model_id'

const configs = ref<any[]>([])
const loading = ref(false)
const saving = ref(false)
/** 全部 AI 模式（含停用，用于列表展示名称） */
const aiModes = ref<AiModeRecord[]>([])
/** 全部 AI 大模型（含停用，用于列表展示名称） */
const aiModels = ref<AiModelRecord[]>([])
/** 仅启用中的 AI 模式（用于下拉选择） */
const enabledAiModes = computed(() => aiModes.value.filter((m) => m.enabled))
/** 仅启用中的 AI 大模型 */
const enabledAiModels = computed(() => aiModels.value.filter((m) => m.enabled))

/** 当前选中分组：all 表示全部 */
const activeGroup = ref('all')

/** 已知分组映射（含未知组兜底时用原始 key） */
const GROUP_MAP: Record<string, string> = {
  system: '系统参数',
  notification: '通知设置',
  grid_trading: '网格交易',
  ai: 'AI 设置',
  holding: '持仓成本',
  hotspot: '热点风向',
}

/** 已知分组展示顺序 */
const KNOWN_GROUP_ORDER = ['system', 'notification', 'grid_trading', 'ai', 'holding', 'hotspot']

function groupLabel(key: string) {
  return GROUP_MAP[key] || key
}

/** 左侧分组列表：已知组优先，再追加数据中的未知组 */
const groupList = computed(() => {
  const countByGroup = new Map<string, number>()
  for (const item of configs.value) {
    const g = item.configGroup || 'system'
    countByGroup.set(g, (countByGroup.get(g) || 0) + 1)
  }

  const result: { key: string; label: string; count: number }[] = []
  const seen = new Set<string>()

  for (const key of KNOWN_GROUP_ORDER) {
    seen.add(key)
    result.push({
      key,
      label: groupLabel(key),
      count: countByGroup.get(key) || 0,
    })
  }

  for (const key of countByGroup.keys()) {
    if (seen.has(key)) continue
    result.push({
      key,
      label: groupLabel(key),
      count: countByGroup.get(key) || 0,
    })
  }

  return result
})

/** 分组下拉 options（与 groupMap 同源，含未知组） */
const groupOptions = computed(() =>
  groupList.value.map((g) => ({ label: g.label, value: g.key })),
)

/** 启用中的 AI 模式下拉（config_value 存 id 字符串） */
const enabledAiModeOptions = computed(() =>
  enabledAiModes.value.map((m) => ({ label: m.modeName, value: String(m.id) })),
)

/** 启用中的 AI 大模型下拉；空字符串表示使用全局默认 */
const enabledAiModelOptions = computed(() => [
  { label: '使用全局默认', value: '' },
  ...enabledAiModels.value.map((m) => ({
    label: m.isDefault ? `${m.modelName}（默认）` : m.modelName,
    value: String(m.id),
  })),
])

function isReviewAiModeKey(key?: string) {
  return key === REVIEW_AI_MODE_CONFIG_KEY
}

function isHotspotAiModeKey(key?: string) {
  return key === HOTSPOT_AI_MODE_CONFIG_KEY
}

function isStockEvalAiModeKey(key?: string) {
  return key === STOCK_EVAL_AI_MODE_CONFIG_KEY
}

function isStockAiModeKey(key?: string) {
  return key === STOCK_AI_MODE_CONFIG_KEY
}

function isEtfAiModeKey(key?: string) {
  return key === ETF_AI_MODE_CONFIG_KEY
}

function isCbAiModeKey(key?: string) {
  return key === CB_AI_MODE_CONFIG_KEY
}

function isEventAiModeKey(key?: string) {
  return key === EVENT_AI_MODE_CONFIG_KEY
}

function isEventAiModelKey(key?: string) {
  return key === EVENT_AI_MODEL_CONFIG_KEY
}

function isChannelHoldingAiModeKey(key?: string) {
  return key === CHANNEL_HOLDING_AI_MODE_CONFIG_KEY
}

function isChannelHoldingAiModelKey(key?: string) {
  return key === CHANNEL_HOLDING_AI_MODEL_CONFIG_KEY
}

function isHotspotAiModelKey(key?: string) {
  return key === HOTSPOT_AI_MODEL_CONFIG_KEY
}

function isStockEvalAiModelKey(key?: string) {
  return key === STOCK_EVAL_AI_MODEL_CONFIG_KEY
}

function isAiModeSelectKey(key?: string) {
  return isReviewAiModeKey(key)
    || isHotspotAiModeKey(key)
    || isStockEvalAiModeKey(key)
    || isStockAiModeKey(key)
    || isEtfAiModeKey(key)
    || isCbAiModeKey(key)
    || isEventAiModeKey(key)
    || isChannelHoldingAiModeKey(key)
}

function isOptionalAiModelKey(key?: string) {
  return isHotspotAiModelKey(key)
    || isStockEvalAiModelKey(key)
    || isEventAiModelKey(key)
    || isChannelHoldingAiModelKey(key)
}

function isProtectedAiConfigKey(key?: string) {
  return isAiModeSelectKey(key) || isOptionalAiModelKey(key)
}

/** 列表展示：AI 模式/模型显示名称，其余显示原始值 */
function formatConfigValue(row: { configKey?: string; configValue?: string }) {
  if (isAiModeSelectKey(row.configKey)) {
    const id = String(row.configValue || '')
    const mode = aiModes.value.find((m) => String(m.id) === id)
    if (!mode) return id ? `${id}（模式不存在）` : '未选择'
    return mode.enabled ? mode.modeName : `${mode.modeName}（已停用）`
  }
  if (isOptionalAiModelKey(row.configKey)) {
    const id = String(row.configValue || '').trim()
    if (!id) return '使用全局默认'
    const model = aiModels.value.find((m) => String(m.id) === id)
    if (!model) return `${id}（模型不存在）`
    const name = model.isDefault ? `${model.modelName}（默认）` : model.modelName
    return model.enabled ? name : `${name}（已停用）`
  }
  return row.configValue || ''
}

/** 配置值字段：模式/模型用下拉，其余为文本输入 */
function buildConfigValueField(configKey?: string): FieldConfig {
  if (isAiModeSelectKey(configKey)) {
    return {
      prop: 'configValue',
      label: 'AI模式',
      type: 'select',
      placeholder: enabledAiModeOptions.value.length ? '请选择启用中的AI模式' : '暂无启用中的AI模式',
      options: enabledAiModeOptions.value,
    }
  }
  if (isOptionalAiModelKey(configKey)) {
    return {
      prop: 'configValue',
      label: 'AI模型',
      type: 'select',
      placeholder: '请选择模型，或使用全局默认',
      options: enabledAiModelOptions.value,
    }
  }
  return { prop: 'configValue', label: '配置值', type: 'input', placeholder: '配置值' }
}

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '配置名称', type: 'input', placeholder: '搜索配置名称', width: '200px' },
]

/** 基础表格列 */
const baseColumns: ColumnConfig[] = [
  { prop: 'configName', label: '配置名称', minWidth: 140 },
  { prop: 'configKey', label: '配置键', minWidth: 140 },
  { prop: 'configValue', label: '配置值', minWidth: 140 },
  { prop: 'configGroup', label: '分组', width: 120 },
  { prop: 'description', label: '说明', minWidth: 160 },
  { prop: 'enabled', label: '状态', width: 100 },
]

/** 选中具体分组时隐藏「分组」列 */
const displayColumns = computed(() => {
  if (activeGroup.value === 'all') return baseColumns
  return baseColumns.filter((c) => c.prop !== 'configGroup')
})

/** 分页状态 */
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

function handlePageChange(p: number) {
  page.value = p
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

/** 搜索过滤 */
const filters = ref({ searchQuery: '', keyword: '' })

/** 按当前分组筛选后的列表 */
const groupFilteredConfigs = computed(() => {
  if (activeGroup.value === 'all') return configs.value
  return configs.value.filter((item) => item.configGroup === activeGroup.value)
})

const filteredList = computed(() => {
  if (!filters.value.keyword) return groupFilteredConfigs.value
  const q = filters.value.keyword.toLowerCase()
  return groupFilteredConfigs.value.filter((item) => item.configName?.toLowerCase().includes(q))
})

const currentPageData = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

function handleGroupSelect(key: string) {
  activeGroup.value = key
  page.value = 1
}

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
  page.value = 1
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
  page.value = 1
}

watch(filteredList, (list) => {
  total.value = list.length
}, { immediate: true })

async function loadAiModes() {
  try {
    const res = await getAiModes()
    aiModes.value = res.data || []
  } catch (e: any) {
    // 模式列表失败不阻断配置页，仅影响 AI 模式下拉
    console.warn('加载AI模式失败:', e?.message)
  }
}

async function loadAiModels() {
  try {
    const res = await getAiModels()
    aiModels.value = res.data || []
  } catch (e: any) {
    console.warn('加载AI模型失败:', e?.message)
  }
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

async function handleToggle(row: any) {
  try {
    await toggleSysConfig(row.id)
    ElMessage.success(row.enabled ? '已启用' : '已停用')
  } catch {
    row.enabled = !row.enabled
  }
}

const formRules = computed(() => {
  const valueRequired = !isOptionalAiModelKey(addForm.value.configKey)
    && !isOptionalAiModelKey(editForm.value.configKey)
  return {
    configName: [{ required: true, message: '配置名称不能为空', trigger: 'blur' }],
    configKey: [
      { required: true, message: '配置键不能为空', trigger: 'blur' },
      { pattern: /^[a-zA-Z0-9_]+$/, message: '只允许字母、数字、下划线', trigger: 'blur' },
    ],
    configValue: valueRequired
      ? [{ required: true, message: '配置值不能为空', trigger: 'blur' }]
      : [],
    configGroup: [{ required: true, message: '请选择分组', trigger: 'change' }],
  }
})

/** 新增默认分组：选中具体组用该组，全部时用 system */
function defaultConfigGroup() {
  return activeGroup.value === 'all' ? 'system' : activeGroup.value
}

const addDialogVisible = ref(false)
const addForm = ref({ configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' })

const editDialogVisible = ref(false)
const editForm = ref({ id: 0, configName: '', configKey: '', configValue: '', configGroup: 'system', description: '' })

const formFields = computed<FieldConfig[]>(() => [
  { prop: 'configName', label: '配置名称', type: 'input', placeholder: '如 同步频率' },
  { prop: 'configKey', label: '配置键', type: 'input', placeholder: '如 sync_interval，字母数字下划线' },
  buildConfigValueField(addForm.value.configKey),
  { prop: 'configGroup', label: '分组', type: 'select', options: groupOptions.value },
  { prop: 'description', label: '说明', type: 'input', placeholder: '配置说明（选填）' },
])

const editFormFields = computed<FieldConfig[]>(() => [
  {
    prop: 'configName',
    label: '配置名称',
    type: 'input',
    placeholder: '配置名称',
    disabled: isProtectedAiConfigKey(editForm.value.configKey),
  },
  { prop: 'configKey', label: '配置键', type: 'input', disabled: true },
  buildConfigValueField(editForm.value.configKey),
  {
    prop: 'configGroup',
    label: '分组',
    type: 'select',
    options: groupOptions.value,
    disabled: isProtectedAiConfigKey(editForm.value.configKey),
  },
  { prop: 'description', label: '说明', type: 'input', placeholder: '配置说明（选填）' },
])

/** 新增时填写已知 AI 配置键，自动切到 ai 分组并补默认名称 */
watch(
  () => addForm.value.configKey,
  (key) => {
    if (isReviewAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '复盘AI模式'
    } else if (isHotspotAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '热点风向AI模式'
    } else if (isHotspotAiModelKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '热点风向AI模型'
    } else if (isStockEvalAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '股票测评AI模式'
    } else if (isStockEvalAiModelKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '股票测评AI模型'
    } else if (isStockAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '股票AI模式（复盘/测评共用）'
    } else if (isEventAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '关注事件AI模式'
    } else if (isEventAiModelKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '关注事件AI模型'
    }
  },
)

function openAddDialog() {
  addForm.value = {
    configName: '',
    configKey: '',
    configValue: '',
    configGroup: defaultConfigGroup(),
    description: '',
  }
  addDialogVisible.value = true
}

function handleAddDialogClosed() {
  addForm.value = {
    configName: '',
    configKey: '',
    configValue: '',
    configGroup: defaultConfigGroup(),
    description: '',
  }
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

onMounted(async () => {
  await Promise.all([loadConfigs(), loadAiModes(), loadAiModels()])
})
</script>

<style scoped>
.common-setting {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  min-height: calc(100vh - 56px - 36px);
}

.common-setting__nav {
  width: 180px;
  flex-shrink: 0;
  background: var(--bg-card, #fff);
  border: 1px solid var(--border, #e5e7eb);
  border-radius: 6px;
  overflow: hidden;
}

.common-setting__menu {
  border-right: none;
}

.common-setting__menu :deep(.el-menu-item) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 40px;
  line-height: 40px;
  padding: 0 14px;
  font-size: 13px;
}

.common-setting__badge {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  margin-left: 8px;
}

.common-setting__main {
  flex: 1;
  min-width: 0;
}
</style>
