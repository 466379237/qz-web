<!--
 * ConditionOrderTypeForm 复盘页条件单录入表单
 * 只收集 4 类在库条件单（网格 / 止盈止损 / 回落卖出 / 反弹买入），不再提供「上涨卖出」入口。
 * 参数结构与后端 validateTriggerParams 口径对齐；落库由父组件用草稿调用 createDoTRecord。
-->
<template>
  <el-form :model="form" label-width="88px" size="small" class="co-type-form">
    <el-form-item label="条件单类型">
      <el-radio-group v-model="form.mode" size="small">
        <el-radio-button v-for="opt in MODE_OPTIONS" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </el-radio-button>
      </el-radio-group>
    </el-form-item>

    <!-- 反弹买入 -->
    <template v-if="form.mode === 'DIP_BUY'">
      <el-form-item label="监控价">
        <el-input-number v-model="form.monitorPrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" style="width: 100%" />
      </el-form-item>
      <el-form-item label="反弹幅度">
        <el-input-number v-model="form.bouncePct" :precision="2" :step="0.5" :min="0" controls-position="right" style="width: 100%" />
        <span class="co-type-form__unit">%</span>
      </el-form-item>
    </template>

    <!-- 回落卖出 -->
    <template v-else-if="form.mode === 'PULLBACK_SELL'">
      <el-form-item label="监控价">
        <el-input-number v-model="form.monitorPrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" style="width: 100%" />
      </el-form-item>
      <el-form-item label="回落幅度">
        <el-input-number v-model="form.pullbackPct" :precision="2" :step="0.5" :min="0" controls-position="right" style="width: 100%" />
        <span class="co-type-form__unit">%</span>
      </el-form-item>
    </template>

    <!-- 止盈止损 -->
    <template v-else-if="form.mode === 'TP_SL'">
      <el-form-item label="基准价">
        <el-input-number v-model="form.basePrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" style="width: 100%" />
      </el-form-item>
      <el-form-item label="止盈">
        <el-radio-group v-model="form.tpMode" size="small" style="margin-right: 8px">
          <el-radio-button value="pct">涨幅 %</el-radio-button>
          <el-radio-button value="price">价格</el-radio-button>
        </el-radio-group>
        <el-input-number v-if="form.tpMode === 'pct'" v-model="form.tpPct" :precision="2" :step="0.5" :min="0" controls-position="right" size="small" style="width: 110px" />
        <el-input-number v-else v-model="form.tpPrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" size="small" style="width: 110px" />
        <el-checkbox v-model="form.tpTrailing" class="co-type-form__check">回落移动止盈</el-checkbox>
        <el-input-number v-if="form.tpTrailing" v-model="form.tpTrailingPct" :precision="2" :step="0.5" :min="0" controls-position="right" size="small" style="width: 90px" />
        <span v-if="form.tpTrailing" class="co-type-form__unit">%</span>
      </el-form-item>
      <el-form-item label="止损">
        <el-radio-group v-model="form.slMode" size="small" style="margin-right: 8px">
          <el-radio-button value="pct">跌幅 %</el-radio-button>
          <el-radio-button value="price">价格</el-radio-button>
        </el-radio-group>
        <el-input-number v-if="form.slMode === 'pct'" v-model="form.slPct" :precision="2" :step="0.5" :min="0" controls-position="right" size="small" style="width: 110px" />
        <el-input-number v-else v-model="form.slPrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" size="small" style="width: 110px" />
      </el-form-item>
    </template>

    <!-- 网格 -->
    <template v-else-if="form.mode === 'GRID'">
      <el-form-item label="涨跌类型">
        <el-radio-group v-model="form.stepType" size="small">
          <el-radio-button value="price">按价格</el-radio-button>
          <el-radio-button value="pct">按百分比</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="股价每涨">
        <div class="co-type-form__field">
          <el-input-number v-model="form.riseStepValue" :precision="form.stepType === 'price' ? priceDigits : 2" :step="form.stepType === 'price' ? priceStep : 0.5" :min="0" controls-position="right" class="co-type-form__field-input" />
          <span class="co-type-form__unit">{{ stepUnit }}</span>
          <span class="co-type-form__action co-type-form__action--sell">卖出</span>
        </div>
      </el-form-item>
      <el-form-item label="股价每跌">
        <div class="co-type-form__field">
          <el-input-number v-model="form.fallStepValue" :precision="form.stepType === 'price' ? priceDigits : 2" :step="form.stepType === 'price' ? priceStep : 0.5" :min="0" controls-position="right" class="co-type-form__field-input" />
          <span class="co-type-form__unit">{{ stepUnit }}</span>
          <span class="co-type-form__action co-type-form__action--buy">买入</span>
        </div>
      </el-form-item>
      <el-form-item label="价格下限">
        <div class="co-type-form__field">
          <el-input-number v-model="form.lower" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" class="co-type-form__field-input" />
          <span class="co-type-form__unit">元</span>
        </div>
      </el-form-item>
      <el-form-item label="基准价">
        <el-input-number v-model="form.basePrice" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" style="width: 100%" />
      </el-form-item>
      <el-form-item label="价格上限">
        <div class="co-type-form__field">
          <el-input-number v-model="form.upper" :precision="priceDigits" :step="priceStep" :min="0" controls-position="right" class="co-type-form__field-input" />
          <span class="co-type-form__unit">元</span>
        </div>
      </el-form-item>
      <div class="co-type-form__hint">
        价格下限/价格上限是网格的价格区间（元），不是数量限制：网格只在该区间内买卖；下一买价低于价格下限时买入休眠，下一卖价高于价格上限时卖出休眠。需满足 价格下限 &lt; 基准价 &lt; 价格上限。
      </div>
      <el-form-item label="买入数量">
        <el-input-number v-model="form.buyQty" :min="qtyStep" :step="qtyStep" controls-position="right" style="width: 100%" />
      </el-form-item>
      <el-form-item label="卖出数量">
        <el-input-number v-model="form.sellQty" :min="qtyStep" :step="qtyStep" controls-position="right" style="width: 100%" />
      </el-form-item>
      <el-form-item label="跨格倍数委托">
        <el-checkbox v-model="form.multipleOrder">价格一次跨越 n 格时按 n 倍股数委托</el-checkbox>
      </el-form-item>
    </template>

    <el-form-item :label="form.mode === 'GRID' ? '记录数量' : '数量'">
      <el-input-number v-model="form.qty" :min="qtyStep" :step="qtyStep" controls-position="right" style="width: 100%" />
      <span class="co-type-form__unit">股（网格取买入数量）</span>
    </el-form-item>
    <el-form-item label="有效期">
      <el-input-number v-model="form.validDays" :min="0" :step="1" controls-position="right" style="width: 100%" />
      <span class="co-type-form__unit">个交易日（0 = 训练结束前有效）</span>
    </el-form-item>
    <el-form-item label="备注">
      <el-input v-model="form.note" maxlength="255" show-word-limit placeholder="可选，例如挂单思路" />
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getPriceDigits } from '@/utils/format'
import { DOT_TRIGGER_MODE_LABEL } from '@/constants/doTEntry'
import type { KeptConditionMode, ConditionOrderDraft } from '../composables/useConditionOrders'

defineOptions({ name: 'ConditionOrderTypeForm' })

const props = defineProps<{ stockCode: string }>()

const MODE_OPTIONS: Array<{ label: string; value: KeptConditionMode }> = [
  { value: 'DIP_BUY', label: DOT_TRIGGER_MODE_LABEL.DIP_BUY },
  { value: 'PULLBACK_SELL', label: DOT_TRIGGER_MODE_LABEL.PULLBACK_SELL },
  { value: 'TP_SL', label: DOT_TRIGGER_MODE_LABEL.TP_SL },
  { value: 'GRID', label: DOT_TRIGGER_MODE_LABEL.GRID },
]

const priceDigits = computed(() => getPriceDigits(props.stockCode))
const priceStep = computed(() => (priceDigits.value === 2 ? 0.01 : 0.001))
const qtyStep = computed(() => (priceDigits.value === 2 ? 100 : 1))

const form = reactive({
  mode: 'DIP_BUY' as KeptConditionMode,
  // 共用
  qty: 100,
  validDays: 5,
  note: '',
  // 反弹买入 / 回落卖出
  monitorPrice: null as number | null,
  bouncePct: 2,
  pullbackPct: 2,
  // 止盈止损
  basePrice: null as number | null,
  tpMode: 'pct' as 'pct' | 'price',
  tpPct: 5,
  tpPrice: null as number | null,
  tpTrailing: false,
  tpTrailingPct: 2,
  slMode: 'pct' as 'pct' | 'price',
  slPct: 5,
  slPrice: null as number | null,
  // 网格
  stepType: 'price' as 'price' | 'pct',
  riseStepValue: 0.1,
  fallStepValue: 0.1,
  lower: null as number | null,
  upper: null as number | null,
  buyQty: 100,
  sellQty: 100,
  multipleOrder: false,
})

/** 网格步长单位：按价格时为元，按百分比时为 % */
const stepUnit = computed(() => (form.stepType === 'price' ? '元' : '%'))

/** 切换类型时重置该类型专属字段到默认值，避免串类型残留无效数据 */
function resetFieldsForMode(mode: KeptConditionMode) {
  if (mode === 'DIP_BUY') {
    form.bouncePct = 2
  } else if (mode === 'PULLBACK_SELL') {
    form.pullbackPct = 2
  } else if (mode === 'TP_SL') {
    form.tpMode = 'pct'; form.tpPct = 5; form.tpPrice = null
    form.slMode = 'pct'; form.slPct = 5; form.slPrice = null
    form.tpTrailing = false; form.tpTrailingPct = 2
  } else if (mode === 'GRID') {
    form.stepType = 'price'; form.riseStepValue = 0.1; form.fallStepValue = 0.1
    form.multipleOrder = false
  }
}
watch(() => form.mode, (mode) => resetFieldsForMode(mode))

const num = (v: number | null | undefined): number => (Number.isFinite(Number(v)) ? Number(v) : 0)
const isPositiveInt = (v: number) => Number.isInteger(v) && v > 0

/** 校验并产出草稿；任一必填缺失返回 null 并提示（口径对齐后端 validateTriggerParams） */
function validate(): ConditionOrderDraft | null {
  const lot = qtyStep.value
  const checkLotQty = (v: number, label: string): boolean => {
    if (!isPositiveInt(v)) { ElMessage.warning(`${label}必须为正整数`); return false }
    if (v % lot !== 0) { ElMessage.warning(`${label}必须为 ${lot} 的整数倍`); return false }
    return true
  }

  const validDays = num(form.validDays)
  if (!Number.isInteger(validDays) || validDays < 0) {
    ElMessage.warning('有效期必须为 0 或正整数')
    return null
  }
  const common = { validDays }
  const note = form.note?.trim() || undefined

  if (form.mode === 'DIP_BUY') {
    const monitorPrice = num(form.monitorPrice)
    if (!(monitorPrice > 0)) { ElMessage.warning('监控价必须大于 0'); return null }
    if (!(num(form.bouncePct) > 0)) { ElMessage.warning('反弹幅度必须大于 0'); return null }
    if (!checkLotQty(num(form.qty), '数量')) return null
    return { triggerMode: 'DIP_BUY', direction: 'BUY_FIRST', openPrice: monitorPrice, openQty: num(form.qty), triggerParams: { ...common, monitorPrice, bouncePct: num(form.bouncePct), priceMode: 'trigger' }, note }
  }

  if (form.mode === 'PULLBACK_SELL') {
    const monitorPrice = num(form.monitorPrice)
    if (!(monitorPrice > 0)) { ElMessage.warning('监控价必须大于 0'); return null }
    if (!(num(form.pullbackPct) > 0)) { ElMessage.warning('回落幅度必须大于 0'); return null }
    if (!checkLotQty(num(form.qty), '数量')) return null
    return { triggerMode: 'PULLBACK_SELL', direction: 'SELL_FIRST', openPrice: monitorPrice, openQty: num(form.qty), triggerParams: { ...common, monitorPrice, pullbackPct: num(form.pullbackPct), priceMode: 'trigger' }, note }
  }

  if (form.mode === 'TP_SL') {
    const basePrice = num(form.basePrice)
    if (!(basePrice > 0)) { ElMessage.warning('基准价必须大于 0'); return null }
    const tpConfigured = form.tpMode === 'price' ? num(form.tpPrice) > 0 : num(form.tpPct) > 0
    const slConfigured = form.slMode === 'price' ? num(form.slPrice) > 0 : num(form.slPct) > 0
    if (!tpConfigured && !slConfigured) { ElMessage.warning('止盈与止损需至少设置一个'); return null }
    if (form.tpTrailing) {
      if (!(num(form.tpPct) > 0)) { ElMessage.warning('开启回落移动止盈时止盈幅度必须大于 0'); return null }
      if (!(num(form.tpTrailingPct) > 0)) { ElMessage.warning('回落幅度必须大于 0'); return null }
    }
    if (!checkLotQty(num(form.qty), '数量')) return null
    const params: Record<string, unknown> = {
      ...common,
      basePrice,
      tpMode: form.tpMode,
      slMode: form.slMode,
      orderPriceType: 'trigger',
      tpTrailing: form.tpTrailing,
    }
    if (form.tpMode === 'price') params.tpPrice = num(form.tpPrice)
    else params.tpPct = num(form.tpPct)
    if (form.slMode === 'price') params.slPrice = num(form.slPrice)
    else params.slPct = num(form.slPct)
    if (form.tpTrailing) params.tpTrailingPct = num(form.tpTrailingPct)
    return { triggerMode: 'TP_SL', direction: 'SELL_FIRST', openPrice: basePrice, openQty: num(form.qty), triggerParams: params, note }
  }

  // GRID
  const rise = num(form.riseStepValue)
  const fall = num(form.fallStepValue)
  if (!(rise > 0) || !(fall > 0)) { ElMessage.warning('股价每涨 / 股价每跌幅度必须大于 0'); return null }
  const basePrice = num(form.basePrice)
  const lower = num(form.lower)
  const upper = num(form.upper)
  if (!(basePrice > 0) || !(lower > 0) || !(upper > 0) || !(lower < basePrice && basePrice < upper)) {
    ElMessage.warning('需满足：价格下限 < 基准价 < 价格上限')
    return null
  }
  if (!checkLotQty(num(form.buyQty), '买入数量')) return null
  if (!checkLotQty(num(form.sellQty), '卖出数量')) return null
  return {
    triggerMode: 'GRID',
    direction: 'BUY_FIRST',
    openPrice: basePrice,
    openQty: num(form.buyQty),
    triggerParams: {
      ...common,
      stepType: form.stepType,
      riseStepValue: rise,
      fallStepValue: fall,
      lower,
      basePrice,
      upper,
      buyQty: num(form.buyQty),
      sellQty: num(form.sellQty),
      buyPriceType: 'trigger',
      sellPriceType: 'trigger',
      multipleOrder: form.multipleOrder,
    },
    note,
  }
}

function reset() {
  form.mode = 'DIP_BUY'
  resetFieldsForMode('DIP_BUY')
  form.qty = qtyStep.value
  form.validDays = 5
  form.note = ''
  form.monitorPrice = null
  form.basePrice = null
  form.lower = null
  form.upper = null
}

defineExpose({ validate, reset })
</script>

<style scoped>
/* 单列布局后表单变高，限制高度并纵向滚动，避免小屏下弹窗按钮不可见 */
.co-type-form {
  max-height: 60vh;
  overflow-y: auto;
  padding-right: 4px;
}
.co-type-form__unit {
  margin-left: 6px;
  font-size: 12px;
  color: var(--text-tertiary, #c0c4cc);
}
.co-type-form__check {
  margin-left: 12px;
}
/* 输入框 + 单位 + 买卖方向的单行布局：输入框占满剩余宽度 */
.co-type-form__field {
  display: flex;
  align-items: center;
  width: 100%;
}
.co-type-form__field-input {
  flex: 1 1 0;
  min-width: 0;
  width: auto;
}
.co-type-form__action {
  flex: 0 0 auto;
  margin-left: 8px;
  font-size: 12px;
  font-weight: 600;
}
.co-type-form__action--sell { color: var(--rise, #f65159); }
.co-type-form__action--buy { color: var(--fall, #1ebf6f); }
/* 边界说明文字与输入框左边缘对齐（label-width 88px） */
.co-type-form__hint {
  margin: -4px 0 10px 88px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-tertiary, #c0c4cc);
}
</style>
