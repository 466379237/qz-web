<!--
 * 条件单面板：六模式 tab + 动态表单
 * 校验与服务端一致（100 股整数倍、卖出不超过可卖）；服务端仍会二次校验
-->
<template>
  <div class="order-panel">
    <div class="mode-tabs">
      <button
        v-for="item in TRAINING_MODES"
        :key="item.key"
        type="button"
        class="mode-tab"
        :class="{ 'mode-tab--active': mode === item.key }"
        @click="switchMode(item.key)"
      >
        {{ item.no }} {{ item.name }}
      </button>
    </div>

    <p class="mode-desc">{{ currentModeDesc }}</p>

    <div class="form-grid">
      <!-- 网格 -->
      <template v-if="mode === 'grid'">
        <label class="fld"><span>基准价</span><el-input-number v-model="form.basePrice" :min="0" :step="0.01" :controls="false" /></label>
        <label class="fld"><span>格距 %</span><el-input-number v-model="form.stepPct" :min="0.1" :max="100" :step="0.5" /></label>
        <label class="fld"><span>下边界</span><el-input-number v-model="form.lower" :min="0" :step="0.01" :controls="false" /></label>
        <label class="fld"><span>上边界</span><el-input-number v-model="form.upper" :min="0" :step="0.01" :controls="false" /></label>
        <label class="fld"><span>每格股数</span><el-input-number v-model="form.qty" :min="100" :step="100" /></label>
        <label class="fld"><span>最多成交格数</span><el-input-number v-model="form.maxFills" :min="1" :max="50" /></label>
        <label class="fld"><span>同日冲突</span>
          <el-select v-model="form.sameBarPolicy">
            <el-option label="保守跳过" value="skip" />
            <el-option label="先买后卖" value="buy_first" />
            <el-option label="先卖后买" value="sell_first" />
          </el-select>
        </label>
        <label class="fld"><span>有效期</span>
          <el-select v-model="form.validDays">
            <el-option v-for="opt in TRAINING_VALID_DAY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </label>
      </template>

      <!-- 止盈止损 -->
      <template v-else-if="mode === 'tp_sl'">
        <label class="fld"><span>止盈 %</span><el-input-number v-model="form.tpPct" :min="0" :step="0.5" /></label>
        <label class="fld"><span>止损 %</span><el-input-number v-model="form.slPct" :min="0" :step="0.5" /></label>
        <label class="fld"><span>卖出数量</span><el-input-number v-model="form.tpQty" :min="100" :step="100" /></label>
        <label class="fld"><span>有效期</span>
          <el-select v-model="form.validDays">
            <el-option v-for="opt in TRAINING_VALID_DAY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </label>
        <p class="full-hint">当前成本 {{ session.avgCost > 0 ? `¥${session.avgCost}` : '无持仓' }}；同日双触发默认先止损。</p>
      </template>

      <!-- 下跌买入 -->
      <template v-else-if="mode === 'dip_buy'">
        <label class="fld"><span>触发方式</span>
          <el-select v-model="form.dipType">
            <el-option label="指定目标价" value="price" />
            <el-option label="较参考价回撤" value="drawdown" />
          </el-select>
        </label>
        <label class="fld"><span>判定基准</span>
          <el-select v-model="form.dipBasis">
            <el-option label="最低价触及" value="low" />
            <el-option label="收盘确认" value="close" />
          </el-select>
        </label>
        <label v-if="form.dipType === 'price'" class="fld"><span>目标价</span><el-input-number v-model="form.dipTargetPrice" :min="0" :step="0.01" :controls="false" /></label>
        <label v-else class="fld"><span>参考价</span><el-input-number v-model="form.dipRefPrice" :min="0" :step="0.01" :controls="false" /></label>
        <label v-if="form.dipType === 'drawdown'" class="fld"><span>回撤 %</span><el-input-number v-model="form.dipDrawdownPct" :min="0.1" :max="99" :step="0.5" /></label>
        <label class="fld"><span>买入数量</span><el-input-number v-model="form.dipQty" :min="100" :step="100" /></label>
        <label class="fld"><span>触发次数</span>
          <el-select v-model="form.dipRepeat">
            <el-option label="仅触发一次" value="once" />
            <el-option label="重复触发" value="repeat" />
          </el-select>
        </label>
        <label class="fld"><span>最多成交次数</span><el-input-number v-model="form.dipMaxFills" :min="1" :max="50" /></label>
        <label class="fld"><span>有效期</span>
          <el-select v-model="form.validDays">
            <el-option v-for="opt in TRAINING_VALID_DAY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </label>
      </template>

      <!-- 上涨卖出 -->
      <template v-else-if="mode === 'rise_sell'">
        <label class="fld"><span>触发方式</span>
          <el-select v-model="form.riseType">
            <el-option label="指定目标价" value="price" />
            <el-option label="较成本上涨" value="gain" />
          </el-select>
        </label>
        <label class="fld"><span>判定基准</span>
          <el-select v-model="form.riseBasis">
            <el-option label="最高价触及" value="high" />
            <el-option label="收盘确认" value="close" />
          </el-select>
        </label>
        <label v-if="form.riseType === 'price'" class="fld"><span>目标价</span><el-input-number v-model="form.riseTargetPrice" :min="0" :step="0.01" :controls="false" /></label>
        <label v-else class="fld"><span>涨幅 %</span><el-input-number v-model="form.riseGainPct" :min="0.1" :step="0.5" /></label>
        <label class="fld"><span>卖出数量</span><el-input-number v-model="form.riseQty" :min="100" :step="100" /></label>
        <label class="fld"><span>触发次数</span>
          <el-select v-model="form.riseRepeat">
            <el-option label="仅触发一次" value="once" />
            <el-option label="重复触发" value="repeat" />
          </el-select>
        </label>
        <label class="fld"><span>最多成交次数</span><el-input-number v-model="form.riseMaxFills" :min="1" :max="50" /></label>
        <label class="fld"><span>有效期</span>
          <el-select v-model="form.validDays">
            <el-option v-for="opt in TRAINING_VALID_DAY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </label>
      </template>

      <!-- 时间单 -->
      <template v-else-if="mode === 'time'">
        <label class="fld"><span>触发方式</span>
          <el-select v-model="form.timeMode">
            <el-option label="经过 N 个交易日" value="after" />
            <el-option label="到达指定交易日" value="date" />
          </el-select>
        </label>
        <label v-if="form.timeMode === 'after'" class="fld"><span>经过交易日</span><el-input-number v-model="form.afterDays" :min="1" :max="60" /></label>
        <label v-else class="fld"><span>执行交易日</span><el-date-picker v-model="form.timeDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" /></label>
        <label class="fld"><span>成交价</span>
          <el-select v-model="form.pricePoint">
            <el-option label="收盘价" value="close" />
            <el-option label="开盘价" value="open" />
          </el-select>
        </label>
        <label class="fld"><span>方向</span>
          <el-select v-model="form.timeSide">
            <el-option label="卖出" value="sell" />
            <el-option label="买入" value="buy" />
          </el-select>
        </label>
        <label class="fld"><span>数量方式</span>
          <el-select v-model="form.timeQtyMode">
            <el-option label="全部可卖" value="all" />
            <el-option label="指定股数" value="fixed" />
          </el-select>
        </label>
        <label v-if="form.timeQtyMode === 'fixed'" class="fld"><span>指定股数</span><el-input-number v-model="form.timeQty" :min="100" :step="100" /></label>
        <p class="full-hint">时间单不判断价格、不设有效期；指定日期非交易日自动顺延到下一交易日。</p>
      </template>

      <!-- 日涨跌幅 -->
      <template v-else>
        <label class="fld"><span>类型</span>
          <el-select v-model="form.dcType">
            <el-option label="日涨幅" value="rise" />
            <el-option label="日跌幅" value="fall" />
          </el-select>
        </label>
        <label class="fld"><span>阈值 %</span><el-input-number v-model="form.threshold" :min="0.1" :max="30" :step="0.5" /></label>
        <label class="fld"><span>判定基准</span>
          <el-select v-model="form.dcBasis">
            <el-option label="最高价" value="high" />
            <el-option label="最低价" value="low" />
            <el-option label="收盘确认" value="close" />
          </el-select>
        </label>
        <label class="fld"><span>方向</span>
          <el-select v-model="form.dcSide">
            <el-option label="买入" value="buy" />
            <el-option label="卖出" value="sell" />
          </el-select>
        </label>
        <label class="fld"><span>数量</span><el-input-number v-model="form.dcQty" :min="100" :step="100" /></label>
        <label class="fld"><span>触发次数</span>
          <el-select v-model="form.dcRepeat">
            <el-option label="仅触发一次" value="once" />
            <el-option label="重复触发" value="repeat" />
          </el-select>
        </label>
        <label class="fld"><span>最多成交次数</span><el-input-number v-model="form.dcMaxFills" :min="1" :max="50" /></label>
        <label class="fld"><span>有效期</span>
          <el-select v-model="form.validDays">
            <el-option v-for="opt in TRAINING_VALID_DAY_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </label>
        <p class="full-hint">触发线每天按昨收重算，不会使用静态价格。</p>
      </template>
    </div>

    <div class="actions">
      <el-button type="primary" :disabled="disabled" @click="submit">提交条件单</el-button>
      <span class="hint">创建后从下一交易日起逐日检测</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { TRAINING_MODES, TRAINING_VALID_DAY_OPTIONS } from '@/constants/training'
import type { CreateTrainingOrderDto, TrainingMode, TrainingSession } from '@/types'

defineOptions({ name: 'TrainingOrderPanel' })

const props = defineProps<{
  session: TrainingSession
  price: number
  disabled: boolean
}>()

const emit = defineEmits<{ submit: [dto: CreateTrainingOrderDto] }>()

const mode = ref<TrainingMode>('grid')

const form = reactive({
  // 公共
  qty: 100,
  maxFills: 6,
  validDays: 5,
  sameBarPolicy: 'skip' as 'skip' | 'buy_first' | 'sell_first',
  repeatPolicy: 'once' as 'once' | 'repeat',
  // 网格
  basePrice: 0,
  stepPct: 3,
  lower: 0,
  upper: 0,
  // 止盈止损
  tpPct: 10,
  slPct: 7,
  tpQty: 100,
  // 下跌买入
  dipType: 'price' as 'price' | 'drawdown',
  dipBasis: 'low' as 'low' | 'close',
  dipTargetPrice: 0,
  dipRefPrice: 0,
  dipDrawdownPct: 5,
  dipQty: 100,
  dipRepeat: 'once' as 'once' | 'repeat',
  dipMaxFills: 3,
  // 上涨卖出
  riseType: 'price' as 'price' | 'gain',
  riseBasis: 'high' as 'high' | 'close',
  riseTargetPrice: 0,
  riseGainPct: 8,
  riseQty: 100,
  riseRepeat: 'once' as 'once' | 'repeat',
  riseMaxFills: 3,
  // 时间单
  timeMode: 'after' as 'after' | 'date',
  afterDays: 3,
  timeDate: '',
  pricePoint: 'close' as 'open' | 'close',
  timeSide: 'sell' as 'buy' | 'sell',
  timeQtyMode: 'all' as 'all' | 'fixed',
  timeQty: 100,
  // 日涨跌幅
  dcType: 'rise' as 'rise' | 'fall',
  threshold: 5,
  dcBasis: 'high' as 'high' | 'low' | 'close',
  dcSide: 'buy' as 'buy' | 'sell',
  dcQty: 100,
  dcRepeat: 'once' as 'once' | 'repeat',
  dcMaxFills: 2,
})

const currentModeDesc = computed(
  () => TRAINING_MODES.find((item) => item.key === mode.value)?.desc || '',
)

/** 切换模式时按最新收盘价重填价格类默认值 */
function reset(): void {
  const price = Number(props.price) || 0
  form.basePrice = Number(price.toFixed(2))
  form.lower = Number((price * 0.88).toFixed(2))
  form.upper = Number((price * 1.12).toFixed(2))
  form.dipTargetPrice = Number((price * 0.95).toFixed(2))
  form.dipRefPrice = Number(price.toFixed(2))
  form.riseTargetPrice = Number((price * 1.05).toFixed(2))
}

function switchMode(next: TrainingMode): void {
  mode.value = next
  reset()
}

watch(() => props.price, reset, { immediate: true })

function submit(): void {
  const dto = buildDto()
  if (dto) emit('submit', dto)
}

function buildDto(): CreateTrainingOrderDto | null {
  if (mode.value === 'grid') {
    return {
      mode: 'grid',
      qty: form.qty,
      maxFills: form.maxFills,
      validDays: form.validDays,
      sameBarPolicy: form.sameBarPolicy,
      params: { basePrice: form.basePrice, stepPct: form.stepPct, lower: form.lower, upper: form.upper },
    }
  }
  if (mode.value === 'tp_sl') {
    return {
      mode: 'tp_sl',
      qty: form.tpQty,
      validDays: form.validDays,
      params: { tpPct: form.tpPct, slPct: form.slPct },
    }
  }
  if (mode.value === 'dip_buy') {
    return {
      mode: 'dip_buy',
      qty: form.dipQty,
      validDays: form.validDays,
      repeatPolicy: form.dipRepeat,
      maxFills: form.dipMaxFills,
      params: {
        dipType: form.dipType,
        basis: form.dipBasis,
        targetPrice: form.dipTargetPrice,
        refPrice: form.dipRefPrice,
        drawdownPct: form.dipDrawdownPct,
      },
    }
  }
  if (mode.value === 'rise_sell') {
    return {
      mode: 'rise_sell',
      qty: form.riseQty,
      validDays: form.validDays,
      repeatPolicy: form.riseRepeat,
      maxFills: form.riseMaxFills,
      params: {
        riseType: form.riseType,
        basis: form.riseBasis,
        targetPrice: form.riseTargetPrice,
        gainPct: form.riseGainPct,
      },
    }
  }
  if (mode.value === 'time') {
    if (form.timeMode === 'date' && !form.timeDate) {
      ElMessage.warning('请选择执行交易日')
      return null
    }
    return {
      mode: 'time',
      side: form.timeSide,
      qtyMode: form.timeQtyMode,
      qty: form.timeQtyMode === 'all' ? 0 : form.timeQty,
      params: {
        timeMode: form.timeMode,
        afterDays: form.afterDays,
        date: form.timeDate,
        pricePoint: form.pricePoint,
      },
    }
  }
  return {
    mode: 'daily_change',
    side: form.dcSide,
    qty: form.dcQty,
    validDays: form.validDays,
    repeatPolicy: form.dcRepeat,
    maxFills: form.dcMaxFills,
    params: { type: form.dcType, threshold: form.threshold, basis: form.dcBasis },
  }
}

defineExpose({ reset })
</script>

<style scoped>
.mode-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin-bottom: 8px;
}
.mode-tab {
  padding: 5px 4px;
  font-size: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}
.mode-tab--active {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  font-weight: 600;
}
.mode-desc {
  margin: 0 0 8px;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-secondary);
}
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.fld > span {
  font-size: 11px;
  color: var(--text-secondary);
}
.full-hint {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-secondary);
}
.actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.hint {
  font-size: 11px;
  color: var(--text-secondary);
}
</style>
