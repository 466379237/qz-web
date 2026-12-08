<template>
  <!-- 三号战法 v9：按最新日K给出今日信号与下一买 / 下一卖挂单建议（只读，不自动下单） -->
  <div class="collapse-card strategy-v9">
    <div class="collapse-card__header" @click="expanded = !expanded">
      <div class="strategy-v9__head">
        <span class="collapse-card__title">三号战法 v9</span>
        <el-tag v-if="result && !result.error" size="small" effect="plain" :type="actionTagType" class="strategy-v9__action">
          {{ actionLabel }}
        </el-tag>
        <span v-if="result && !result.error && result.tradeDate" class="strategy-v9__date">信号日 {{ result.tradeDate }}</span>
        <el-tag v-if="result?.initialized" size="small" effect="light" type="info">已按今日收盘价建基准</el-tag>
        <el-tag v-if="result?.adjusted" size="small" effect="light" type="warning">已做除权校正</el-tag>
        <el-tag v-if="result?.catchUpDays" size="small" effect="light" type="info">补算 {{ result.catchUpDays }} 日</el-tag>
      </div>
      <div class="collapse-card__actions" @click.stop>
        <el-tooltip content="只读建议：显示今日信号和建议挂单价，不会自动下单" placement="top">
          <el-icon class="strategy-v9__help"><QuestionFilled /></el-icon>
        </el-tooltip>
        <el-button
          size="small"
          text
          type="primary"
          :loading="loading"
          :disabled="!isValidCode"
          @click="load()"
        >重算</el-button>
        <el-popover placement="bottom-end" :width="300" trigger="click">
          <template #reference>
            <el-button size="small" text type="primary">设置</el-button>
          </template>
          <div class="strategy-v9__settings">
            <div class="strategy-v9__settings-title">初始建仓金额（元）</div>
            <div class="strategy-v9__settings-desc">
              决定每次网格卖出股数（÷4）和休眠后再入场的买入量。回测默认 1 万；修改后以今日收盘价重建基准。
            </div>
            <el-input-number v-model="initValue" :min="1000" :max="1000000" :step="1000" :precision="0" size="small" />
            <div class="strategy-v9__settings-actions">
              <el-button size="small" @click="initValue = defaultInitValue">恢复默认</el-button>
              <el-button
                size="small"
                type="primary"
                :loading="loading"
                @click="load({ params: { initialStockValue: initValue }, reset: true })"
              >应用并重建基准</el-button>
            </div>
          </div>
        </el-popover>
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': expanded }"><ArrowDown /></el-icon>
      </div>
    </div>

    <div v-show="expanded" class="collapse-card__body">
      <div v-if="loading && !result" class="strategy-v9__state">正在按最新日K计算信号…</div>
      <el-alert
        v-else-if="result?.error"
        type="info"
        :closable="false"
        show-icon
        :title="result.error"
        description="该卡片只提供参考，不影响复盘流程。"
      />
      <template v-else-if="result && result.meta && result.plan && result.signal">
        <!-- 今日信号 -->
        <div class="strategy-v9__signal" :class="`is-${signalKind}`">
          <span class="strategy-v9__signal-label">今日信号</span>
          <span class="strategy-v9__signal-text">{{ suggestion }}</span>
          <span v-if="signalKind !== 'HOLD'" class="strategy-v9__signal-price">{{ signalPriceText }}</span>
        </div>

        <div class="strategy-v9__grid">
          <!-- 趋势与指标 -->
          <section class="strategy-v9__panel">
            <h4>趋势与指标</h4>
            <div class="strategy-v9__row">
              <span>趋势</span>
              <b :class="trendClass">{{ meta.trendLabel }}</b>
            </div>
            <div class="strategy-v9__row"><span>MA3 / MA8 偏离</span><b>{{ pct(meta.dev, true) }}</b></div>
            <div class="strategy-v9__row"><span>波动档 / 滤波带宽</span><b>{{ volTierLabel }} · {{ pct(meta.buffer) }}</b></div>
            <div class="strategy-v9__row">
              <span>MA3 &lt; MA8</span>
              <b :class="meta.flags?.ma ? 'is-down' : 'is-up'">{{ yesNo(meta.flags?.ma) }}</b>
            </div>
            <div class="strategy-v9__row">
              <span>MACD DIF &lt; DEA</span>
              <b :class="meta.flags?.macd ? 'is-down' : 'is-up'">{{ yesNo(meta.flags?.macd) }}</b>
            </div>
            <div class="strategy-v9__row">
              <span>收盘 &lt; BOLL 中轨</span>
              <b :class="meta.flags?.boll ? 'is-down' : 'is-up'">{{ yesNo(meta.flags?.boll) }}</b>
            </div>
            <div class="strategy-v9__row">
              <span>多指标确认下跌</span>
              <b :class="meta.confirmed ? 'is-down' : ''">{{ meta.confirmed ? '是' : '否' }}</b>
            </div>
            <div class="strategy-v9__row"><span>网格基准价</span><b>{{ num(meta.basePrice, 3) }}</b></div>
            <div class="strategy-v9__row">
              <span>较基准价</span>
              <b :class="signClass(meta.gridRatio)">{{ pct(meta.gridRatio, true) }}</b>
            </div>
            <div class="strategy-v9__row small"><span>MA3 / MA8 / MA20</span><b>{{ num(meta.ma3) }} / {{ num(meta.ma8) }} / {{ num(meta.maStop) }}</b></div>
          </section>

          <!-- 盈利与风控 -->
          <section class="strategy-v9__panel">
            <h4>盈利与风控</h4>
            <template v-if="position > 0">
              <div class="strategy-v9__row"><span>持仓 / 成本</span><b>{{ position }} 股 · {{ num(result.avgCost, 3) }}</b></div>
              <div class="strategy-v9__row"><span>现价 / 较成本</span><b>{{ num(meta.close) }} · <span :class="signClass(profitPct)">{{ pct(profitPct, true) }}</span></b></div>
              <div class="strategy-v9__row"><span>浮盈</span><b :class="signClass(meta.profit)">{{ yuan(meta.profit, true) }}</b></div>
              <div class="strategy-v9__row"><span>浮盈峰值 / 警戒门槛</span><b>{{ yuan(meta.peakProfit) }} / {{ yuan(meta.arm) }}</b></div>
              <div class="strategy-v9__row">
                <span>撤离线（回撤 40%）</span>
                <b :class="plan.guard?.armed ? 'is-down' : ''">
                  {{ plan.guard?.armed ? `触发价 ${num(plan.guard.triggerPrice, 2)}` : '未启动' }}
                </b>
              </div>
              <div class="strategy-v9__row"><span>锁定基数 / 可卖</span><b>{{ meta.lockedQty }} 股 / {{ meta.sellable }} 股</b></div>
              <div class="strategy-v9__row">
                <span>止损参考 MA{{ plan.stop?.maLen }}</span>
                <b :class="plan.stop?.below ? 'is-down' : ''">{{ plan.stop?.below ? '已跌破' : num(plan.stop?.maPrice) }}</b>
              </div>
            </template>
            <template v-else>
              <div class="strategy-v9__row"><span>持仓</span><b>空仓</b></div>
              <div class="strategy-v9__row"><span>状态</span><b>{{ meta.dormant ? '休眠等待再入场' : '等待网格买入' }}</b></div>
              <template v-if="plan.entry">
                <div class="strategy-v9__row"><span>趋势上涨</span><b :class="plan.entry.trendUp ? 'is-up' : ''">{{ yesNo(plan.entry.trendUp) }}</b></div>
                <div class="strategy-v9__row"><span>站上 MA8</span><b :class="plan.entry.aboveMa8 ? 'is-up' : ''">{{ yesNo(plan.entry.aboveMa8) }}</b></div>
                <div class="strategy-v9__row"><span>MA3 上行</span><b :class="plan.entry.ma3Up ? 'is-up' : ''">{{ yesNo(plan.entry.ma3Up) }}</b></div>
              </template>
            </template>
          </section>

          <!-- 挂单建议 -->
          <section class="strategy-v9__panel">
            <h4>挂单建议</h4>
            <div class="strategy-v9__order">
              <div class="strategy-v9__order-head">
                <span class="strategy-v9__order-side is-buy">买入</span>
                <span v-if="plan.nextBuy?.paused" class="strategy-v9__order-paused">多指标确认下跌，暂停买入</span>
              </div>
              <div class="strategy-v9__order-price">{{ num(plan.nextBuy?.triggerPrice, 2) }}</div>
              <div class="strategy-v9__order-desc">
                较现价 {{ pct(plan.nextBuy?.distancePct, true) }} · {{ plan.nextBuy?.qty || 0 }} 股 ≈ {{ yuan(plan.nextBuy?.amount) }}
              </div>
            </div>
            <div class="strategy-v9__order">
              <div class="strategy-v9__order-head">
                <span class="strategy-v9__order-side is-sell">卖出</span>
                <span v-if="plan.nextSell && plan.nextSell.qty <= 0 && position > 0" class="strategy-v9__order-paused">
                  {{ plan.nextSell.lockedQty ? `基数 ${plan.nextSell.lockedQty} 股已锁定，无可卖份额` : '无可卖份额' }}
                </span>
              </div>
              <div class="strategy-v9__order-price">{{ num(plan.nextSell?.triggerPrice, 2) }}</div>
              <div class="strategy-v9__order-desc">
                较现价 {{ pct(plan.nextSell?.distancePct, true) }} · {{ plan.nextSell?.qty || 0 }} 股 ≈ {{ yuan(plan.nextSell?.amount) }}
              </div>
            </div>
            <div class="strategy-v9__row small"><span>网格步长</span><b>跌 {{ pct(meta.gridStepDown) }} 买 / 涨 {{ pct(meta.gridStepUp) }} 卖</b></div>
            <div class="strategy-v9__row small"><span>每次网格卖出</span><b>{{ meta.sellUnit }} 股</b></div>
          </section>
        </div>

        <div class="strategy-v9__notes">
          <span>挂单价 = 触发价（基准价 ± 网格步长）。</span>
          <span v-if="signalKind === 'GRID'">今日网格信号待成交：次日持仓数量按信号方向变化后，基准价才推进到触发价；没动则收盘仍满足条件会再次提示。</span>
          <span v-else-if="signalKind === 'ALL'">全卖信号：建议按触发价或更优价格全部卖出，之后进入休眠，等趋势上涨且站上 MA8、MA3 上行再重建底仓。</span>
          <span v-else-if="signalKind === 'ENTRY'">重建底仓信号：按接近收盘价买入。</span>
          <span v-if="result.pendingFilled">上一交易日的网格信号已按持仓变化确认成交。</span>
          <span>日K {{ result.klineBars }} 根（{{ result.klineSource || '缓存' }}）。</span>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'StrategyV9Card' })

import { computed, ref, watch } from 'vue'
import { ArrowDown, QuestionFilled } from '@element-plus/icons-vue'
import { useStrategyV9 } from '../composables/useStrategyV9'

/**
 * 个人复盘「交易与风控」分区的三号战法 v9 卡片
 * 输入：当前股票代码 / 名称；内部按最新日K推进信号（后端同一信号日幂等）。
 * 输出：今日信号、趋势与三指标状态、盈利与风控、下一买 / 下一卖挂单建议。只读，不自动下单。
 */
const props = defineProps({
  stockCode: { type: String, default: '' },
  stockName: { type: String, default: '' },
})

const { resultRef: result, loadingRef: loading, run } = useStrategyV9()
const expanded = ref(true)
/** 回测默认初始建仓金额（10 万本金的 10%） */
const defaultInitValue = 10000
const initValue = ref(defaultInitValue)

const isValidCode = computed(() => /^\d{6}$/.test(String(props.stockCode || '')))
const meta = computed<Record<string, any>>(() => result.value?.meta || {})
const plan = computed<Record<string, any>>(() => result.value?.plan || {})
const signal = computed(() => result.value?.signal)
const position = computed(() => Number(meta.value.position) || 0)
const profitPct = computed(() => {
  const cost = Number(result.value?.avgCost) || 0
  const close = Number(meta.value.close) || 0
  return cost > 0 && close > 0 ? close / cost - 1 : 0
})

/** 信号性质：全卖 / 重建底仓 / 网格 / 无动作 */
const signalKind = computed<'ALL' | 'ENTRY' | 'GRID' | 'HOLD'>(() => {
  const s = signal.value
  if (!s || s.action === 'HOLD' || !s.want) return 'HOLD'
  return s.want
})

const actionLabel = computed(() => {
  const k = signalKind.value
  const s = signal.value
  if (k === 'HOLD') return '无交易信号'
  const qty = s?.qty || 0
  if (k === 'ALL') return `全部卖出 ${qty} 股`
  if (k === 'ENTRY') return `重建底仓 ${qty} 股`
  return s?.action === 'SELL' ? `卖出 ${qty} 股` : `买入 ${qty} 股`
})

const actionTagType = computed(() => {
  const k = signalKind.value
  if (k === 'HOLD') return 'info'
  return signal.value?.action === 'SELL' ? 'success' : 'danger'
})

const suggestion = computed(() => signal.value?.reason || '无动作：价格在网格区间内')

const signalPriceText = computed(() => {
  const s = signal.value
  if (!s) return ''
  // v11：撤离 / 止损按当日收盘价成交，triggerLine 只是触发线（通常高于现价），不能当报价
  if (s.fillMode === 'close' || s.triggerPrice == null) {
    const line = (s as any).triggerLine
    return line ? `触发线 ${num(line, 2)} · 按收盘价成交` : `成交参考：收盘价 ${num(meta.value.close)}`
  }
  return `触发价 ${num(s.triggerPrice, 2)}`
})

async function load(options: { params?: { initialStockValue: number }; reset?: boolean } = {}) {
  await run(String(props.stockCode || ''), { stockName: props.stockName || undefined, ...options })
}

watch(
  () => props.stockCode,
  (code) => {
    // 切股后先清掉上一只的结果，避免短暂显示旧信号
    result.value = null
    if (/^\d{6}$/.test(String(code || ''))) void load()
  },
  { immediate: true },
)

function num(v: any, digits = 2) {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(digits) : '—'
}
function pct(v: any, signed = false) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—'
  const text = `${(Math.abs(v) * 100).toFixed(2)}%`
  if (!signed) return text
  if (v > 0) return `+${text}`
  if (v < 0) return `-${text}`
  return text
}
function yuan(v: any, signed = false) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—'
  const text = `${Math.abs(v).toFixed(0)} 元`
  if (!signed) return text
  if (v > 0) return `+${text}`
  if (v < 0) return `-${text}`
  return text
}
function yesNo(v: any) {
  return v ? '是' : '否'
}
const volTierLabel = computed(() => ({ low: '低波动', mid: '中波动', high: '高波动' }[String(meta.value.volTier || 'low')] || '—'))
const trendClass = computed(() => (meta.value.trend === 'UP' ? 'is-up' : meta.value.trend === 'DOWN' ? 'is-down' : ''))
/** A 股习惯：涨 / 盈 / 多为红，跌 / 亏 / 空为绿 */
function signClass(v: any) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v === 0) return ''
  return v > 0 ? 'is-up' : 'is-down'
}
</script>

<style scoped>
@import './collapseCard.css';

.strategy-v9 {
  margin-bottom: 8px;
}

.strategy-v9__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.strategy-v9__date {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.strategy-v9__action {
  flex-shrink: 0;
}

.strategy-v9__help {
  font-size: 14px;
  color: var(--el-text-color-secondary);
  cursor: help;
}

.strategy-v9__state {
  padding: 12px 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

/* ===== 今日信号条 ===== */
.strategy-v9__signal {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  margin-bottom: 8px;
  border-radius: 4px;
  font-size: 13px;
  line-height: 1.5;
  background: var(--el-fill-color-light);
  border-left: 3px solid var(--el-border-color);
}
.strategy-v9__signal.is-GRID,
.strategy-v9__signal.is-ENTRY {
  background: var(--el-color-primary-light-9);
  border-left-color: var(--el-color-primary);
}
.strategy-v9__signal.is-ALL {
  background: var(--el-color-warning-light-9);
  border-left-color: var(--el-color-warning);
}
.strategy-v9__signal-label {
  flex-shrink: 0;
  font-weight: 600;
}
.strategy-v9__signal-text {
  flex: 1;
  min-width: 200px;
}
.strategy-v9__signal-price {
  flex-shrink: 0;
  font-weight: 600;
  color: var(--el-color-primary);
}

/* ===== 三栏 ===== */
.strategy-v9__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 1100px) {
  .strategy-v9__grid {
    grid-template-columns: 1fr;
  }
}

.strategy-v9__panel {
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  font-size: 12px;
}
.strategy-v9__panel h4 {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 600;
}

.strategy-v9__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 0;
  color: var(--el-text-color-regular);
}
.strategy-v9__row > span {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}
.strategy-v9__row > b {
  font-weight: 500;
  text-align: right;
  word-break: break-all;
}
.strategy-v9__row.small {
  margin-top: 4px;
  padding-top: 6px;
  border-top: 1px dashed var(--el-border-color-lighter);
}

/* A 股习惯：红涨绿跌 */
.is-up {
  color: var(--el-color-danger);
}
.is-down {
  color: var(--el-color-success);
}

/* ===== 挂单建议 ===== */
.strategy-v9__order {
  padding: 6px 8px;
  margin-bottom: 6px;
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}
.strategy-v9__order-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.strategy-v9__order-side {
  font-weight: 600;
}
.strategy-v9__order-side.is-buy {
  color: var(--el-color-danger);
}
.strategy-v9__order-side.is-sell {
  color: var(--el-color-success);
}
.strategy-v9__order-paused {
  font-size: 12px;
  color: var(--el-color-warning);
}
.strategy-v9__order-price {
  margin: 2px 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
}
.strategy-v9__order-desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.strategy-v9__notes {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

/* ===== 设置弹层 ===== */
.strategy-v9__settings {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12px;
}
.strategy-v9__settings-title {
  font-size: 13px;
  font-weight: 600;
}
.strategy-v9__settings-desc {
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
.strategy-v9__settings-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
