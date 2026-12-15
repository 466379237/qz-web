<!--
 * 关注事件 — 详情抽屉（v2 核验分析 / 人工修正 / 版本追溯，兼容旧版 aiRaw）
-->
<template>
  <el-drawer
    v-model="visible"
    :title="drawerTitle"
    size="760px"
    destroy-on-close
  >
    <template v-if="event">
      <el-descriptions :column="1" border size="small" class="event-meta">
        <el-descriptions-item label="ID">{{ event.id }}</el-descriptions-item>
        <el-descriptions-item label="事件">{{ event.title }}</el-descriptions-item>
        <el-descriptions-item label="发生时间">{{ formatDateTime(event.occurredAt) }}</el-descriptions-item>
        <el-descriptions-item label="关注时间">{{ formatDateTime(event.followedAt) }}</el-descriptions-item>
        <el-descriptions-item label="持续关注">
          <el-tag size="small" :type="followExpireCell(event).tagType as any">
            {{ followExpireCell(event).text }}
          </el-tag>
          <span v-if="event.followExpireAt && event.status !== 'IGNORED'" class="expire-date">
            （{{ formatDateTime(event.followExpireAt) }} 到期）
          </span>
        </el-descriptions-item>
        <el-descriptions-item label="等级">
          <el-tag size="small" :type="levelTagType(event.level)">{{ levelLabel(event.level) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag size="small" :type="statusTagType(event.status)">{{ statusLabel(event.status) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="AI 评估状态">
          <el-tag size="small" :type="aiEvalTagType(event.aiEvalStatus)">
            {{ aiEvalLabel(event.aiEvalStatus) }}
          </el-tag>
          <el-tag v-if="event.analysisStale" size="small" type="warning" effect="plain" class="stale-tag">
            原文已变更，当前分析待更新
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item v-if="event.content" label="事件详情">
          <div class="event-content">{{ event.content }}</div>
        </el-descriptions-item>
        <el-descriptions-item v-if="event.note" label="备注">{{ event.note }}</el-descriptions-item>
        <el-descriptions-item v-if="event.aiSuggest" label="AI 摘要">{{ event.aiSuggest }}</el-descriptions-item>
      </el-descriptions>

      <!-- 关联股票（手动 + AI 自动） -->
      <div class="linked-stocks">
        <div class="linked-stocks__header">
          <h4 class="section-title">关联股票</h4>
          <el-button
            v-if="canSyncAffected && !readOnly"
            size="small"
            type="primary"
            link
            :loading="syncingAffected"
            @click="handleSyncAffected"
          >
            从受影响股票加入
          </el-button>
        </div>
        <el-table v-if="event.stocks?.length" :data="event.stocks" size="small" stripe class="section-table">
          <el-table-column prop="stockCode" label="代码" width="88" />
          <el-table-column prop="stockName" label="名称" min-width="96" show-overflow-tooltip />
          <el-table-column prop="impact" label="影响" width="72" />
          <el-table-column label="来源" width="72">
            <template #default="{ row }">
              <el-tag size="small" :type="row.source === 'AI' ? 'info' : 'primary'" effect="plain">
                {{ row.source === 'AI' ? 'AI' : '手动' }}
              </el-tag>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-else description="暂无关联股票" :image-size="56" />
      </div>

      <template v-if="analysis">
        <el-tag v-if="activeVersion && activeVersion.id !== event.currentAnalysisVersionId" size="small" type="warning" effect="plain" class="history-tag">
          正在查看历史版本 v{{ activeVersion.versionNo }}
        </el-tag>
        <EventVerificationPanel :verification="analysis.verification" />
        <EventHistoricalCases :cases="analysis.historicalCases" />
        <EventSectorImpactPanel
          :impact="analysis.impact"
          :read-only="readOnly"
          @edit="editVisible = true"
        />
        <p class="disclaimer">{{ analysis.disclaimer }}</p>
        <el-collapse class="raw-collapse">
          <el-collapse-item title="查看结构化分析 JSON" name="raw">
            <pre class="raw-pre">{{ JSON.stringify(analysis, null, 2) }}</pre>
          </el-collapse-item>
        </el-collapse>
      </template>

      <template v-else>
        <el-empty
          v-if="event.aiEvalStatus === 'AI_RUNNING'"
          description="AI 正在评估中，请稍候刷新"
          :image-size="80"
        />
        <el-empty
          v-else-if="event.aiEvalStatus === 'PENDING'"
          description="等待 AI 评估"
          :image-size="80"
        />
        <el-empty
          v-else-if="event.aiEvalStatus === 'AI_ERROR'"
          :description="event.aiSuggest || 'AI 评估失败'"
          :image-size="80"
        />

        <!-- 旧版 aiRaw 兼容展示 -->
        <template v-if="legacyResult && !analysis">
          <h4 class="section-title">主题预判</h4>
          <el-table v-if="legacyResult.themes?.length" :data="legacyResult.themes" size="small" stripe class="section-table">
            <el-table-column prop="name" label="主题" min-width="120" />
            <el-table-column prop="reason" label="理由" min-width="200" show-overflow-tooltip />
          </el-table>
          <h4 class="section-title">受影响板块</h4>
          <el-table v-if="legacyResult.affectedSectors?.length" :data="legacyResult.affectedSectors" size="small" stripe class="section-table">
            <el-table-column prop="name" label="板块" min-width="120" />
            <el-table-column prop="reason" label="理由" min-width="200" show-overflow-tooltip />
          </el-table>
          <h4 class="section-title">受影响股票</h4>
          <el-table v-if="legacyResult.affectedStocks?.length" :data="legacyResult.affectedStocks" size="small" stripe class="section-table">
            <el-table-column prop="code" label="代码" width="88" />
            <el-table-column prop="name" label="名称" min-width="96" show-overflow-tooltip />
            <el-table-column prop="impact" label="影响" width="72" />
            <el-table-column prop="reason" label="理由" min-width="160" show-overflow-tooltip />
          </el-table>
        </template>
      </template>

      <!-- 版本记录 -->
      <EventAnalysisVersionPanel
        :versions="versions"
        :current-version-id="event.currentAnalysisVersionId"
        :active-version-id="activeVersion?.id || null"
        :loading="versionsLoading"
        @select="handleSelectVersion"
        @refresh="loadVersions"
      />

      <el-collapse v-if="event.aiRaw && !analysis" class="raw-collapse">
        <el-collapse-item title="查看 AI 原始 JSON" name="raw">
          <pre class="raw-pre">{{ event.aiRaw }}</pre>
        </el-collapse-item>
      </el-collapse>
    </template>

    <EventImpactAssessmentDialog
      v-model="editVisible"
      :event="event"
      @saved="handleCorrectionSaved"
    />
  </el-drawer>
</template>

<script setup lang="ts">
defineOptions({ name: 'EventDetailDrawer' })

import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type {
  InvestmentEvent,
  InvestmentEventAiResult,
  InvestmentEventAnalysisVersion,
  InvestmentEventAnalysisResultV2,
} from '@/types'
import {
  getInvestmentEventAnalyses,
  getInvestmentEventAnalysis,
  updateInvestmentEvent,
} from '@/api/investmentEvent'
import { formatDateTime } from '@/utils/format'
import {
  levelLabel,
  levelTagType,
  statusLabel,
  statusTagType,
  aiEvalLabel,
  aiEvalTagType,
  followExpireCell,
} from '@/utils/investmentEvent'
import EventVerificationPanel from './EventVerificationPanel.vue'
import EventHistoricalCases from './EventHistoricalCases.vue'
import EventSectorImpactPanel from './EventSectorImpactPanel.vue'
import EventAnalysisVersionPanel from './EventAnalysisVersionPanel.vue'
import EventImpactAssessmentDialog from './EventImpactAssessmentDialog.vue'

const props = defineProps<{
  modelValue: boolean
  event: InvestmentEvent | null
  readOnly?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  updated: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const drawerTitle = computed(() => {
  if (!props.event) return '事件详情'
  return `事件详情 · ${props.event.title}`
})

const activeVersion = ref<InvestmentEventAnalysisVersion | null>(null)
const versions = ref<InvestmentEventAnalysisVersion[]>([])
const versionsLoading = ref(false)
const editVisible = ref(false)

const analysis = computed<InvestmentEventAnalysisResultV2 | null>(() => {
  if (activeVersion.value?.result) return activeVersion.value.result
  const ev: any = props.event
  if (ev?.currentAnalysis?.result) return ev.currentAnalysis.result
  return null
})

const legacyResult = computed<InvestmentEventAiResult | null>(() => {
  if (analysis.value) return null
  const raw = props.event?.aiRaw
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    if (parsed.schemaVersion === 'investment-event-analysis/v2') return null
    return parsed as InvestmentEventAiResult
  } catch {
    return null
  }
})

async function loadVersions() {
  const event = props.event
  if (!event?.id) {
    versions.value = []
    return
  }
  versionsLoading.value = true
  try {
    const res = await getInvestmentEventAnalyses(event.id)
    versions.value = res.data || []
    if (!activeVersion.value) {
      const current = versions.value.find((v) => v.id === event.currentAnalysisVersionId)
      activeVersion.value = current || versions.value[0] || null
    }
  } catch {
    versions.value = []
  } finally {
    versionsLoading.value = false
  }
}

async function handleSelectVersion(version: InvestmentEventAnalysisVersion) {
  try {
    if (version.result) {
      activeVersion.value = version
      return
    }
    const event = props.event
    if (!event) return
    const res = await getInvestmentEventAnalysis(event.id, version.id)
    if (res.data) activeVersion.value = res.data
  } catch {
    /* 拦截器已提示 */
  }
}

function handleCorrectionSaved() {
  emit('updated')
}

watch(
  () => [props.modelValue, props.event?.id, props.event?.currentAnalysisVersionId] as const,
  ([open]) => {
    if (!open) return
    activeVersion.value = props.event?.currentAnalysis || null
    loadVersions()
  },
  { immediate: true },
)

/** 是否存在旧版「受影响股票」尚未加入关联（用于一键加入按钮显隐） */
const canSyncAffected = computed(() => {
  const affected = legacyResult.value?.affectedStocks || []
  if (!affected.length) return false
  const linked = new Set((props.event?.stocks || []).map((s) => s.stockCode))
  return affected.some((s) => s.code && !linked.has(s.code))
})

const syncingAffected = ref(false)

/** 旧版 AI 受影响股票一键加入关联 */
async function handleSyncAffected() {
  const event = props.event
  if (!event) return
  const affected = legacyResult.value?.affectedStocks || []
  const linked = new Set((event.stocks || []).map((s) => s.stockCode))
  const manualCodes = (event.stocks || [])
    .filter((s) => s.source === 'MANUAL')
    .map((s) => ({ stockCode: s.stockCode, stockName: s.stockName || undefined }))
  const added = affected
    .filter((s) => s.code && !linked.has(s.code))
    .map((s) => ({ stockCode: s.code!, stockName: s.name || undefined }))
  if (!added.length) return

  syncingAffected.value = true
  try {
    await updateInvestmentEvent(event.id, { stockCodes: [...manualCodes, ...added] })
    ElMessage.success(`已关联 ${added.length} 只股票`)
    emit('updated')
  } catch {
    /* 拦截器已提示 */
  } finally {
    syncingAffected.value = false
  }
}
</script>

<style scoped>
.event-meta {
  margin-bottom: 8px;
}
.expire-date {
  margin-left: 4px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}
.event-content {
  white-space: pre-wrap;
  word-break: break-word;
}
.section-title {
  margin: 8px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
.linked-stocks__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.linked-stocks__header .section-title {
  margin-bottom: 8px;
}
.section-table {
  margin-bottom: 8px;
}
.raw-collapse {
  margin-top: 8px;
  border: none;
}
.raw-pre {
  margin: 0;
  padding: 10px 6px;
  max-height: 320px;
  overflow: auto;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.5;
}
.stale-tag,
.history-tag {
  margin-left: 6px;
}
.history-tag {
  display: inline-block;
  margin: 8px 0 4px;
}
.disclaimer {
  margin: 8px 0;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
</style>
