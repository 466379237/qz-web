<!--
 * BaselineSettingDialog 条件单卡片「设置」弹窗
 *
 * 原来的「设为当前持仓」是一键把基数刷成持仓数，不给看也不给改。
 * 这里改成：基数 / 做T数都能直接填，基数旁有「当前持仓」小按钮一键回填。
 * 做T数差额由父组件补一笔做T记录凑上（系统里 T 数由未完成做T记录推导，没有独立可写字段）。
-->
<template>
  <EditDialog
    v-model="visible"
    title="设置基数与做T数"
    width="500px"
    :submitting="loading"
    @confirm="handleConfirm"
  >
    <template #form>
      <div class="bsd">
        <div class="bsd__row">
          <span class="bsd__label">当前持仓</span>
          <b>{{ holdingQty }} 股</b>
          <span class="bsd__muted">{{ stockName }} {{ stockCode }}</span>
        </div>

        <div class="bsd__field">
          <span class="bsd__label">基数</span>
          <el-input-number v-model="form.baselineQty" :min="1" :step="100" size="small" controls-position="right" />
          <el-button size="small" @click="fillHolding">当前持仓</el-button>
          <span class="bsd__muted">长期持有的底仓</span>
        </div>

        <div class="bsd__field">
          <span class="bsd__label">做T数</span>
          <el-input-number v-model="form.dotQty" :step="100" size="small" controls-position="right" />
          <span class="bsd__muted">正T填正数，反T填负数，0 = 没做T</span>
        </div>

        <div v-if="delta !== 0" class="bsd__field">
          <span class="bsd__label">补记录价</span>
          <el-input-number
            v-model="form.openPrice"
            :min="0"
            :precision="priceDigits"
            :step="priceStep"
            size="small"
            controls-position="right"
          />
          <span class="bsd__muted">按这个价补一笔{{ delta > 0 ? '正T' : '反T' }} × {{ Math.abs(delta) }} 股</span>
        </div>

        <div class="bsd__tip">
          参考：实际持仓 ≈ 基数 + 做T数 = {{ form.baselineQty }} + {{ form.dotQty }} = {{ form.baselineQty + form.dotQty }} 股
          <template v-if="delta !== 0">
            <br />做T数改了 {{ delta > 0 ? '+' : '' }}{{ delta }} 股，保存时会自动补一笔做T记录凑上（网格不算T数）。
          </template>
          <template v-else>
            <br />做T数没变，只保存基数。
          </template>
        </div>
      </div>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { EditDialog } from '@/components/base'
import { getPriceDigits } from '@/utils/format'

defineOptions({ name: 'BaselineSettingDialog' })

const props = withDefaults(defineProps<{
  modelValue: boolean
  stockCode: string
  stockName?: string
  /** 当前实际持仓（stock_pool.quantity） */
  holdingQty: number
  /** 当前基数，0 = 尚未建立 */
  baselineQty: number
  /** 当前做T数净额（正T − 反T） */
  dotQty: number
  /** 现价：补记录时默认按它登记 */
  price?: number
  loading?: boolean
}>(), {
  stockName: '',
  price: 0,
  loading: false,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [payload: { baselineQty: number; dotQty: number; openPrice: number }]
}>()

const visible = ref(false)
const form = reactive({ baselineQty: 0, dotQty: 0, openPrice: 0 })

const priceDigits = computed(() => getPriceDigits(props.stockCode))
const priceStep = computed(() => (priceDigits.value === 3 ? 0.001 : 0.01))
/** 相对当前做T数的差额：>0 补正T，<0 补反T */
const delta = computed(() => (Number(form.dotQty) || 0) - (Number(props.dotQty) || 0))

/** 每次打开都用最新口径重填，避免上次输入残留 */
watch(() => props.modelValue, (v) => {
  visible.value = v
  if (!v) return
  form.baselineQty = Number(props.baselineQty) || Number(props.holdingQty) || 1
  form.dotQty = Number(props.dotQty) || 0
  form.openPrice = Number(props.price) || 0
})
watch(visible, (v) => emit('update:modelValue', v))

function fillHolding() {
  const qty = Number(props.holdingQty) || 0
  if (qty <= 0) {
    ElMessage.warning('当前持仓是 0，没法填')
    return
  }
  form.baselineQty = qty
}

function handleConfirm() {
  const base = Number(form.baselineQty)
  // el-input-number 清空时是 null，按 0 处理（做T数 0 = 没挂单）
  const rawDot = form.dotQty as any
  const dot = rawDot === null || rawDot === undefined || rawDot === '' ? 0 : Number(rawDot)
  const price = Number(form.openPrice) || 0
  if (!Number.isInteger(base) || base <= 0) {
    ElMessage.warning('基数得是正整数')
    return
  }
  if (!Number.isInteger(dot)) {
    ElMessage.warning('做T数得是整数')
    return
  }
  if (delta.value !== 0 && !(price > 0)) {
    ElMessage.warning('补记录要填一个大于 0 的成交价')
    return
  }
  emit('confirm', { baselineQty: base, dotQty: dot, openPrice: price })
}
</script>

<style scoped>
.bsd {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 13px;
}
.bsd__row,
.bsd__field {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bsd__label {
  width: 72px;
  flex-shrink: 0;
  color: var(--text-secondary, #909399);
}
.bsd__muted {
  color: var(--text-placeholder, #c0c4cc);
  font-size: 12px;
}
.bsd__tip {
  padding: 8px;
  border-radius: 4px;
  background: var(--fill-color-light, #f5f7fa);
  color: var(--text-secondary, #909399);
  font-size: 12px;
  line-height: 1.6;
}
</style>
