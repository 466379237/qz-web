<!--
 * 事件详情 — 分析版本列表（AI / 人工修正）
-->
<template>
  <div class="version-panel">
    <div class="panel-header">
      <h4 class="section-title">分析版本</h4>
      <el-button size="small" type="primary" link :loading="loading" @click="emit('refresh')">刷新版本</el-button>
    </div>
    <el-table v-if="versions.length" :data="versions" size="small" stripe class="section-table">
      <el-table-column label="版本" width="60">
        <template #default="{ row }">v{{ row.versionNo }}</template>
      </el-table-column>
      <el-table-column label="类型" width="92">
        <template #default="{ row }">
          <el-tag size="small" :type="row.triggerType === 'MANUAL_CORRECTION' ? 'warning' : 'primary'" effect="plain">
            {{ row.triggerType === 'MANUAL_CORRECTION' ? '人工修正' : 'AI' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="核验" width="96">
        <template #default="{ row }">
          <el-tag size="small" :type="factStatusTagType(row.factStatus) as any" effect="plain">
            {{ factStatusLabel(row.factStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="影响" width="110">
        <template #default="{ row }">
          {{ impactDirectionLabel(row.impactDirection) }} / {{ impactStrengthLabel(row.impactStrength) }}
        </template>
      </el-table-column>
      <el-table-column label="有效期" min-width="150">
        <template #default="{ row }">
          {{ formatImpactPeriod(row.impactStartDate, row.impactEndDate, row.longTerm) }}
        </template>
      </el-table-column>
      <el-table-column label="生成时间" width="150">
        <template #default="{ row }">{{ formatDateTime(row.generatedAt) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="82">
        <template #default="{ row }">
          <el-tag size="small" :type="row.id === currentVersionId ? 'success' : 'info'" effect="plain">
            {{ row.id === currentVersionId ? '当前' : '历史' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="76">
        <template #default="{ row }">
          <el-button
            size="small"
            type="primary"
            link
            :disabled="row.id === activeVersionId"
            @click="emit('select', row)"
          >
            查看
          </el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-else description="暂无分析版本" :image-size="56" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'EventAnalysisVersionPanel' })

import type { InvestmentEventAnalysisVersion } from '@/types'
import { formatDateTime } from '@/utils/format'
import {
  factStatusLabel,
  factStatusTagType,
  impactDirectionLabel,
  impactStrengthLabel,
  formatImpactPeriod,
} from '@/utils/investmentEvent'

defineProps<{
  versions: InvestmentEventAnalysisVersion[]
  currentVersionId?: number | null
  activeVersionId?: number | null
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [version: InvestmentEventAnalysisVersion]
  refresh: []
}>()
</script>

<style scoped>
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 8px;
}
.section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.section-table {
  margin-bottom: 8px;
}
</style>
