<!--
 * 复盘关联事件上下文区块：视图切换 / 板块范围 / 纳入-待确认-排除分组 / 只读详情
-->
<template>
  <div class="event-context-section">
    <div class="context-toolbar">
      <el-radio-group
        :model-value="eventView"
        size="small"
        :disabled="eventsLoading"
        @change="handleViewChange"
      >
        <el-radio-button label="AS_OF">截至复盘日</el-radio-button>
        <el-radio-button label="LATEST">最新进展</el-radio-button>
      </el-radio-group>
      <el-button size="small" plain :loading="eventScopeSaving" @click="scopeVisible = true">
        设置板块范围
      </el-button>
      <el-button
        size="small"
        type="primary"
        plain
        :loading="eventScreening"
        :disabled="eventsLoading"
        @click="screenEventContext"
      >
        重新筛选
      </el-button>
    </div>

    <el-alert
      v-if="eventView === 'LATEST'"
      type="warning"
      :closable="false"
      show-icon
      title="最新进展包含复盘日之后的信息，不能用于验证当时判断"
      class="context-alert"
    />
    <el-alert
      v-if="context?.needsScreen"
      type="info"
      :closable="false"
      show-icon
      title="尚未执行 AI 语义复核，当前仅展示规则预筛预览（待确认项需重新筛选）"
      class="context-alert"
    />
    <el-alert
      v-if="context?.screening?.warning"
      type="warning"
      :closable="false"
      show-icon
      :title="context.screening.warning"
      class="context-alert"
    />
    <el-alert
      v-if="context?.screening?.truncated"
      type="info"
      :closable="false"
      show-icon
      :title="`候选事件共 ${context.screening.candidateTotal} 条，仅优先筛选前 50 条`"
      class="context-alert"
    />

    <div v-if="context?.scope?.sectors?.length" class="scope-summary">
      <span class="scope-label">本次板块范围（{{ context.scope.sectors.length }}）：</span>
      <el-tooltip
        v-for="s in context.scope.sectors.slice(0, 6)"
        :key="`${s.sectorCode || ''}-${s.sectorName}`"
        :content="sourceText(s)"
        placement="top"
        :show-after="300"
      >
        <el-tag size="small" effect="plain" class="scope-tag">
          {{ s.sectorName }}
          <span v-if="isRetrospective(s)" class="retro-mark">回溯</span>
        </el-tag>
      </el-tooltip>
      <el-tooltip
        v-if="context.scope.sectors.length > 6"
        :content="extraSectorNames"
        placement="top"
      >
        <el-tag size="small" type="info" effect="plain">+{{ context.scope.sectors.length - 6 }}</el-tag>
      </el-tooltip>
    </div>

    <el-skeleton v-if="eventsLoading && !context" :rows="3" animated />
    <template v-else-if="context">
      <el-tabs v-model="activeGroup" size="small" class="event-tabs">
        <el-tab-pane :label="`已纳入 (${context.included?.length || 0})`" name="included">
          <ReviewEventGroupList :items="context.included || []" empty-text="当前没有纳入的事件" @open="handleOpenEvent" />
        </el-tab-pane>
        <el-tab-pane :label="`待确认 (${context.pending?.length || 0})`" name="pending">
          <ReviewEventGroupList :items="context.pending || []" empty-text="没有待确认的事件" @open="handleOpenEvent" />
        </el-tab-pane>
        <el-tab-pane :label="`已排除 (${context.excluded?.length || 0})`" name="excluded">
          <ReviewEventGroupList :items="context.excluded || []" empty-text="没有排除记录" @open="handleOpenEvent" />
        </el-tab-pane>
      </el-tabs>
    </template>
    <el-empty v-else description="暂无事件筛选数据" :image-size="60" />

    <ReviewEventScopeDialog
      v-model="scopeVisible"
      :manual-sectors="manualSectors"
      :saving="eventScopeSaving"
      @confirm="handleScopeConfirm"
    />
    <EventDetailDrawer v-model="detailVisible" :event="detailEvent" read-only />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewEventContextSection' })

import { ref, computed } from 'vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { getInvestmentEvent } from '@/api/investmentEvent'
import type { InvestmentEvent, ReviewEventScopeSector } from '@/types'
import ReviewEventGroupList from './ReviewEventGroupList.vue'
import ReviewEventScopeDialog from './ReviewEventScopeDialog.vue'
import EventDetailDrawer from '@/components/investment/EventDetailDrawer.vue'

const ctx: any = usePersonalReviewContext()
const {
  eventContext, eventView, eventsLoading, eventScreening, eventScopeSaving,
  switchEventView, screenEventContext, saveEventScope,
} = ctx

const context = computed<any>(() => eventContext?.value || null)
const activeGroup = ref('included')
const scopeVisible = ref(false)
const detailVisible = ref(false)
const detailEvent = ref<InvestmentEvent | null>(null)

const manualSectors = computed(() => {
  const sectors: ReviewEventScopeSector[] = context.value?.scope?.sectors || []
  return sectors
    .filter((s: ReviewEventScopeSector) => (s.sources || []).some((x: any) => x.source === 'MANUAL'))
    .map((s: ReviewEventScopeSector) => ({ sectorCode: s.sectorCode, sectorName: s.sectorName }))
})

function handleViewChange(val: string | number | boolean | undefined) {
  switchEventView(String(val) === 'LATEST' ? 'LATEST' : 'AS_OF')
}

function sourceText(s: ReviewEventScopeSector) {
  return (s.sources || []).map((x: any) => {
    const retro = x.retrospective ? '（当前回溯）' : ''
    return `${x.source}${retro}`
  }).join(' / ')
}

function isRetrospective(s: any) {
  return Boolean(s?.sources?.some?.((x: any) => x.retrospective))
}

const extraSectorNames = computed(() => {
  const sectors: any[] = context.value?.scope?.sectors || []
  return sectors.slice(6).map((s: any) => s.sectorName).join('、')
})

async function handleScopeConfirm(sectors: Array<{ sectorCode: string | null; sectorName: string }>) {
  scopeVisible.value = false
  await saveEventScope(sectors)
}

async function handleOpenEvent(eventId: number) {
  try {
    const res = await getInvestmentEvent(eventId)
    if (res.data) {
      detailEvent.value = res.data
      detailVisible.value = true
    }
  } catch {
    /* 拦截器已提示 */
  }
}
</script>

<style scoped>
.context-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.context-alert {
  margin-bottom: 6px;
}
.scope-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin: 4px 0 6px;
  font-size: 12px;
}
.scope-label {
  color: var(--text-secondary, #909399);
}
.scope-tag {
  margin-right: 2px;
}
.retro-mark {
  margin-left: 2px;
  font-size: 10px;
  color: var(--el-color-warning);
}
.event-tabs :deep(.el-tabs__content) {
  padding-top: 4px;
}
</style>
