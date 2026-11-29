<!--
 * 训练开始页：选股 + 区间 + 资金 + 规则
 * 复用了股池选择弹窗；起始交易日由后端 /training/market 给出（限定最近 500 个交易日）
-->
<template>
  <div class="training-setup">
    <el-card shadow="never" class="setup-card">
      <template #header>
        <div class="setup-card__head">
          <span class="setup-card__title">新建训练</span>
          <span class="setup-card__sub">真实历史行情逐日揭晓 · 结束后给出可量化成绩</span>
        </div>
      </template>

      <!-- 缓存兜底提示：行情工作流不可用时后端回退本地日K，明确告知用户数据可能滞后 -->
      <el-alert
        v-if="market?.stale"
        class="cache-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="cacheAlertTitle"
        :description="cacheNote"
      />

      <el-form label-width="96px" label-position="left">
        <el-form-item label="训练股票">
          <div class="stock-row">
            <el-input
              v-model="stockCode"
              placeholder="6 位代码，如 600519"
              style="width: 160px"
              maxlength="6"
              @blur="loadMarket"
              @keyup.enter="loadMarket"
            />
            <el-button @click="pickerVisible = true">从股池选择</el-button>
            <span v-if="market" class="stock-name">{{ market.stockName }} · 最新收盘 {{ market.lastClose }}</span>
            <span v-if="marketLoading" class="stock-name">行情加载中…</span>
          </div>
        </el-form-item>

        <el-form-item label="区间方式">
          <el-radio-group v-model="rangeMode">
            <el-radio value="random">随机区间</el-radio>
            <el-radio value="fixed">指定起始日</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="交易日数">
          <el-select v-model="days" style="width: 180px">
            <el-option v-for="opt in TRAINING_RANGE_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>

        <el-form-item v-if="rangeMode === 'fixed'" label="起始交易日">
          <el-select v-model="startDate" filterable style="width: 200px" placeholder="选择起始日">
            <el-option v-for="date in eligibleStartDates" :key="date" :label="date" :value="date" />
          </el-select>
        </el-form-item>

        <el-form-item label="初始资金">
          <el-input-number v-model="initialCash" :min="10000" :step="10000" :controls="false" style="width: 180px" />
          <span class="unit">元</span>
        </el-form-item>

        <el-form-item label="最大亏损">
          <el-input-number v-model="lossLimit" :min="1" :max="100" :step="1" style="width: 180px" />
          <span class="unit">% （总资产 ≤ 期初×(1−阈值) 立即终止）</span>
        </el-form-item>
      </el-form>

      <div class="rules">
        <b>规则</b>：一次训练只针对一只股票、一个连续区间；未来行情不提前下发；买入须 100 股整数倍；T+1 次日可卖；
        手动单按当日收盘价成交，条件单从下一交易日起逐日检测；佣金 max(5, 成交额×0.03%)，卖出另收 0.05% 印花税。
        <br><b>数据</b>：行情来自真实日K（前复权，最多最近 500 个交易日），仅用于训练，不构成投资建议。
      </div>

      <div class="actions">
        <el-button type="primary" :loading="loading" :disabled="!canStart" @click="handleStart">开始训练</el-button>
        <span v-if="!canStart" class="tip">{{ tipText }}</span>
      </div>
    </el-card>

    <StockPickerDialog v-model="pickerVisible" title="选择训练股票" @confirm="handlePickStock" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { StockPickerDialog } from '@/components/base'
import { getTrainingMarket } from '@/api/training'
import { TRAINING_RANGE_OPTIONS } from '@/constants/training'
import type { CreateTrainingSessionDto, TrainingMarket } from '@/types'

defineOptions({ name: 'TrainingSetup' })

const props = defineProps<{ loading: boolean }>()
const emit = defineEmits<{ start: [dto: CreateTrainingSessionDto] }>()

const stockCode = ref('600519')
const market = ref<TrainingMarket | null>(null)
const marketLoading = ref(false)
const pickerVisible = ref(false)

const rangeMode = ref<'random' | 'fixed'>('random')
const days = ref(40)
const startDate = ref('')
const initialCash = ref(100000)
const lossLimit = ref(30)

/** 满足「起始日 + 交易日数 ≤ 可用K线」的候选起始日 */
const eligibleStartDates = computed(() => {
  const m = market.value
  if (!m) return []
  // availableStartDates[j] 对应 bars 下标 leadBars+j；需要 leadBars+j+days-1 ≤ totalBars-1
  const maxIndex = m.totalBars - m.leadBars - days.value
  return m.availableStartDates.slice(0, Math.max(0, maxIndex + 1))
})

const canStart = computed(() => !!market.value && !marketLoading.value && eligibleStartDates.value.length > 0)

/** 不可开始时的提示：区分未加载行情与行情长度不足 */
const tipText = computed(() => {
  if (!market.value) return '请先选择股票并加载行情'
  return `可用行情不足以展示训练前 ${market.value.leadBars} 日走势，请更换股票或缩短交易日数`
})

/** 缓存告警标题：正常盘后缓存不暗示「实时行情不可用」，仅故障/配额兜底才提示 */
const cacheAlertTitle = computed(() => {
  const note = String(market.value?.dataNote || '')
  return note ? '当前展示的是本地缓存行情，实时行情暂时不可用' : '当前展示的是本地缓存行情'
})

/** 缓存说明：按原因分三态，避免周末/盘后正常缓存被误标为「额度已用尽」 */
const cacheNote = computed(() => {
  const m = market.value
  if (!m?.stale) return ''
  const date = m.lastBarDate ? `（数据截至 ${m.lastBarDate}）` : ''
  const note = String(m.dataNote || '')
  // 真实配额触顶兜底才提「额度」（后端 staleReason 带关键字）
  if (note.includes('额度')) return `行情服务今日额度已用尽${date}，训练仍可正常进行；恢复后会自动改回实时数据。`
  if (note) return `实时行情暂时不可用，已回退本地缓存${date}，训练仍可正常进行。`
  return `当前为非交易时段，展示本地缓存行情${date}。`
})

/** 把行情链路的技术错误收敛成人话，避免 QUOTA_DAILY_EXCEEDED 等原始串透出 */
function friendlyTrainingMessage(message?: string): string {
  const text = String(message || '')
  if (/QUOTA_DAILY_EXCEEDED|额度已用尽/.test(text)) return '行情数据服务今日调用额度已用尽，请稍后重试'
  if (/工作流\s+\S+\s+执行失败|数据获取失败/.test(text)) return '行情数据暂时不可用，请稍后重试'
  return text || '获取行情失败，请稍后重试'
}

async function loadMarket(): Promise<void> {
  const code = String(stockCode.value || '').trim()
  if (!/^\d{6}$/.test(code)) {
    ElMessage.warning('请输入 6 位证券代码')
    return
  }
  marketLoading.value = true
  market.value = null
  try {
    const res = await getTrainingMarket(code)
    if (res.code !== 0 || !res.data) throw new Error(res.message || '获取行情失败')
    market.value = res.data
    stockCode.value = res.data.stockCode
    // 默认取最后一个可选起始日（最近的行情段）
    startDate.value = eligibleStartDates.value[eligibleStartDates.value.length - 1] || ''
  } catch (error: any) {
    ElMessage.error(friendlyTrainingMessage(error?.message))
  } finally {
    marketLoading.value = false
  }
}

function handlePickStock(value: { stockCode: string; stockName: string }): void {
  stockCode.value = value.stockCode
  loadMarket()
}

/** 交易日数变化后，已选起始日可能不再合法，回落到最后一个可选值 */
watch(days, () => {
  const list = eligibleStartDates.value
  if (!list.includes(startDate.value)) startDate.value = list[list.length - 1] || ''
})

function pickRandomStart(): string {
  const list = eligibleStartDates.value
  if (!list.length) return ''
  return list[Math.floor(Math.random() * list.length)]
}

function handleStart(): void {
  const code = String(stockCode.value || '').trim()
  if (!market.value) {
    ElMessage.warning('请先加载行情')
    return
  }
  const cash = Number(initialCash.value)
  if (!(cash >= 10000)) {
    ElMessage.warning('初始资金不得低于 10,000 元')
    return
  }
  const limit = Number(lossLimit.value)
  if (!(limit >= 1 && limit <= 100)) {
    ElMessage.warning('最大亏损阈值需在 1%–100% 之间')
    return
  }
  const start = rangeMode.value === 'random' ? pickRandomStart() : startDate.value
  if (!start) {
    ElMessage.warning('请选择起始交易日')
    return
  }
  emit('start', { stockCode: code, startDate: start, days: days.value, initialCash: cash, lossLimit: limit })
}

onMounted(loadMarket)
</script>

<style scoped>
.training-setup {
  max-width: 760px;
  margin: 0 auto;
}
.setup-card__head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}
.setup-card__title {
  font-size: 15px;
  font-weight: 600;
}
.setup-card__sub {
  font-size: 12px;
  color: var(--text-secondary);
}
.cache-alert {
  margin-bottom: 12px;
}
.stock-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.stock-name {
  font-size: 12px;
  color: var(--text-secondary);
}
.unit {
  margin-left: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
.rules {
  margin: 4px 0 16px;  padding: 10px 12px;
  border: 1px dashed var(--border);
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.8;
  color: var(--text-secondary);
}
.rules b {
  color: var(--text-primary);
}
.actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
.tip {
  font-size: 12px;
  color: var(--el-color-warning);
}
</style>
