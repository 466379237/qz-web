<!--
 * RiskConfigDialog 预警设置弹窗组件
 * 持仓详情页 - 配置持股状态、警戒线、撤离线
-->
<template>
  <el-dialog v-model="visible" title="预警设置" width="520px" :close-on-click-modal="false" draggable resizable @close="handleClose">
    <div class="risk-config">
      <div class="risk-row">
        <span class="risk-label">持股状态</span>
        <el-select v-model="form.holdingStatus" placeholder="选择状态" style="width: 140px;">
          <el-option
            v-for="opt in holdingStatusOpts"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
        <el-button size="small" type="primary" @click="handleSaveStatus" :loading="statusSaving">更新状态</el-button>
      </div>
      <div class="risk-row">
        <span class="risk-label">回跌线套餐</span>
        <DictSelect
          v-model="form.pullbackLinePackage"
          dict-key="pullback_line"
          style="width: 160px;"
          :clearable="false"
        />
      </div>
      <div class="risk-row">
        <span class="risk-label">警戒线</span>
        <el-input-number
          v-model="form.warningLine"
          :min="0"
          :max="100"
          :precision="2"
          :step="1"
          size="small"
          disabled
          style="width: 160px;"
        />
        <span class="risk-hint">% 亏损超过此比例时自动标记为「紧急」</span>
      </div>
      <div class="risk-row">
        <span class="risk-label">撤离线</span>
        <el-input-number
          v-model="form.withdrawalLine"
          :min="0"
          :max="100"
          :precision="2"
          :step="1"
          size="small"
          disabled
          style="width: 160px;"
        />
        <span class="risk-hint">% 亏损超过此比例时自动标记为「撤离」</span>
      </div>
      <div class="risk-row">
        <span class="risk-label" />
        <el-button size="small" type="primary" @click="handleSaveRiskConfig" :loading="riskSaving">保存配置</el-button>
        <el-tag v-if="dangerLevel === 'danger'" type="danger" size="small">当前状态：危险</el-tag>
        <el-tag v-else-if="dangerLevel === 'warning'" type="warning" size="small">当前状态：注意</el-tag>
        <el-tag v-else type="success" size="small">当前状态：安全</el-tag>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { updateHoldingStatus } from '@/api/holding'
import { saveStopLossConfig } from '@/api/stopLoss'
import DictSelect from '@/components/base/DictSelect.vue'
import { parsePullbackLinePackage } from '@/constants/strategyConfig'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'

/** 持股状态字典 */
const holdingStatusOpts = [
  { label: '持有', value: '持有' },
  { label: '试探', value: '试探' },
  { label: '稳定', value: '稳定' },
  { label: '紧急', value: '紧急' },
  { label: '撤离', value: '撤离' },
]

const props = defineProps<{
  modelValue: boolean
  stockCode: string
  holdingStatus: string
  warningLine?: number
  withdrawalLine?: number
  dangerLevel?: 'safe' | 'warning' | 'danger'
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
})

/** 表单数据 */
const form = reactive({
  holdingStatus: '持有',
  pullbackLinePackage: '40_70' as string,
  warningLine: 40 as number | undefined,
  withdrawalLine: 70 as number | undefined,
})

const riskSaving = ref(false)
const statusSaving = ref(false)

/** 从 props 同步到表单 */
watch(() => props.modelValue, async (val) => {
  if (val) {
    form.holdingStatus = props.holdingStatus || '持有'
    form.warningLine = props.warningLine ?? 40
    form.withdrawalLine = props.withdrawalLine ?? 70
    // 反查回跌线套餐
    await loadDictOptions('pullback_line')
    const candidate = props.warningLine !== undefined && props.warningLine !== null
      ? `${props.warningLine}_${props.withdrawalLine}`
      : ''
    const opts = getCachedDictOptions('pullback_line')
    form.pullbackLinePackage = opts.some(o => o.value === candidate) ? candidate : '40_70'
  }
})

/** 回跌线套餐联动：选择套餐时自动填充警戒线/撤离线 */
watch(() => form.pullbackLinePackage, (val) => {
  const parsed = parsePullbackLinePackage(val)
  if (parsed) {
    form.warningLine = parsed.warningLine
    form.withdrawalLine = parsed.withdrawalLine
  }
})

function handleClose() {
  visible.value = false
}

/** 更新持股状态 */
async function handleSaveStatus() {
  statusSaving.value = true
  try {
    await updateHoldingStatus(props.stockCode, form.holdingStatus)
    ElMessage.success('持股状态已更新')
    emit('saved')
  } catch {
    ElMessage.error('更新持股状态失败')
  } finally {
    statusSaving.value = false
  }
}

/** 保存警戒线/撤离线配置 */
async function handleSaveRiskConfig() {
  riskSaving.value = true
  try {
    await saveStopLossConfig(props.stockCode, {
      stockCode: props.stockCode,
      warningLine: form.warningLine,
      withdrawalLine: form.withdrawalLine,
      holdingStatus: form.holdingStatus,
    })
    ElMessage.success('风险配置已保存')
    emit('saved')
  } catch {
    ElMessage.error('保存风险配置失败')
  } finally {
    riskSaving.value = false
  }
}
</script>

<style scoped>
.risk-config {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.risk-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.risk-label {
  width: 70px;
  font-size: 13px;
  color: var(--text-secondary);
  flex-shrink: 0;
}
.risk-hint {
  font-size: 12px;
  color: var(--text-secondary);
}
</style>