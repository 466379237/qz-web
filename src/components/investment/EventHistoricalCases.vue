<!--
 * 事件详情 — 公开历史相似事件案例
-->
<template>
  <div class="history-panel">
    <div class="panel-header">
      <h4 class="section-title">公开历史相似事件</h4>
      <el-tag size="small" :type="statusTag(cases.status)" effect="plain">{{ statusLabel(cases.status) }}</el-tag>
    </div>
    <p v-if="cases.conclusion" class="conclusion">{{ cases.conclusion }}</p>
    <el-table v-if="cases.items?.length" :data="cases.items" size="small" stripe class="section-table">
      <el-table-column label="历史事件" min-width="200">
        <template #default="{ row }">
          <a v-if="row.sourceUrl" :href="row.sourceUrl" target="_blank" rel="noopener noreferrer" class="case-link">{{ row.title }}</a>
          <span v-else>{{ row.title }}</span>
        </template>
      </el-table-column>
      <el-table-column label="日期" width="100">
        <template #default="{ row }">{{ row.eventDate || row.publishedAt || '-' }}</template>
      </el-table-column>
      <el-table-column label="相似度" width="80">
        <template #default="{ row }">
          {{ row.similarity != null ? `${Math.round(Number(row.similarity) * 100)}%` : '-' }}
        </template>
      </el-table-column>
      <el-table-column prop="summary" label="事件摘要" min-width="220" show-overflow-tooltip />
      <el-table-column prop="difference" label="关键差异" min-width="160" show-overflow-tooltip />
    </el-table>
    <el-empty v-else description="暂无公开历史相似案例（资料不足或未发现）" :image-size="56" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'EventHistoricalCases' })

import type { InvestmentEventAnalysisResultV2 } from '@/types'

defineProps<{
  cases: InvestmentEventAnalysisResultV2['historicalCases']
}>()

function statusLabel(status: string) {
  if (status === 'FOUND') return '已找到'
  if (status === 'INSUFFICIENT_DATA') return '资料不足'
  return '未发现'
}

function statusTag(status: string) {
  if (status === 'FOUND') return 'success'
  if (status === 'INSUFFICIENT_DATA') return 'warning'
  return 'info'
}
</script>

<style scoped>
.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 8px;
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
.section-table {
  margin-bottom: 8px;
}
.case-link {
  color: var(--el-color-primary);
  text-decoration: none;
}
</style>
