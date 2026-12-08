<template>
  <el-dialog
    :model-value="modelValue"
    title="确认条件单导入"
    width="900px"
    top="6vh"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="股池配置将按下列差异覆盖；缺失/截断字段不会提交。反弹买入会生成未完成的做T条件单，监控价仅作参考首腿价，不代表真实成交。"
      class="diff-dialog__alert"
    />

    <div class="diff-dialog__section-title">一、条件交易配置（按股票选择）</div>
    <el-empty v-if="!plans.length" description="没有可回填的股池配置" :image-size="50" />
    <el-table v-else :data="plans" size="small" border max-height="330">
      <el-table-column width="46" align="center">
        <template #default="{ row }">
          <el-checkbox v-model="selectedCodes[row.stockCode]" :disabled="!row.poolId || !row.changes.length" />
        </template>
      </el-table-column>
      <el-table-column label="股票" width="140">
        <template #default="{ row }">{{ row.stockName }}<br>{{ row.stockCode }}</template>
      </el-table-column>
      <el-table-column label="旧值 → 识别值" min-width="390">
        <template #default="{ row }">
          <div v-for="change in row.changes" :key="change.field" class="diff-dialog__change">
            <span class="diff-dialog__field">{{ change.label }}</span>
            <span class="diff-dialog__old">{{ change.oldValue }}</span>
            <span>→</span>
            <span class="diff-dialog__new">{{ change.newValue }}</span>
          </div>
          <div v-if="!row.changes.length" class="diff-dialog__muted">无可更新字段</div>
        </template>
      </el-table-column>
      <el-table-column label="提示" min-width="190">
        <template #default="{ row }">
          <div v-for="warning in row.warnings" :key="warning" class="diff-dialog__warning">{{ warning }}</div>
          <el-tag v-if="row.duplicateFreeze" type="info" size="small">部分冻结点已存在，将跳过</el-tag>
        </template>
      </el-table-column>
    </el-table>

    <div class="diff-dialog__section-title">二、反弹买入 → 做T条件单（逐条选择）</div>
    <el-empty v-if="!dots.length" description="没有反弹买入单" :image-size="50" />
    <el-table v-else :data="dots" size="small" border max-height="260">
      <el-table-column width="46" align="center">
        <template #default="{ row }"><el-checkbox v-model="selectedDots[row.key]" :disabled="row.errors.length > 0" /></template>
      </el-table-column>
      <el-table-column prop="rowNo" label="行" width="50" />
      <el-table-column label="股票" width="140">
        <template #default="{ row }">{{ row.stockName }} {{ row.stockCode }}</template>
      </el-table-column>
      <el-table-column label="监控价/反弹" width="150">
        <template #default="{ row }">{{ row.monitorPrice ?? '—' }} / {{ row.bouncePct ?? '—' }}%</template>
      </el-table-column>
      <el-table-column label="数量" width="100" prop="quantity" />
      <el-table-column label="有效交易日" width="130">
        <template #default="{ row }">
          <el-input-number v-model="row.validDays" :min="0" :max="250" :controls="false" size="small" style="width: 90px" />
        </template>
      </el-table-column>
      <el-table-column label="校验" min-width="190">
        <template #default="{ row }">
          <span v-if="row.errors.length" class="diff-dialog__warning">{{ row.errors.join('；') }}</span>
          <span v-else class="diff-dialog__muted">将生成 OPEN 记录，不计真实成交</span>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="result" class="diff-dialog__result">
      已更新股池 {{ result.updatedPools }} 只；新增做T {{ result.createdDots }} 条；已存在 {{ result.duplicatedDots }} 条；失败 {{ result.failed.length }} 项。
      <div v-for="failure in result.failed" :key="failure.key" class="diff-dialog__warning">{{ failure.key }}：{{ failure.message }}</div>
    </div>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>
      <el-button type="primary" :loading="committing" :disabled="!!result" @click="handleConfirm">
        {{ result ? '已提交' : '确认导入所选内容' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive, watch } from 'vue'
import type { ConditionCommitResult, DotImportDraft, StockImportPlan } from '@/types/reviewImageImport'

defineOptions({ name: 'ReviewImportDiffDialog' })

const props = defineProps<{
  modelValue: boolean
  plans: StockImportPlan[]
  dots: DotImportDraft[]
  committing: boolean
  result: ConditionCommitResult | null
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: [payload: { stockCodes: string[]; dotKeys: string[] }]
}>()

const selectedCodes = reactive<Record<string, boolean>>({})
const selectedDots = reactive<Record<string, boolean>>({})

watch(() => props.modelValue, (open) => {
  if (!open) return
  Object.keys(selectedCodes).forEach((key) => delete selectedCodes[key])
  Object.keys(selectedDots).forEach((key) => delete selectedDots[key])
  props.plans.forEach((plan) => { selectedCodes[plan.stockCode] = plan.poolId > 0 && plan.changes.length > 0 })
  props.dots.forEach((dot) => { selectedDots[dot.key] = dot.errors.length === 0 })
}, { immediate: true })

function handleConfirm() {
  emit('confirm', {
    stockCodes: Object.entries(selectedCodes).filter(([, selected]) => selected).map(([code]) => code),
    dotKeys: Object.entries(selectedDots).filter(([, selected]) => selected).map(([key]) => key),
  })
}
</script>

<style scoped>
.diff-dialog__alert { margin-bottom: 10px; }
.diff-dialog__section-title { margin: 12px 0 8px; font-weight: 600; font-size: 14px; }
.diff-dialog__change { display: grid; grid-template-columns: 86px minmax(90px, 1fr) 18px minmax(90px, 1fr); gap: 6px; align-items: center; font-size: 12px; line-height: 1.6; }
.diff-dialog__field { color: var(--el-text-color-secondary); }
.diff-dialog__old { color: var(--el-text-color-placeholder); word-break: break-all; }
.diff-dialog__new { color: var(--el-color-primary); word-break: break-all; }
.diff-dialog__warning { color: var(--el-color-warning-dark-2); font-size: 12px; line-height: 1.6; }
.diff-dialog__muted { color: var(--el-text-color-secondary); font-size: 12px; }
.diff-dialog__result { margin-top: 10px; font-size: 13px; line-height: 1.7; }
</style>
