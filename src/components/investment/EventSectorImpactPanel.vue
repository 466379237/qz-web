<!--
 * 事件详情 — 整体影响、有效期、板块/个股传导与风险
-->
<template>
  <div class="impact-panel">
    <div class="panel-header">
      <h4 class="section-title">影响判断</h4>
      <el-tag size="small" :type="impactDirectionTagType(impact.direction) as any">
        {{ impactDirectionLabel(impact.direction) }}
      </el-tag>
      <el-tag size="small" :type="impactStrengthTagType(impact.strength) as any" effect="plain">
        强度：{{ impactStrengthLabel(impact.strength) }}
      </el-tag>
      <el-tag size="small" type="info" effect="plain">
        {{ formatImpactPeriod(impact.startDate, impact.endDate, impact.longTerm) }}
      </el-tag>
      <el-button v-if="!readOnly" size="small" type="primary" link class="edit-btn" @click="emit('edit')">
        修正影响评估
      </el-button>
    </div>
    <p v-if="impact.periodBasis" class="meta-line"><strong>有效期依据：</strong>{{ impact.periodBasis }}</p>
    <p v-if="impact.transmission" class="meta-line"><strong>传导逻辑：</strong>{{ impact.transmission }}</p>

    <h5 class="sub-title">波及板块</h5>
    <el-table v-if="impact.sectors?.length" :data="impact.sectors" size="small" stripe class="section-table">
      <el-table-column label="板块" min-width="130">
        <template #default="{ row }">
          <span>{{ row.sectorName || row.rawName }}</span>
          <span v-if="row.sectorCode" class="code-text">（{{ row.sectorCode }}）</span>
        </template>
      </el-table-column>
      <el-table-column label="方向" width="72">
        <template #default="{ row }">
          <el-tag size="small" :type="impactDirectionTagType(row.direction) as any" effect="plain">
            {{ impactDirectionLabel(row.direction) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="强度" width="64">
        <template #default="{ row }">{{ impactStrengthLabel(row.strength) }}</template>
      </el-table-column>
      <el-table-column label="影响" width="64">
        <template #default="{ row }">{{ row.relevance === 'INDIRECT' ? '间接' : '直接' }}</template>
      </el-table-column>
      <el-table-column label="匹配" width="84">
        <template #default="{ row }">{{ matchLabel(row.matchSource) }}</template>
      </el-table-column>
      <el-table-column prop="reason" label="理由" min-width="180" show-overflow-tooltip />
    </el-table>
    <el-empty v-else description="暂无板块影响" :image-size="56" />

    <h5 class="sub-title">相关个股</h5>
    <el-table v-if="impact.stocks?.length" :data="impact.stocks" size="small" stripe class="section-table">
      <el-table-column prop="code" label="代码" width="88" />
      <el-table-column prop="name" label="名称" width="110" show-overflow-tooltip />
      <el-table-column label="方向" width="72">
        <template #default="{ row }">
          <el-tag size="small" :type="impactDirectionTagType(row.direction) as any" effect="plain">
            {{ impactDirectionLabel(row.direction) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="reason" label="理由" min-width="200" show-overflow-tooltip />
    </el-table>
    <el-empty v-else description="暂无个股影响" :image-size="56" />

    <template v-if="impact.risks?.length">
      <h5 class="sub-title">风险与后续观察点</h5>
      <ul class="risk-list">
        <li v-for="(risk, idx) in impact.risks" :key="idx">{{ risk }}</li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'EventSectorImpactPanel' })

import type { InvestmentEventAnalysisResultV2 } from '@/types'
import {
  impactDirectionLabel,
  impactDirectionTagType,
  impactStrengthLabel,
  impactStrengthTagType,
  formatImpactPeriod,
} from '@/utils/investmentEvent'

defineProps<{
  impact: InvestmentEventAnalysisResultV2['impact']
  readOnly?: boolean
}>()

const emit = defineEmits<{ edit: [] }>()

function matchLabel(source?: string) {
  if (source === 'EXACT_CODE') return '代码精确'
  if (source === 'EXACT_NAME') return '名称精确'
  if (source === 'ALIAS') return '别名'
  if (source === 'MANUAL') return '人工'
  return 'AI'
}
</script>

<style scoped>
.panel-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0 8px;
}
.section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.edit-btn {
  margin-left: auto;
}
.meta-line {
  margin: 4px 0;
  line-height: 1.6;
  font-size: 13px;
  color: var(--text-regular, #606266);
}
.sub-title {
  margin: 10px 0 6px;
  font-size: 13px;
  font-weight: 600;
}
.code-text {
  color: var(--text-secondary, #909399);
  font-size: 12px;
}
.section-table {
  margin-bottom: 8px;
}
.risk-list {
  margin: 0 0 8px;
  padding-left: 18px;
  line-height: 1.7;
  color: var(--text-regular, #606266);
}
</style>
