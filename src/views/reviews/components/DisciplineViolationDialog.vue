<!--
 * DisciplineViolationDialog 违纪记录只读明细弹窗
 * 由股票名称旁的「违纪 N」标签触发，仅展示当前股票的全部违纪记录，不提供处理操作。
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="违纪记录"
    width="600px"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <div class="discipline-dialog__lead">
      {{ stockName }} {{ stockCode }} · 共 {{ violations.length }} 条
    </div>

    <el-empty v-if="violations.length === 0" description="该股票暂无违纪记录" :image-size="64" />
    <el-table v-else :data="violations" max-height="420" size="small" border>
      <el-table-column label="日期" width="100">
        <template #default="{ row }">{{ normalizeDate(row.tradeDate) }}</template>
      </el-table-column>
      <el-table-column label="级别" width="76">
        <template #default="{ row }">
          <el-tag size="small" :type="severityMeta(row.severity).type" effect="dark">
            {{ severityMeta(row.severity).label }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="130">
        <template #default="{ row }">{{ typeLabel(row.violationType) }}</template>
      </el-table-column>
      <el-table-column label="操作内容" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.operationDetail }}</template>
      </el-table-column>
      <el-table-column label="当日序号" width="84" align="center">
        <template #default="{ row }">{{ row.occurrenceNo }}</template>
      </el-table-column>
      <el-table-column label="状态" width="80">
        <template #default="{ row }">{{ statusLabel(row.status) }}</template>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>

<script setup lang="ts">
import {
  DISCIPLINE_SEVERITY_META,
  DISCIPLINE_STATUS_LABEL,
  DISCIPLINE_TYPE_LABEL,
} from '@/constants/buyPlan'
import type { DisciplineSeverity, DisciplineStatus, DisciplineViolation, DisciplineViolationType } from '@/types'

defineOptions({ name: 'DisciplineViolationDialog' })

withDefaults(defineProps<{
  modelValue: boolean
  stockName?: string
  stockCode?: string
  violations?: DisciplineViolation[]
}>(), {
  stockName: '',
  stockCode: '',
  violations: () => [],
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
}>()

const severityMeta = (severity: string) =>
  DISCIPLINE_SEVERITY_META[severity as DisciplineSeverity] || { label: severity, type: 'info' }
const typeLabel = (type: string) => DISCIPLINE_TYPE_LABEL[type as DisciplineViolationType] || type
const statusLabel = (status: string) => DISCIPLINE_STATUS_LABEL[status as DisciplineStatus] || status

/** 后端 DATE 列可能返回 ISO 时间串，这里统一截成 YYYY-MM-DD */
function normalizeDate(value?: string | null): string {
  return String(value || '').slice(0, 10)
}
</script>

<style scoped>
.discipline-dialog__lead {
  margin-bottom: 10px;
  font-size: 13px;
  color: var(--text-secondary, #909399);
}
</style>
