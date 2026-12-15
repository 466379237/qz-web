<!--
 * 做T 首腿登记表单（反T 卖出 / 正T 买入）
 * 只收集并提交字段，不自行算价：不亏价/目标价一律展示后端返回值。
-->
<template>
  <el-form ref="formRef" :model="form" label-width="86px" size="small" class="dot-open-form">
    <el-row :gutter="8">
      <el-col :span="12">
        <el-form-item :label="`${dirMeta.openSideLabel}价格`">
          <el-input-number v-model="form.openPrice" :precision="priceDigits" :step="priceStep" :min="priceStep" controls-position="right" style="width: 100%;" />
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="数量（股）">
          <el-input-number v-model="form.openQty" :min="qtyStep" :step="qtyStep" controls-position="right" style="width: 100%;" />
        </el-form-item>
      </el-col>
    </el-row>

    <el-form-item label="登记日期">
      <el-date-picker
        v-model="form.openTime"
        type="date"
        value-format="YYYY-MM-DD"
        format="YYYY-MM-DD"
        placeholder="默认当天（仅登记日期）"
        style="width: 100%;"
      />
    </el-form-item>

    <el-form-item label="目标口径">
      <el-radio-group v-model="form.targetMode" size="small">
        <el-radio-button value="RATE">按收益率</el-radio-button>
        <el-radio-button value="AMOUNT">固定金额</el-radio-button>
      </el-radio-group>
    </el-form-item>

    <el-form-item v-if="form.targetMode === 'RATE'" label="目标收益率">
      <el-radio-group v-model="targetRatePct" size="small">
        <el-radio-button v-for="item in DOT_TARGET_PRESETS" :key="item.value" :value="item.value * 100">
          {{ item.label }}
        </el-radio-button>
      </el-radio-group>
      <el-input-number v-model="targetRatePct" :precision="1" :step="0.1" :min="0.1" controls-position="right" size="small" style="width: 110px; margin-left: 6px;" />
      <span class="dot-open-form__unit">%</span>
    </el-form-item>
    <el-form-item v-else label="目标金额">
      <el-input-number v-model="form.targetAmount" :precision="2" :step="10" :min="0.01" controls-position="right" style="width: 160px;" />
      <span class="dot-open-form__unit">元</span>
    </el-form-item>

    <el-form-item v-if="direction === 'BUY_FIRST'" label="可用资金">
      <el-input-number v-model="form.availableCash" :precision="2" :step="1000" :min="0" controls-position="right" style="width: 160px;" />
      <span class="dot-open-form__unit">元（需为买入金额 + 预留现金）</span>
    </el-form-item>

    <el-form-item label="备注">
      <el-input v-model="form.note" maxlength="255" show-word-limit placeholder="可选，例如挂单思路" />
    </el-form-item>

    <el-divider content-position="left" class="dot-open-form__divider">条件单（可选）</el-divider>
    <el-form-item label="条件单类型">
      <el-select v-model="form.triggerMode" clearable placeholder="不设置" size="small" style="width: 160px;">
        <el-option
          v-for="item in DOT_TRIGGER_MODE_OPTIONS"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
    </el-form-item>
    <el-row v-if="form.triggerMode" :gutter="8">
      <el-col :span="12">
        <el-form-item label="监控价" label-width="72px">
          <el-input-number v-model="form.triggerMonitorPrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" style="width: 100%;" />
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="幅度(%)" label-width="72px">
          <el-input-number v-model="form.triggerPct" :precision="2" :step="0.1" :min="0" :max="100" controls-position="right" style="width: 100%;" />
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="目标价" label-width="72px">
          <el-input-number v-model="form.triggerTargetPrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" style="width: 100%;" />
        </el-form-item>
      </el-col>
    </el-row>

    <el-collapse class="dot-open-form__fees">
      <el-collapse-item name="fees">
        <template #title>
          <span class="dot-open-form__fees-title">
            <el-switch v-model="form.feeOverride" size="small" @click.stop />
            手工覆盖费用（按券商成交单填写）
          </span>
        </template>
        <el-row v-if="form.feeOverride" :gutter="8">
          <el-col :span="12">
            <el-form-item label="佣金" label-width="56px">
              <el-input-number v-model="form.fees.commission" :precision="2" :min="0" :step="0.01" controls-position="right" size="small" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="印花税" label-width="56px">
              <el-input-number v-model="form.fees.stamp" :precision="2" :min="0" :step="0.01" controls-position="right" size="small" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="过户费" label-width="56px">
              <el-input-number v-model="form.fees.transfer" :precision="2" :min="0" :step="0.01" controls-position="right" size="small" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="其它" label-width="56px">
              <el-input-number v-model="form.fees.other" :precision="2" :min="0" :step="0.01" controls-position="right" size="small" style="width: 100%;" />
            </el-form-item>
          </el-col>
        </el-row>
        <div v-else class="dot-open-form__fees-hint">默认按系统费率计算（佣金/印花税/过户费/其它）</div>
      </el-collapse-item>
    </el-collapse>

    <div class="dot-open-form__actions">
      <el-button size="small" @click="emit('cancel')">{{ isEdit ? '取消编辑' : '重置' }}</el-button>
      <el-button size="small" type="primary" :loading="loading" @click="handleSubmit">
        {{ isEdit ? '保存首腿' : `登记${dirMeta.openSideLabel}` }}
      </el-button>
    </div>
  </el-form>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTOpenLegForm' })

import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { nowBeijing as dayjs } from '@/utils/dayjs'
import { DOT_DIRECTION_META, DOT_TARGET_PRESETS } from '@/constants/doT'
import { DOT_TRIGGER_MODE_OPTIONS } from '@/constants/doTEntry'
import { getPriceDigits } from '@/utils/format'
import type { DoTCreatePayload, DoTDirection, DoTRecord, DoTSecurityType, DoTTargetMode, DoTTriggerMode } from '@/types/doT'

const props = withDefaults(defineProps<{
  direction: DoTDirection
  stockCode: string
  stockName?: string
  securityType?: DoTSecurityType
  record?: DoTRecord | null
  loading?: boolean
}>(), { stockName: '', securityType: 'STOCK', record: null, loading: false })

const emit = defineEmits<{
  submit: [payload: DoTCreatePayload]
  cancel: []
}>()

const formRef = ref()
const form = reactive({
  openPrice: 10 as number | null,
  openQty: 1000 as number | null,
  openTime: dayjs().format('YYYY-MM-DD'),
  targetMode: 'RATE' as DoTTargetMode,
  targetAmount: 50 as number | null,
  availableCash: 50000 as number | null,
  note: '',
  feeOverride: false,
  fees: { commission: 0, stamp: 0, transfer: 0, other: 0 },
  /** 条件单（可选，只做记录，不参与算价；手工表单沿用旧摘要字段） */
  triggerMode: null as DoTTriggerMode | null,
  triggerMonitorPrice: null as number | null,
  triggerPct: null as number | null,
  triggerTargetPrice: null as number | null,
  trainingOrderId: null as number | null,
})
const targetRatePct = ref<number | null>(0.5)

const dirMeta = computed(() => DOT_DIRECTION_META[props.direction])
const isEdit = computed(() => !!props.record)
const priceDigits = computed(() => getPriceDigits(props.stockCode))
const priceStep = computed(() => (priceDigits.value === 2 ? 0.01 : 0.001))
const qtyStep = computed(() => (priceDigits.value === 2 ? 100 : 1))

/** 编辑态 / 切换股票时回填或重置，避免串股数据 */
watch(
  () => [props.stockCode, props.direction, props.record?.id] as const,
  () => applyDefaults(),
  { immediate: true },
)

function applyDefaults() {
  const record = props.record
  if (record) {
    form.openPrice = record.openPrice
    form.openQty = record.openQty
    // 首腿只保留日期：老记录带时刻时截取日期部分，避免日期控件解析失败
    form.openTime = record.openTime?.slice(0, 10) || dayjs().format('YYYY-MM-DD')
    form.targetMode = record.targetMode
    form.targetAmount = record.targetAmount ?? 50
    form.availableCash = record.availableCashAtOpen ?? 50000
    form.note = record.note || ''
    form.feeOverride = Boolean(record.feeOverride)
    form.fees = {
      commission: record.openFee?.commission ?? 0,
      stamp: record.openFee?.stamp ?? 0,
      transfer: record.openFee?.transfer ?? 0,
      other: record.openFee?.other ?? 0,
    }
    targetRatePct.value = record.targetRate != null ? record.targetRate * 100 : 0.5
    form.triggerMode = record.triggerMode ?? null
    form.triggerMonitorPrice = record.triggerMonitorPrice ?? null
    form.triggerPct = record.triggerPct ?? null
    form.triggerTargetPrice = record.triggerTargetPrice ?? null
    form.trainingOrderId = record.trainingOrderId ?? null
    return
  }
  form.openPrice = 10
  form.openQty = qtyStep.value
  form.openTime = dayjs().format('YYYY-MM-DD')
  form.targetMode = 'RATE'
  form.targetAmount = 50
  form.availableCash = 50000
  form.note = ''
  form.feeOverride = false
  form.fees = { commission: 0, stamp: 0, transfer: 0, other: 0 }
  targetRatePct.value = 0.5
  form.triggerMode = null
  form.triggerMonitorPrice = null
  form.triggerPct = null
  form.triggerTargetPrice = null
  form.trainingOrderId = null
}

function handleSubmit() {
  const price = Number(form.openPrice)
  const qty = Number(form.openQty)
  if (!Number.isFinite(price) || price <= 0) return ElMessage.warning('请填写有效的成交价')
  if (!Number.isInteger(qty) || qty <= 0) return ElMessage.warning('数量必须为正整数')
  if (props.stockCode && priceDigits.value === 2 && qty % 100 !== 0) {
    return ElMessage.warning('股票数量必须为 100 的整数倍')
  }
  if (!form.openTime) return ElMessage.warning('请选择登记日期')
  if (props.direction === 'BUY_FIRST') {
    const cash = Number(form.availableCash)
    if (!Number.isFinite(cash) || cash <= 0) return ElMessage.warning('正T 需填写可用资金')
  }
  if (form.targetMode === 'RATE') {
    if (!targetRatePct.value || targetRatePct.value <= 0) return ElMessage.warning('请填写目标收益率')
  } else if (!form.targetAmount || form.targetAmount <= 0) {
    return ElMessage.warning('请填写目标金额')
  }
  if (form.feeOverride) {
    const feeValues = Object.values(form.fees)
    if (feeValues.some((value) => !Number.isFinite(Number(value)) || Number(value) < 0)) {
      return ElMessage.warning('手工费用不能为负数')
    }
  }

  emit('submit', {
    direction: props.direction,
    stockCode: props.stockCode,
    stockName: props.stockName || undefined,
    openPrice: price,
    openQty: qty,
    openTime: form.openTime,
    availableCash: props.direction === 'BUY_FIRST' ? Number(form.availableCash) : undefined,
    targetMode: form.targetMode,
    targetRate: form.targetMode === 'RATE' ? Number(targetRatePct.value) / 100 : undefined,
    targetAmount: form.targetMode === 'AMOUNT' ? Number(form.targetAmount) : undefined,
    fees: form.feeOverride
      ? {
          commission: Number(form.fees.commission),
          stamp: Number(form.fees.stamp),
          transfer: Number(form.fees.transfer),
          other: Number(form.fees.other),
        }
      : undefined,
    note: form.note?.trim() || undefined,
    ...(form.triggerMode
      ? {
          triggerMode: form.triggerMode,
          triggerMonitorPrice: form.triggerMonitorPrice ?? undefined,
          triggerPct: form.triggerPct ?? undefined,
          triggerTargetPrice: form.triggerTargetPrice ?? undefined,
          trainingOrderId: form.trainingOrderId ?? undefined,
        }
      : {}),
  })
}
</script>

<style scoped>
.dot-open-form__unit {
  margin-left: 6px;
  font-size: 12px;
  color: var(--text-tertiary);
}

.dot-open-form__fees {
  margin-bottom: 8px;
  border: none;
}

.dot-open-form__fees-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-open-form__fees-hint {
  font-size: 12px;
  color: var(--text-tertiary);
  padding-left: 2px;
}

.dot-open-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
