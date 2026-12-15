<!--
 * 事件详情 — 核验结论与证据链
-->
<template>
  <div class="verification-panel">
    <div class="panel-header">
      <h4 class="section-title">事实核验</h4>
      <el-tag size="small" :type="factStatusTagType(verification.status) as any">
        {{ factStatusLabel(verification.status) }}
      </el-tag>
      <el-tag v-if="verification.confidence != null" size="small" type="info" effect="plain">
        置信度 {{ Math.round(Number(verification.confidence) * 100) }}%
      </el-tag>
    </div>
    <p v-if="verification.conclusion" class="conclusion">{{ verification.conclusion }}</p>
    <el-alert
      v-if="verification.errorCode"
      type="warning"
      :closable="false"
      show-icon
      class="verify-warning"
      :title="`外部核验不完整（${verification.errorCode}），当前结论仅基于可用信息`"
    />

    <el-table v-if="verification.evidence?.length" :data="verification.evidence" size="small" stripe class="evidence-table">
      <el-table-column prop="evidenceId" label="编号" width="58" />
      <el-table-column label="级别" width="56">
        <template #default="{ row }">
          <el-tag size="small" :type="levelTag(row.sourceLevel)">{{ row.sourceLevel }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="证据标题" min-width="200">
        <template #default="{ row }">
          <a v-if="row.url" :href="row.url" target="_blank" rel="noopener noreferrer" class="evidence-link">{{ row.title }}</a>
          <span v-else>{{ row.title }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="publisher" label="来源" width="110" show-overflow-tooltip />
      <el-table-column label="发布" width="100">
        <template #default="{ row }">{{ row.publishedAt || '未知' }}</template>
      </el-table-column>
      <el-table-column label="作用" width="72">
        <template #default="{ row }">
          <el-tag size="small" :type="stanceTag(row.stance)" effect="plain">{{ stanceLabel(row.stance) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="摘要" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">{{ row.excerpt }}</template>
      </el-table-column>
    </el-table>
    <el-empty v-else description="暂无可用证据（未检索到或检索不可用，不代表事件为假）" :image-size="56" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'EventVerificationPanel' })

import type { InvestmentEventAnalysisResultV2 } from '@/types'
import { factStatusLabel, factStatusTagType } from '@/utils/investmentEvent'

defineProps<{
  verification: InvestmentEventAnalysisResultV2['verification']
}>()

function levelTag(level: string) {
  if (level === 'A') return 'success'
  if (level === 'B') return 'warning'
  return 'info'
}

function stanceLabel(stance: string) {
  if (stance === 'SUPPORT') return '支持'
  if (stance === 'REFUTE') return '反驳'
  return '背景'
}

function stanceTag(stance: string) {
  if (stance === 'SUPPORT') return 'success'
  if (stance === 'REFUTE') return 'danger'
  return 'info'
}
</script>

<style scoped>
.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0;
}
.section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.conclusion {
  margin: 0 0 8px;
  line-height: 1.6;
  color: var(--text-regular, #606266);
}
.verify-warning {
  margin-bottom: 8px;
}
.evidence-table {
  margin-bottom: 8px;
}
.evidence-link {
  color: var(--el-color-primary);
  text-decoration: none;
}
</style>
