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

    <!-- 右侧首页配置：专属卡片顺序排序面板 -->
    <div v-if="activeGroup === 'home'" class="common-setting__main common-setting__main--home">
      <el-alert
        type="info"
        show-icon
        :closable="false"
        class="home-config-hint"
        title="直接用鼠标拖拽行调整顺序，拖入哪行该行即高亮；普通卡前 3 张 3 列并排，「临近止损」独占整行三卡，其余 2 列瀑布流。调整后点击「保存顺序」生效。"
      />
      <BaseCard title="卡片顺序" class="home-config-panel">
        <ul ref="homeSortableListRef" class="home-config-panel__list">
          <li
            v-for="(id, index) in homeOrder"
            :key="id"
            :data-id="id"
            class="home-config-panel__item"
            :class="{
              'home-config-panel__item--featured': !isHomeRowGroup(id) && isHomeFeaturedIndex(index),
              'home-config-panel__item--row-group': isHomeRowGroup(id),
            }"
          >
            <el-icon class="home-config-panel__drag" title="拖拽调整顺序"><Rank /></el-icon>
            <span class="home-config-panel__index">{{ index + 1 }}</span>
            <el-switch
              :model-value="isHomeCardEnabled(id)"
              size="small"
              :loading="saving"
              inline-prompt
              :active-text="'启用'"
              :inactive-text="'停用'"
              @update:model-value="(v: boolean) => handleHomeToggleCard(id, v)"
            />
            <span class="home-config-panel__name">{{ homeCardName(id) }}</span>
            <span v-if="isHomeRowGroup(id)" class="home-config-panel__badge home-config-panel__badge--row-group">整行</span>
            <span v-else-if="isHomeFeaturedIndex(index)" class="home-config-panel__badge">3 列</span>
            <span class="home-config-panel__actions">
              <el-button
                size="small"
                text
                :disabled="index === 0"
                :loading="saving"
                @click="handleHomeMoveUp(index)"
              >上移</el-button>
              <el-button
                size="small"
                text
                :disabled="index === homeOrder.length - 1"
                :loading="saving"
                @click="handleHomeMoveDown(index)"
              >下移</el-button>
            </span>
          </li>
        </ul>
        <template #footer>
          <span class="home-config-panel__legend">普通卡前 3 项标记「3 列」，第 4 项起进入 2 列瀑布流；「临近止损」为整行三卡（空档位自动隐藏）。开关控制卡片在首页是否展示，停用卡片不在首页渲染。</span>
          <span class="home-config-panel__ops">
            <el-button size="small" :loading="saving" @click="handleHomeToggleAll(true)">全部启用</el-button>
            <el-button size="small" :loading="saving" @click="handleHomeToggleAll(false)">全部停用</el-button>
            <el-button size="small" @click="resetHomeOrder">恢复默认</el-button>
            <el-button
              size="small"
              type="primary"
              :loading="saving"
              @click="saveHomeOrder"
            >保存</el-button>
          </span>
        </template>
      </BaseCard>
    </div>

    <!-- 右侧外观设置：系统主题色（全系统统一，走专属面板而非通用配置列表） -->
    <div v-else-if="activeGroup === 'appearance'" class="common-setting__main common-setting__main--appearance">
      <el-alert
        type="info"
        show-icon
        :closable="false"
        class="appearance-hint"
        title="主题色为全系统统一设置，切换后所有登录用户同步生效；当前主题会缓存到本地，刷新无明显闪烁。"
      />
      <BaseCard title="系统主题色" class="appearance-panel">
        <ThemePresetGrid
          :model-value="themeStore.themeKey"
          :disabled="themeStore.saving"
          @select="handleThemeSelect"
        />
        <template #footer>
          <span class="appearance-panel__legend">
            当前主题：{{ themeStore.currentPreset.name }}（{{ themeStore.currentPreset.desc }}）
          </span>
        </template>
      </BaseCard>
    </div>

    <!-- 右侧配置列表（首页配置除外，其余通用配置走此列表） -->
    <div v-else class="common-setting__main">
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

import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Rank } from '@element-plus/icons-vue'
import Sortable from 'sortablejs'
import { getSysConfigs, getSysConfigByKey, createSysConfig, updateSysConfig, toggleSysConfig, deleteSysConfig } from '@/api/sysConfig'
import { getAiModes } from '@/api/aiMode'
import { getAiModels } from '@/api/aiModel'
import { SearchBar, BaseCard, BaseTable, EditDialog } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import ThemePresetGrid from '@/components/theme/ThemePresetGrid.vue'
import { useThemeStore } from '@/stores/theme'
import { THEME_CONFIG_KEY, type ThemeKey } from '@/constants/theme'
import type { AiModeRecord, AiModelRecord } from '@/types'
import { setTrackEnabled } from '@/utils/track'
import {
  HOME_CARD_CONFIG_KEY,
  HOME_CARD_ENABLED_CONFIG_KEY,
  HOME_CARD_CONFIG_GROUP,
  HOME_CARD_DEFAULT_ORDER,
  HOME_CARD_NAME_MAP,
  isHomeRowGroup,
  normalizeHomeOrder,
  normalizeHomeEnabled,
  defaultHomeEnabled,
  moveUp,
  moveDown,
} from '@/constants/homeConfig'

/** 复盘管理选用的智能体配置键（值为 ai_modes.id） */
const REVIEW_AI_MODE_CONFIG_KEY = 'review_ai_mode_id'
/** 使用分析埋点总开关（值为 '1' 开启 / '0' 关闭） */
const ANALYTICS_ENABLED_CONFIG_KEY = 'analytics_enabled'
/** 热点风向选用的智能体配置键 */
const HOTSPOT_AI_MODE_CONFIG_KEY = 'hotspot_ai_mode_id'
/** 热点风向选用的大模型配置键（空=全局默认） */
const HOTSPOT_AI_MODEL_CONFIG_KEY = 'hotspot_ai_model_id'
/** 股票测评选用的智能体配置键 */
const STOCK_EVAL_AI_MODE_CONFIG_KEY = 'stock_eval_ai_mode_id'
/** 股票测评选用的大模型配置键（空=全局默认） */
const STOCK_EVAL_AI_MODEL_CONFIG_KEY = 'stock_eval_ai_model_id'
/** 股票智能体（复盘 / 测评共用） */
const STOCK_AI_MODE_CONFIG_KEY = 'stock_ai_mode_id'
/** ETF 复盘智能体（空则回退股票智能体） */
const ETF_AI_MODE_CONFIG_KEY = 'etf_ai_mode_id'
/** 可转债复盘智能体（空则回退股票智能体） */
const CB_AI_MODE_CONFIG_KEY = 'cb_ai_mode_id'
/** 关注事件选用的智能体配置键 */
const EVENT_AI_MODE_CONFIG_KEY = 'event_ai_mode_id'
/** 关注事件选用的大模型配置键（空=全局默认） */
const EVENT_AI_MODEL_CONFIG_KEY = 'event_ai_model_id'
/** 渠道商持仓检查选用的智能体配置键（空则回退股票智能体） */
const CHANNEL_HOLDING_AI_MODE_CONFIG_KEY = 'channel_holding_ai_mode_id'
/** 渠道商持仓检查选用的大模型配置键（空=全局默认） */
const CHANNEL_HOLDING_AI_MODEL_CONFIG_KEY = 'channel_holding_ai_model_id'
/** 聊天窗口选用的智能体配置键（空则回退股票智能体） */
const CHAT_AI_MODE_CONFIG_KEY = 'chat_ai_mode_id'
/** 聊天窗口选用的大模型配置键（空=跟随智能体/全局默认） */
const CHAT_AI_MODEL_CONFIG_KEY = 'chat_ai_model_id'

const themeStore = useThemeStore()

const configs = ref<any[]>([])
const loading = ref(false)
const saving = ref(false)
/** 全部智能体（含停用，用于列表展示名称） */
const aiModes = ref<AiModeRecord[]>([])
/** 全部 AI 大模型（含停用，用于列表展示名称） */
const aiModels = ref<AiModelRecord[]>([])
/** 仅启用中的智能体（用于下拉选择） */
const enabledAiModes = computed(() => aiModes.value.filter((m) => m.enabled))
/** 仅启用中的 AI 大模型 */
const enabledAiModels = computed(() => aiModels.value.filter((m) => m.enabled))

/** 当前选中分组：all 表示全部 */
const activeGroup = ref('all')

/** 已知分组映射（含未知组兜底时用原始 key） */
const GROUP_MAP: Record<string, string> = {
  system: '系统参数',
  appearance: '外观设置',
  notification: '通知设置',
  grid_trading: '网格交易',
  ai: 'AI 设置',
  holding: '持仓成本',
  hotspot: '热点风向',
  sector: '投资板块',
  home: '首页配置',
}

/** 已知分组展示顺序 */
const KNOWN_GROUP_ORDER = ['system', 'appearance', 'notification', 'grid_trading', 'ai', 'holding', 'hotspot', 'sector', 'home']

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

/** 启用中的智能体下拉（config_value 存 id 字符串） */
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

function isChatAiModeKey(key?: string) {
  return key === CHAT_AI_MODE_CONFIG_KEY
}

function isChatAiModelKey(key?: string) {
  return key === CHAT_AI_MODEL_CONFIG_KEY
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
    || isChatAiModeKey(key)
}

function isOptionalAiModelKey(key?: string) {
  return isHotspotAiModelKey(key)
    || isStockEvalAiModelKey(key)
    || isEventAiModelKey(key)
    || isChannelHoldingAiModelKey(key)
    || isChatAiModelKey(key)
}

function isProtectedAiConfigKey(key?: string) {
  return isAiModeSelectKey(key) || isOptionalAiModelKey(key)
}

/** 布尔开关型配置（值必须是 '1' / '0'） */
function isOnOffConfigKey(key?: string) {
  return key === ANALYTICS_ENABLED_CONFIG_KEY
}

/** 列表展示：智能体/模型显示名称，其余显示原始值 */
function formatConfigValue(row: { configKey?: string; configValue?: string }) {
  if (isOnOffConfigKey(row.configKey)) {
    return String(row.configValue) === '1' ? '开启' : '关闭'
  }
  if (isAiModeSelectKey(row.configKey)) {
    const id = String(row.configValue || '')
    const mode = aiModes.value.find((m) => String(m.id) === id)
    if (!mode) return id ? `${id}（智能体不存在）` : '未选择'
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

/** 配置值字段：模式/模型用下拉，开关型用 开启/关闭，其余为文本输入 */
function buildConfigValueField(configKey?: string): FieldConfig {
  if (isOnOffConfigKey(configKey)) {
    return {
      prop: 'configValue',
      label: '开关',
      type: 'select',
      placeholder: '请选择',
      options: [
        { label: '开启', value: '1' },
        { label: '关闭', value: '0' },
      ],
    }
  }
  if (isAiModeSelectKey(configKey)) {
    return {
      prop: 'configValue',
      label: '智能体',
      type: 'select',
      placeholder: enabledAiModeOptions.value.length ? '请选择启用中的智能体' : '暂无启用中的智能体',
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
  if (activeGroup.value === 'all') {
    // 主题色配置走「外观设置」专属面板，不在通用列表以原始文本呈现，避免被误改
    return configs.value.filter((item) => item.configKey !== THEME_CONFIG_KEY)
  }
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

/* -------------------------- 首页配置 · 卡片顺序与启停 -------------------------- */
/** 首页卡片顺序（本地待存状态），缺省为默认顺序 */
const homeOrder = ref<string[]>([])
/** 首页卡片启停集合（本地待存状态，启用的 id 数组），缺省为全部启用 */
const homeEnabled = ref<string[]>(defaultHomeEnabled())
/** 已持久化的首页顺序配置记录 id（存在则走 update，否则走 create） */
const homeConfigId = ref<number | null>(null)
/** 已持久化的首页启停配置记录 id（存在则走 update，否则走 create） */
const homeEnabledConfigId = ref<number | null>(null)
/** 拖拽排序列表元素引用 */
const homeSortableListRef = ref<HTMLElement | null>(null)
/** Sortable 实例（进入首页配置分组时创建，离开/卸载时销毁） */
let homeSortable: Sortable | null = null

/** 根据 id 返回卡片名称（未知 id 兜底显示原 id） */
function homeCardName(id: string) {
  return HOME_CARD_NAME_MAP[id] || id
}

/** 该行是否落在普通卡前 3 张三列区（行组占位不计入 3 张名额） */
function isHomeFeaturedIndex(index: number) {
  return homeOrder.value.slice(0, index).filter((id) => !isHomeRowGroup(id)).length < 3
}

/** 读取首页卡片顺序配置：成功则采用，失败/缺失回退默认顺序 */
async function loadHomeOrder() {
  homeOrder.value = HomeCardDefaultOrder()
  homeConfigId.value = null
  try {
    const res = await getSysConfigByKey(HOME_CARD_CONFIG_KEY)
    if (res.code === 0 && res.data) {
      homeConfigId.value = res.data.id ?? null
      if (typeof res.data.configValue === 'string') {
        const parsed = JSON.parse(res.data.configValue)
        if (Array.isArray(parsed)) homeOrder.value = normalizeHomeOrder(parsed)
      }
    }
  } catch {
    // 读取失败回退默认顺序，允许直接编辑保存
  }
  // 读取启停配置：成功且为合法 JSON 数组则采用（含空数组=全部停用），失败/缺失回退全部启用
  homeEnabled.value = defaultHomeEnabled()
  homeEnabledConfigId.value = null
  try {
    const res = await getSysConfigByKey(HOME_CARD_ENABLED_CONFIG_KEY)
    if (res.code === 0 && res.data) {
      homeEnabledConfigId.value = res.data.id ?? null
      if (typeof res.data.configValue === 'string') {
        const parsed = JSON.parse(res.data.configValue)
        if (Array.isArray(parsed)) homeEnabled.value = normalizeHomeEnabled(parsed)
      }
    }
  } catch {
    // 读取失败回退全部启用，允许直接编辑保存
  }
}

/** 卡片是否启用（用于面板开关状态与判断） */
function isHomeCardEnabled(id: string) {
  return homeEnabled.value.includes(id)
}

/** 切换单张卡片启停：仅更新本地状态，点击「保存」后落库 */
function handleHomeToggleCard(id: string, enabled: boolean) {
  if (enabled) {
    if (!homeEnabled.value.includes(id)) homeEnabled.value = [...homeEnabled.value, id]
  } else {
    homeEnabled.value = homeEnabled.value.filter((item) => item !== id)
  }
}

/** 一键全部启用/停用：仅更新本地状态，点击「保存」后落库 */
function handleHomeToggleAll(enabled: boolean) {
  homeEnabled.value = enabled ? defaultHomeEnabled() : []
}

/** 初始化首页卡片列表拖拽排序（进入首页配置分组时调用） */
function initHomeSortable() {
  const el = homeSortableListRef.value
  if (!el || homeSortable) return
  homeSortable = Sortable.create(el, {
    animation: 200,
    filter: '.el-button', // 行内按钮点击不触发拖拽
    draggable: '.home-config-panel__item',
    ghostClass: 'home-config-panel__ghost', // 拖入的目标位置高亮
    dragClass: 'home-config-panel__dragmove', // 被拖行半透明
    onEnd: () => {
      // 从 DOM 读取拖拽后的真实顺序并回写
      const ids = Array.from(el.querySelectorAll(':scope > .home-config-panel__item[data-id]'))
        .map((n) => (n as HTMLElement).getAttribute('data-id') as string)
        .filter(Boolean)
      if (ids.length) homeOrder.value = normalizeHomeOrder(ids)
    },
  })
}

/** 销毁拖拽实例（离开首页配置分组或组件卸载时调用） */
function destroyHomeSortable() {
  homeSortable?.destroy()
  homeSortable = null
}

/** 当前生效的默认顺序实例（避免外部修改污染常量） */
function HomeCardDefaultOrder() {
  return [...HOME_CARD_DEFAULT_ORDER]
}

/** 上移一位（边界自动忽略） */
function handleHomeMoveUp(index: number) {
  homeOrder.value = moveUp(homeOrder.value, index)
}

/** 下移一位（边界自动忽略） */
function handleHomeMoveDown(index: number) {
  homeOrder.value = moveDown(homeOrder.value, index)
}

/** 恢复默认顺序与启停（全部启用） */
function resetHomeOrder() {
  homeOrder.value = HomeCardDefaultOrder()
  homeEnabled.value = defaultHomeEnabled()
  ElMessage.success('已恢复默认顺序与启用状态，点击「保存」后生效')
}

/** 保存首页卡片顺序与启停到 sys_configs（同一保存动作一并持久化，避免两配置不一致） */
async function saveHomeOrder() {
  const configValue = JSON.stringify(normalizeHomeOrder(homeOrder.value))
  const enabledConfigValue = JSON.stringify(normalizeHomeEnabled(homeEnabled.value))
  saving.value = true
  try {
    if (homeConfigId.value != null) {
      await updateSysConfig(homeConfigId.value, { configValue })
    } else {
      await createSysConfig({
        configKey: HOME_CARD_CONFIG_KEY,
        configName: '首页卡片顺序',
        configValue,
        configGroup: HOME_CARD_CONFIG_GROUP,
        description: '首页卡片显示顺序（普通卡前3张3列，临近止损整行三卡，其余2列瀑布流）',
      })
    }
    // 一并保存启停配置
    if (homeEnabledConfigId.value != null) {
      await updateSysConfig(homeEnabledConfigId.value, { configValue: enabledConfigValue })
    } else {
      await createSysConfig({
        configKey: HOME_CARD_ENABLED_CONFIG_KEY,
        configName: '首页卡片启停',
        configValue: enabledConfigValue,
        configGroup: HOME_CARD_CONFIG_GROUP,
        description: '首页各卡片是否启用（停用的卡片不在首页展示）',
      })
    }
    ElMessage.success('保存成功，首页已按新顺序与启停展示')
    // 回读配置以刷新 homeConfigId/homeEnabledConfigId（若刚创建），避免下次保存重复建记录；同时刷新通用配置计数
    await loadConfigs()
    await loadHomeOrder()
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

/** 切换系统主题色：store 内部完成即时生效与落库，失败自动回滚 */
async function handleThemeSelect(key: ThemeKey) {
  await themeStore.saveTheme(key)
}

watch(activeGroup, async (key) => {
  if (key === 'home') {
    await loadHomeOrder()
    // 等列表渲染完成后再初始化拖拽
    await nextTick()
    initHomeSortable()
  } else {
    // 离开首页配置分组时销毁拖拽实例
    destroyHomeSortable()
    // 进入外观设置时确保与后端主题同步（store 内幂等，重复调用直接返回）
    if (key === 'appearance') themeStore.loadFromServer()
  }
})

/** 组件卸载时清理拖拽实例 */
onUnmounted(destroyHomeSortable)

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
    // 模式列表失败不阻断配置页，仅影响智能体下拉
    console.warn('加载智能体失败:', e?.message)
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
      if (!addForm.value.configName) addForm.value.configName = '复盘智能体'
    } else if (isHotspotAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '热点风向智能体'
    } else if (isHotspotAiModelKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '热点风向AI模型'
    } else if (isStockEvalAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '股票测评智能体'
    } else if (isStockEvalAiModelKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '股票测评AI模型'
    } else if (isStockAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '股票智能体（复盘/测评共用）'
    } else if (isEventAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '关注事件智能体'
    } else if (isEventAiModelKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '关注事件AI模型'
    } else if (isChatAiModeKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '聊天智能体'
    } else if (isChatAiModelKey(key)) {
      addForm.value.configGroup = 'ai'
      if (!addForm.value.configName) addForm.value.configName = '聊天AI模型'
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
    // 新增的若正好是埋点开关，立即生效（避免"改了没反应"）
    if (addForm.value.configKey === ANALYTICS_ENABLED_CONFIG_KEY) {
      setTrackEnabled(String(addForm.value.configValue) === '1')
    }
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
    // 埋点总开关：保存后立即生效，不需要刷新页面/重启
    if (editForm.value.configKey === ANALYTICS_ENABLED_CONFIG_KEY) {
      const on = String(editForm.value.configValue) === '1'
      setTrackEnabled(on)
      ElMessage.success(on ? '已开启行为采集' : '已关闭行为采集（前端停止上报，后端也不再入库）')
    } else {
      ElMessage.success('更新成功')
    }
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

/* 外观设置 · 系统主题色 */
.appearance-hint {
  margin-bottom: 8px;
  padding: 8px 12px;
  font-size: 13px;
}

.appearance-panel__legend {
  font-size: 12px;
  color: var(--text-tertiary);
}

/* 首页配置 · 专属排序面板 */
.home-config-hint {
  margin-bottom: 8px;
  padding: 8px 12px;
  font-size: 13px;
}

.home-config-panel__list {
  list-style: none;
  margin: 0;
  padding: 4px 0;
}

.home-config-panel__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--border);
}

.home-config-panel__item:last-child {
  border-bottom: none;
}

.home-config-panel__item--featured {
  background: rgba(64, 158, 255, 0.04);
}

/* 行组单元（临近止损）：暖色底提示其独占整行 */
.home-config-panel__item--row-group {
  background: var(--warning-light);
}

.home-config-panel__index {
  flex-shrink: 0;
  width: 20px;
  text-align: center;
  font-size: 12px;
  color: var(--text-tertiary);
}

.home-config-panel__name {
  flex: 1;
  font-size: 13px;
}

.home-config-panel__badge {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--el-color-primary);
  background: rgba(64, 158, 255, 0.1);
  border-radius: 4px;
  padding: 1px 6px;
}

/* 行组 badge：橙色（与「整行」语义呼应） */
.home-config-panel__badge--row-group {
  color: var(--warning);
  background: rgba(222, 148, 0, 0.12);
}

.home-config-panel__actions {
  flex-shrink: 0;
  display: flex;
  gap: 4px;
}

.home-config-panel__legend {
  font-size: 12px;
  color: var(--text-tertiary);
}

.home-config-panel__ops {
  display: flex;
  gap: 8px;
}

/* 拖拽交互：整行可直接拖动，图标提示可拖 */
.home-config-panel__list {
  cursor: grab;
}

.home-config-panel__list:active {
  cursor: grabbing;
}

.home-config-panel__drag {
  flex-shrink: 0;
  color: var(--text-tertiary);
  cursor: grab;
  font-size: 14px;
}

/* 拖拽经过的目标位置高亮变色 */
.home-config-panel__ghost {
  background: var(--info-light) !important;
  opacity: 0.8;
  border: 1px dashed var(--info);
  border-radius: 6px;
}

/* 被拖行半透明，突出当前拖拽项 */
.home-config-panel__dragmove {
  opacity: 0.5;
}
</style>
