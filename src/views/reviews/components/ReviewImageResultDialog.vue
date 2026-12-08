<template>
  <el-dialog
    :model-value="modelValue"
    title="截图识别结果校对"
    width="96%"
    top="4vh"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-tabs v-model="activeTab">
      <el-tab-pane :label="`持仓（${holdings.length}）`" name="holdings">
        <el-alert type="warning" :closable="false" show-icon class="result-dialog__tip">
          默认仅导入数量 &gt; 0 且代码有效的行。请核对“成本价/最新价”两列，顺序颠倒会导致成本错误。
        </el-alert>
        <el-table :data="holdings" size="small" border max-height="56vh" row-key="_key">
          <el-table-column width="46" align="center">
            <template #default="{ row }">
              <el-checkbox v-model="row._selected" :disabled="Number(row.quantity) <= 0 || !/^\d{6}$/.test(row.stockCode)" />
            </template>
          </el-table-column>
          <el-table-column prop="rowNo" label="行" width="50" />
          <el-table-column label="代码" width="100">
            <template #default="{ row }"><el-input v-model="row.stockCode" size="small" /></template>
          </el-table-column>
          <el-table-column label="名称" min-width="120">
            <template #default="{ row }"><el-input v-model="row.stockName" size="small" /></template>
          </el-table-column>
          <el-table-column label="持仓数量" width="120">
            <template #default="{ row }"><el-input-number v-model="row.quantity" :min="0" :controls="false" size="small" style="width: 100%" /></template>
          </el-table-column>
          <el-table-column label="成本价" width="110">
            <template #default="{ row }"><el-input-number v-model="row.costPrice" :min="0" :precision="3" :controls="false" size="small" style="width: 100%" /></template>
          </el-table-column>
          <el-table-column label="最新价" width="110">
            <template #default="{ row }"><el-input-number v-model="row.latestPrice" :min="0" :precision="3" :controls="false" size="small" style="width: 100%" /></template>
          </el-table-column>
          <el-table-column label="仓位%" width="90" prop="positionPercent" />
          <el-table-column label="核对提示" min-width="150">
            <template #default="{ row }">
              <el-tag v-if="Number(row.quantity) === 0" type="info" size="small">0 持仓不导入</el-tag>
              <el-tag v-else-if="row.truncatedFields?.length" type="warning" size="small">有截断，请核对</el-tag>
              <span v-else class="result-dialog__muted">—</span>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane :label="`条件单（${conditions.length}）`" name="conditions">
        <el-alert type="info" :closable="false" show-icon class="result-dialog__tip">
          全部状态均展示。最低止损价的止盈止损、最新监控中网格进入主配置；暂停网格进入冻结点；反弹买入全部转做T条件单。
        </el-alert>
        <el-table :data="conditions" size="small" border max-height="56vh" row-key="_key">
          <el-table-column width="46" align="center">
            <template #default="{ row }"><el-checkbox v-model="row._selected" /></template>
          </el-table-column>
          <el-table-column prop="rowNo" label="行" width="50" />
          <el-table-column label="状态/类型" width="130">
            <template #default="{ row }">
              <el-input v-model="row.statusText" size="small" placeholder="状态" />
              <el-select v-model="row.category" size="small" style="width: 100%; margin-top: 4px">
                <el-option v-for="(label, value) in categoryLabels" :key="value" :label="label" :value="value" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="代码/名称" width="130">
            <template #default="{ row }">
              <el-input v-model="row.stockCode" size="small" />
              <el-input v-model="row.stockName" size="small" class="result-dialog__name" />
            </template>
          </el-table-column>
          <el-table-column label="触发条件（原文）" min-width="280">
            <template #default="{ row }">
              <div class="result-dialog__raw">{{ row.conditionText }}</div>
              <el-tag v-if="row.truncatedFields?.length" type="warning" size="small">截断：{{ row.truncatedFields.join(',') }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="关键值" width="190">
            <template #default="{ row }">
              <div class="result-dialog__numbers">
                <label v-if="['GRID','TP_SL'].includes(row.category)">基准 <el-input-number v-model="row.basePrice" :controls="false" size="small" /></label>
                <label v-if="['TP_SL','STOP_LOSS'].includes(row.category)">止损 <el-input-number v-model="row.slPrice" :controls="false" size="small" /></label>
                <label v-if="row.category === 'TP_SL'">止盈 <el-input-number v-model="row.tpPrice" :controls="false" size="small" /></label>
                <label v-if="row.category === 'DIP_BUY'">监控 <el-input-number v-model="row.monitorPrice" :controls="false" size="small" /></label>
                <label v-if="row.category === 'DIP_BUY'">反弹% <el-input-number v-model="row.bouncePct" :controls="false" size="small" /></label>
                <label v-if="row.category === 'GRID'">涨% <el-input-number v-model="row.risePct" :controls="false" size="small" /></label>
                <label v-if="row.category === 'GRID'">跌% <el-input-number v-model="row.fallPct" :controls="false" size="small" /></label>
                <label v-if="row.category === 'GRID'">下限 <el-input-number v-model="row.priceLower" :controls="false" size="small" /></label>
                <label v-if="row.category === 'GRID'">上限 <el-input-number v-model="row.priceUpper" :controls="false" size="small" /></label>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="数量" width="120">
            <template #default="{ row }">
              <el-input-number v-model="row.quantityValue" :min="0" :controls="false" size="small" style="width: 100%" />
              <div class="result-dialog__qty">{{ row.quantityMode === 'AMOUNT' ? '金额委托，需人工换算' : row.quantityText }}</div>
            </template>
          </el-table-column>
          <el-table-column prop="createdAtText" label="创建时间" width="155" />
          <el-table-column prop="validUntilText" label="有效期至" width="160" />
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="handleConfirm">使用所选结果</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import type { ConditionCategory, ConditionImageRow, HoldingImageRow } from '@/types/reviewImageImport'

defineOptions({ name: 'ReviewImageResultDialog' })

const props = defineProps<{
  modelValue: boolean
  holdings: HoldingImageRow[]
  conditions: ConditionImageRow[]
  initialTab?: 'holdings' | 'conditions'
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: [kind: 'holdings' | 'conditions']
}>()

const activeTab = ref<'holdings' | 'conditions'>('holdings')
watch(() => props.modelValue, (open) => {
  if (open) activeTab.value = props.initialTab || (props.holdings.length ? 'holdings' : 'conditions')
})

const categoryLabels: Record<ConditionCategory, string> = {
  GRID: '网格交易',
  TP_SL: '止盈止损',
  STOP_LOSS: '止损卖出',
  DIP_BUY: '反弹买入',
  PULLBACK_SELL: '回落卖出',
  OTHER: '其他',
}

function handleConfirm() {
  emit('confirm', activeTab.value)
  emit('update:modelValue', false)
}
</script>

<style scoped>
.result-dialog__tip { margin-bottom: 8px; }
.result-dialog__name { margin-top: 4px; }
.result-dialog__raw { white-space: normal; line-height: 1.5; margin-bottom: 4px; }
.result-dialog__numbers { display: flex; flex-direction: column; gap: 4px; }
.result-dialog__numbers label { display: flex; align-items: center; justify-content: space-between; gap: 4px; font-size: 12px; }
.result-dialog__numbers :deep(.el-input-number) { width: 92px; }
.result-dialog__qty { font-size: 11px; color: var(--el-text-color-secondary); line-height: 1.4; }
.result-dialog__muted { color: var(--el-text-color-placeholder); }
</style>
