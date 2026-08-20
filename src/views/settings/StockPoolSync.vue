<!--
 * 系统设置 / 数据同步 · 股池管理跨账户同步页面
 * 仅 SUPER_ADMIN 可见
 * 功能：选择源账户 → 目标账户（多选）→ 同步范围（证券类型 / 指定代码）→ 冲突策略 → 执行同步 → 查看结果
 * 关键保护：仅同步元数据字段（行业/来源/标签/警戒线/策略等），不会覆盖目标账户持仓数量、成本、市值等动态字段。
-->
<template>
  <div class="stock-pool-sync-page">
    <!-- 顶部标题 + 提示 -->
    <el-card shadow="never" class="header-card">
      <div class="header-row">
        <div class="header-title">
          <span class="title-dot"></span>
          <h2 class="title-text">数据同步 · 股池管理</h2>
        </div>
      </div>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        style="margin-top: 12px;"
        title="仅同步股池元数据（行业、来源、标签、策略、警戒线、渠道商信息、备注等），不会覆盖目标账户的持仓数量、成本价、市值、盈亏等动态字段。"
      />
    </el-card>

    <!-- 表单区 -->
    <el-card shadow="never" class="form-card">
      <template #header>同步参数</template>

      <el-form label-width="110px" :model="form" :rules="formRules" ref="formRef">
        <el-row :gutter="24">
          <el-col :xs="24" :md="12">
            <el-form-item label="源账户" prop="sourceUserId">
              <el-select
                v-model="form.sourceUserId"
                placeholder="选择要拷贝数据的账户"
                style="width: 100%;"
                filterable
              >
                <el-option
                  v-for="u in userOptions"
                  :key="u.id"
                  :label="userLabel(u)"
                  :value="u.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="目标账户" prop="targetUserIds">
              <el-select
                v-model="form.targetUserIds"
                multiple
                collapse-tags
                collapse-tags-tooltip
                filterable
                placeholder="选择一个或多个接收账户"
                style="width: 100%;"
              >
                <el-option
                  v-for="u in targetUserOptions"
                  :key="u.id"
                  :label="userLabel(u)"
                  :value="u.id"
                  :disabled="form.sourceUserId === u.id"
                />
              </el-select>
              <div class="tip-text">已自动排除源账户自身</div>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="24">
          <el-col :xs="24" :md="12">
            <el-form-item label="证券类型" prop="securityTypes">
              <el-checkbox-group v-model="form.securityTypes">
                <el-checkbox label="STOCK">股票</el-checkbox>
                <el-checkbox label="CB">转债</el-checkbox>
                <el-checkbox label="ETF">ETF</el-checkbox>
              </el-checkbox-group>
              <div class="tip-text">
                <el-tag
                  v-if="hasStockCodeFilter"
                  type="info"
                  effect="plain"
                  size="small"
                >已按代码过滤，忽略类型选择</el-tag>
                <span v-else>默认勾选全部；未勾选则不生效</span>
              </div>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="指定代码" prop="stockCodesText">
              <el-input
                v-model="form.stockCodesText"
                placeholder="可选：多只代码用逗号 / 空格分隔，如 600000,000001"
                clearable
                type="textarea"
                :rows="2"
                @input="handleCodeTextInput"
              />
              <div class="tip-text">填写后将只同步指定代码，忽略上方证券类型；留空表示按类型同步全部</div>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="24">
          <el-col :xs="24" :md="12">
            <el-form-item label="冲突策略" prop="conflictStrategy">
              <el-radio-group v-model="form.conflictStrategy">
                <el-radio value="SKIP">跳过已存在（安全，推荐）</el-radio>
                <el-radio value="OVERWRITE">覆盖元字段（保留持仓）</el-radio>
                <el-radio value="NEWER">仅覆盖更新时间较新者</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <div class="action-bar">
        <el-button
          type="primary"
          :loading="syncing"
          :disabled="!canSubmit"
          @click="handleSubmit"
        >
          {{ syncing ? '同步执行中…' : '执行同步' }}
        </el-button>
        <el-button @click="handleReset">重置表单</el-button>
        <span v-if="estimatedSourceCount > 500" style="margin-left: 12px;">
          <el-tag type="warning" effect="light" size="small">
            源数据较多（预估 {{ estimatedSourceCount }} 条），建议分批同步
          </el-tag>
        </span>
      </div>
    </el-card>

    <!-- 结果展示区 -->
    <el-card
      v-if="lastResult"
      shadow="never"
      class="result-card"
    >
      <template #header>
        <span>同步结果 · {{ lastRunAtText }}</span>
        <el-button type="primary" link size="small" @click="handleRetryLast">用相同参数再跑一次</el-button>
      </template>

      <!-- 汇总 -->
      <el-row :gutter="12" class="summary-row">
        <el-col :xs="12" :sm="8" :md="4">
          <div class="stat-card stat-source">
            <div class="stat-label">源条数</div>
            <div class="stat-value">{{ lastResult.totals.sourceCount }}</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8" :md="4">
          <div class="stat-card stat-create">
            <div class="stat-label">新增</div>
            <div class="stat-value">{{ lastResult.totals.created }}</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8" :md="4">
          <div class="stat-card stat-update">
            <div class="stat-label">覆盖</div>
            <div class="stat-value">{{ lastResult.totals.overwritten }}</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8" :md="4">
          <div class="stat-card stat-skip">
            <div class="stat-label">跳过</div>
            <div class="stat-value">{{ lastResult.totals.skipped }}</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8" :md="4">
          <div class="stat-card stat-fail">
            <div class="stat-label">失败</div>
            <div class="stat-value">{{ lastResult.totals.failed }}</div>
          </div>
        </el-col>
      </el-row>

      <!-- 逐目标账户明细 -->
      <el-divider content-position="left">逐账户明细</el-divider>
      <el-table :data="lastResult.perTarget" stripe size="default" border>
        <el-table-column prop="username" label="目标账户" width="180">
          <template #default="{ row }">
            <span style="font-weight: 500;">{{ row.username }}</span>
            <span class="sub-text">(ID: {{ row.userId }})</span>
          </template>
        </el-table-column>
        <el-table-column prop="created" label="新增" width="100" align="right">
          <template #default="{ row }">
            <el-tag v-if="row.created > 0" type="success" effect="plain">{{ row.created }}</el-tag>
            <span v-else style="color: var(--text-tertiary);">0</span>
          </template>
        </el-table-column>
        <el-table-column prop="overwritten" label="覆盖" width="100" align="right">
          <template #default="{ row }">
            <el-tag v-if="row.overwritten > 0" type="warning" effect="plain">{{ row.overwritten }}</el-tag>
            <span v-else style="color: var(--text-tertiary);">0</span>
          </template>
        </el-table-column>
        <el-table-column prop="skipped" label="跳过" width="100" align="right">
          <template #default="{ row }">
            <el-tag v-if="row.skipped > 0" type="info" effect="plain">{{ row.skipped }}</el-tag>
            <span v-else style="color: var(--text-tertiary);">0</span>
          </template>
        </el-table-column>
        <el-table-column prop="failed" label="失败" width="100" align="right">
          <template #default="{ row }">
            <el-tag v-if="row.failed > 0" type="danger" effect="plain">{{ row.failed }}</el-tag>
            <span v-else style="color: var(--text-tertiary);">0</span>
          </template>
        </el-table-column>
        <el-table-column label="错误详情" min-width="360">
          <template #default="{ row }">
            <template v-if="row.errors && row.errors.length > 0">
              <el-tag
                v-for="(err, idx) in row.errors"
                :key="idx"
                type="danger"
                effect="light"
                size="small"
                style="margin: 2px 4px 2px 0;"
              >{{ err }}</el-tag>
            </template>
            <span v-else style="color: var(--text-tertiary);">-</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'SettingsSync' })

import { ref, reactive, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { getUserList } from '@/api/user'
import {
  syncStockPool,
  type SyncStockPoolPayload,
  type SyncStockPoolResult,
  type SecurityType,
  type ConflictStrategy,
} from '@/api/stockPoolSync'
import type { User } from '@/types'

// ---------- 数据 ----------
const formRef = ref<FormInstance>()
const syncing = ref(false)

/** 全部用户（账户）列表，用来填源/目标下拉 */
const userOptions = ref<User[]>([])

const ALL_SECURITY_TYPES: SecurityType[] = ['STOCK', 'CB', 'ETF']

interface FormState {
  sourceUserId: number | null
  targetUserIds: number[]
  securityTypes: SecurityType[]
  stockCodesText: string
  conflictStrategy: ConflictStrategy
}

const form = reactive<FormState>({
  sourceUserId: null,
  targetUserIds: [],
  securityTypes: [...ALL_SECURITY_TYPES],
  stockCodesText: '',
  conflictStrategy: 'SKIP',
})

const formRules: FormRules = {
  sourceUserId: [
    { required: true, message: '请选择源账户', trigger: ['change', 'blur'] },
    { type: 'number', message: '源账户必须选择', trigger: ['change', 'blur'] },
  ],
  targetUserIds: [
    {
      required: true,
      validator: (_r, v: number[], cb) => {
        if (!Array.isArray(v) || v.length === 0) cb(new Error('请至少选择一个目标账户'))
        else if (form.sourceUserId && v.includes(form.sourceUserId)) cb(new Error('目标账户不能包含源账户'))
        else cb()
      },
      trigger: ['change'],
    },
  ],
  securityTypes: [
    {
      validator: (_r, v: SecurityType[], cb) => {
        // 如果填了指定代码，允许为空；否则至少选一个
        if (hasStockCodeFilter.value) return cb()
        if (!Array.isArray(v) || v.length === 0) cb(new Error('请至少选择一种证券类型，或填写指定代码'))
        else cb()
      },
      trigger: ['change'],
    },
  ],
  conflictStrategy: [{ required: true, message: '请选择冲突策略', trigger: ['change'] }],
}

/** 上次同步结果（用于展示） */
const lastResult = ref<SyncStockPoolResult | null>(null)
const lastRunAt = ref<Date | null>(null)
const lastPayloadSnapshot = ref<SyncStockPoolPayload | null>(null)

// ---------- 计算属性 ----------
const targetUserOptions = computed(() => userOptions.value)

const hasStockCodeFilter = computed(() => {
  const raw = form.stockCodesText || ''
  return parseStockCodesText(raw).length > 0
})

const parsedStockCodes = computed<string[]>(() => parseStockCodesText(form.stockCodesText))

/** 是否允许提交（仅表单大致合法，具体仍靠 validate 最终把关） */
const canSubmit = computed(() => {
  return (
    !syncing.value &&
    form.sourceUserId !== null &&
    form.targetUserIds.length > 0 &&
    (hasStockCodeFilter.value || form.securityTypes.length > 0) &&
    !!form.conflictStrategy
  )
})

/** 粗略的源条数预估（仅前端估算提示，不是真实值） */
const estimatedSourceCount = computed(() => {
  if (hasStockCodeFilter.value) return parsedStockCodes.value.length
  // 仅估算：每种类型按 200 条估算
  return form.securityTypes.length * 200
})

const lastRunAtText = computed(() => {
  if (!lastRunAt.value) return ''
  const d = lastRunAt.value
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})

// ---------- 工具函数 ----------
function userLabel(u: User): string {
  return `${u.displayName || u.username} (${u.username})`
}

function parseStockCodesText(text: string): string[] {
  if (!text) return []
  return Array.from(
    new Set(
      text
        .split(/[,，\s；;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  )
}

function handleCodeTextInput() {
  // 当填写了代码后，如果 securityTypes 是空，自动补全全部（但后端会忽略，只是避免表单报错显示）
  if (hasStockCodeFilter.value && form.securityTypes.length === 0) {
    form.securityTypes = [...ALL_SECURITY_TYPES]
  }
}

// ---------- 生命周期 ----------
onMounted(async () => {
  try {
    const res = await getUserList({ pageSize: 1000 })
    if (res?.data?.list) {
      userOptions.value = res.data.list as User[]
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '加载用户列表失败')
  }
})

// 源账户变化时，若目标账户包含源账户则剔除
watch(
  () => form.sourceUserId,
  (val) => {
    if (val !== null && form.targetUserIds.includes(val)) {
      form.targetUserIds = form.targetUserIds.filter((id) => id !== val)
    }
  }
)

// ---------- 操作 ----------
function handleReset() {
  form.sourceUserId = null
  form.targetUserIds = []
  form.securityTypes = [...ALL_SECURITY_TYPES]
  form.stockCodesText = ''
  form.conflictStrategy = 'SKIP'
  formRef.value?.clearValidate()
  lastResult.value = null
}

async function buildPayload(): Promise<SyncStockPoolPayload | null> {
  await formRef.value?.validate()
  if (form.sourceUserId === null) {
    ElMessage.error('请选择源账户')
    return null
  }
  if (form.targetUserIds.length === 0) {
    ElMessage.error('请至少选择一个目标账户')
    return null
  }
  if (form.targetUserIds.includes(form.sourceUserId)) {
    ElMessage.error('目标账户不能包含源账户')
    return null
  }
  const stockCodes = hasStockCodeFilter.value ? parsedStockCodes.value : undefined
  const securityTypes = hasStockCodeFilter.value ? undefined : form.securityTypes
  if (!hasStockCodeFilter.value && form.securityTypes.length === 0) {
    ElMessage.error('请至少选择一种证券类型，或填写指定代码')
    return null
  }
  return {
    sourceUserId: form.sourceUserId,
    targetUserIds: [...form.targetUserIds],
    securityTypes,
    stockCodes,
    conflictStrategy: form.conflictStrategy,
  }
}

async function handleSubmit() {
  if (syncing.value) return
  const payload = await buildPayload()
  if (!payload) return

  // 二次确认
  const srcUser = userOptions.value.find((u) => u.id === payload.sourceUserId)
  const tgtNames = payload.targetUserIds
    .map((uid) => {
      const u = userOptions.value.find((x) => x.id === uid)
      return u ? `${u.displayName || u.username}` : `ID:${uid}`
    })
  const scopeText = payload.stockCodes
    ? `指定代码 ${payload.stockCodes.length} 只`
    : `类型：${payload.securityTypes?.map(t => ({ STOCK: '股票', CB: '转债', ETF: 'ETF' } as const)[t]).join('/') || '全部'}`
  const strategyText = {
    SKIP: '跳过已存在',
    OVERWRITE: '覆盖元字段（保留持仓）',
    NEWER: '仅覆盖更新时间较新者',
  }[payload.conflictStrategy]

  try {
    await ElMessageBox.confirm(
      `确认将「${srcUser?.displayName || srcUser?.username || `用户${payload.sourceUserId}`}」的股池数据，同步到以下 ${tgtNames.length} 个账户：\n${tgtNames.join('、')}\n\n范围：${scopeText}\n冲突策略：${strategyText}\n\n同步不会覆盖目标账户的持仓数量、成本、盈亏等动态字段。`,
      '执行同步确认',
      { type: 'warning', confirmButtonText: '确认同步', cancelButtonText: '取消', dangerouslyUseHTMLString: false }
    )
  } catch {
    return // 用户取消
  }

  syncing.value = true
  lastPayloadSnapshot.value = payload
  try {
    const res = await syncStockPool(payload)
    if (res?.code === 0 && res.data) {
      lastResult.value = res.data
      lastRunAt.value = new Date()
      ElMessage.success(
        `同步完成：新增 ${res.data.totals.created}，覆盖 ${res.data.totals.overwritten}，跳过 ${res.data.totals.skipped}，失败 ${res.data.totals.failed}`
      )
    } else {
      ElMessage.error(res?.message || '同步失败')
    }
  } catch (e: any) {
    // request 拦截器已 toast，此处仅兜底
    console.warn('[StockPoolSync] 调用失败:', e)
  } finally {
    syncing.value = false
  }
}

function handleRetryLast() {
  if (!lastPayloadSnapshot.value || syncing.value) return
  const snap = lastPayloadSnapshot.value
  form.sourceUserId = snap.sourceUserId
  form.targetUserIds = [...snap.targetUserIds]
  form.securityTypes = snap.securityTypes ? [...snap.securityTypes] : [...ALL_SECURITY_TYPES]
  form.stockCodesText = snap.stockCodes ? snap.stockCodes.join(',') : ''
  form.conflictStrategy = snap.conflictStrategy
  // 直接跑
  handleSubmit()
}
</script>

<!--
  * 说明：此组件原本使用 lang="scss"，但项目未安装 sass-embedded，
  * Vite 会抛 Preprocessor dependency "sass-embedded" not found 错误。
  * 为避免额外引入依赖，这里展开为纯 CSS（等价于 scoped 的后代选择器）。
-->
<style scoped>
.stock-pool-sync-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 4px 8px 16px;
}

.header-card :deep(.el-card__body) { padding: 16px 20px 18px; }

.header-row { display: flex; align-items: center; justify-content: space-between; }
.header-title { display: flex; align-items: center; gap: 10px; }
.title-dot {
  display: inline-block;
  width: 4px;
  height: 18px;
  background: var(--el-color-primary);
  border-radius: 2px;
}
.title-text {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.form-card :deep(.el-card__body) { padding: 18px 20px 16px; }
.form-card :deep(.el-card__header) {
  padding: 12px 20px;
  font-weight: 600;
  border-bottom: 1px solid var(--border-light);
}

.tip-text {
  color: var(--text-tertiary);
  font-size: 12px;
  margin-top: 4px;
  line-height: 1.5;
}
.action-bar {
  display: flex;
  align-items: center;
  padding-top: 8px;
  flex-wrap: wrap;
  row-gap: 8px;
}

.result-card :deep(.el-card__body) { padding: 16px 20px 20px; }
.result-card :deep(.el-card__header) {
  padding: 12px 20px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border-light);
}

.summary-row {
  display: flex;
  flex-wrap: wrap;
}
.stat-card {
  border-radius: 8px;
  padding: 12px 14px;
  background: var(--bg-soft);
  border: 1px solid var(--border-light);
  min-height: 72px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.stat-label {
  font-size: 12px;
  color: var(--text-tertiary);
  margin-bottom: 4px;
}
.stat-value {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.1;
}
.stat-source .stat-value { color: var(--text-primary); }
.stat-create .stat-value { color: var(--el-color-success); }
.stat-update .stat-value { color: var(--el-color-warning); }
.stat-skip .stat-value { color: var(--el-color-info); }
.stat-fail .stat-value { color: var(--el-color-danger); }

.sub-text {
  color: var(--text-tertiary);
  font-size: 12px;
  margin-left: 6px;
}
</style>
