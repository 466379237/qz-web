<!--
 * 做T 第二腿登记表单（反T 回买 / 正T 回卖）
 * 方向由首腿方向锁定（反T 只能 BUY、正T 只能 SELL），数量不得超过剩余未回补。
-->
<template>
  <el-form :model="form" label-width="86px" size="small" class="dot-close-form">
    <div class="dot-close-form__summary">
      <span class="dot-close-form__badge">{{ dirMeta.shortLabel }}</span>
      <span>首腿 {{ dirMeta.openSideLabel }} {{ formatPrice(record.openPrice, record.stockCode) }} × {{ record.openQty }} 股</span>
      <span>剩余 <b>{{ remainingRef }}</b> 股</span>
      <el-tag size="small" :type="dotStatusTagType(record.status)">{{ dotStatusLabel(record.status, record.direction) }}</el-tag>
    </div>

    <el-row :gutter="8">
      <el-col :span="12">
        <el-form-item :label="`${dirMeta.closeSideLabel}价格`">
          <el-input-number v-model="form.price" :precision="priceDigits" :step="priceStep" :min="priceStep" controls-position="right" style="width: 100%;" />
        </el-form-item>
      </el-col>
      <el-col :span="12">
        <el-form-item label="数量（股）">
          <el-input-number v-model="form.qty" :min="qtyStep" :max="remainingRef" :step="qtyStep" controls-position="right" style="width: 100%;" />
        </el-form-item>
      </el-col>
    </el-row>

    <el-form-item label="成交时间">
      <el-date-picker
        v-model="form.filledAt"
        type="datetime"
        value-format="YYYY-MM-DD HH:mm:ss"
        format="YYYY-MM-DD HH:mm:ss"
        placeholder="成交时间"
        style="width: 100%;"
      />
    </el-form-item>

    <el-form-item label="备注">
      <el-input v-model="form.note" maxlength="255" show-word-limit placeholder="可选，例如分批回补说明" />
    </el-form-item>

    <div class="dot-close-form__hint">
      方向已锁定为「{{ dirMeta.closeSideLabel }}」；数量不得超过剩余 {{ remainingRef }} 股（后端会再次校验）。
    </div>

    <div class="dot-close-form__actions">
      <el-button size="small" @click="emit('cancel')">取消</el-button>
      <el-button size="small" type="primary" :loading="loading" @click="handleSubmit">
        登记{{ dirMeta.closeSideLabel }}
      </el-button>
    </div>
  </el-form>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTCloseLegForm' })

import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { nowBeijing as dayjs } from '@/utils/dayjs'
import { DOT_DIRECTION_META, dotStatusLabel, dotStatusTagType } from '@/constants/doT'
import { formatPrice, getPriceDigits } from '@/utils/format'
import { remainingQty } from '@/utils/doT'
import type { DoTAddFillPayload, DoTRecord } from '@/types/doT'

const props = withDefaults(defineProps<{
  record: DoTRecord
  loading?: boolean
}>(), { loading: false })

const emit = defineEmits<{
  submit: [payload: DoTAddFillPayload]
  cancel: []
}>()

const dirMeta = computed(() => DOT_DIRECTION_META[props.record.direction])
const remainingRef = computed(() => remainingQty(props.record))
const priceDigits = computed(() => getPriceDigits(props.record.stockCode))
const priceStep = computed(() => (priceDigits.value === 2 ? 0.01 : 0.001))
const qtyStep = computed(() => (priceDigits.value === 2 ? 100 : 1))

const form = reactive<{
  price: number | null
  qty: number | null
  filledAt: string
  note: string
}>({
  price: null,
  qty: 0,
  filledAt: '',
  note: '',
})

/** 切换记录时重置：价格不预填（避免暗示），数量默认剩余未回补 */
watch(
  () => props.record.id,
  () => {
    form.price = null
    form.qty = remainingRef.value
    form.filledAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
    form.note = ''
  },
  { immediate: true },
)

function handleSubmit() {
  const price = Number(form.price)
  const qty = Number(form.qty)
  if (!Number.isFinite(price) || price <= 0) return ElMessage.warning('请填写有效的成交价')
  if (!Number.isInteger(qty) || qty <= 0) return ElMessage.warning('数量必须为正整数')
  if (remainingRef.value <= 0) return ElMessage.warning('该记录已无剩余数量')
  if (qty > remainingRef.value) return ElMessage.warning(`数量不能超过剩余 ${remainingRef.value} 股`)
  if (priceDigits.value === 2 && qty % 100 !== 0) return ElMessage.warning('股票数量必须为 100 的整数倍')
  if (!form.filledAt) return ElMessage.warning('请选择成交时间')

  emit('submit', {
    side: props.record.direction === 'BUY_FIRST' ? 'SELL' : 'BUY',
    price,
    qty,
    filledAt: form.filledAt,
    note: form.note?.trim() || undefined,
  })
}
</script>

<style scoped>
.dot-close-form__summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-close-form__badge {
  padding: 0 6px;
  border-radius: 4px;
  background: var(--warning-light);
  color: var(--warning);
  font-size: 11px;
}

.dot-close-form__hint {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--text-tertiary);
}

.dot-close-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
