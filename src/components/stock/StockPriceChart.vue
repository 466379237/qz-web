<!--
 * StockPriceChart K线图公共组件
 * 包含「指标参考」工具栏（成交量/BOLL/MACD/KDJ/SKDJ/38战法按需展开）+ 38战法评分摘要 + ECharts 蜡烛图
 * 计算逻辑复用 useHoldingTrendCharts（klineOption/ma38Indicators/klineLoading）
 * 供 holding-detail、个人复盘、股池详情等页面直接调用；不含卡片容器，由使用方自行包裹
-->
<template>
  <div v-loading="klineLoading" class="stock-price-chart">
    <div class="chart-toolbar" @click.stop>
      <span class="chart-toolbar__label">指标参考</span>
      <span class="chart-toolbar__hint">按需展开指标参考</span>
      <el-checkbox v-model="indicatorVisibility.volume" label="成交量" />
      <el-checkbox v-model="indicatorVisibility.boll" label="BOLL" />
      <el-checkbox v-model="indicatorVisibility.macd" label="MACD" />
      <el-checkbox v-model="indicatorVisibility.kdj" label="KDJ" />
      <el-checkbox v-model="indicatorVisibility.skdj" label="SKDJ" />
      <el-checkbox v-model="indicatorVisibility.ma38" label="38战法" />
    </div>
    <!-- 38战法评分摘要（MA3/MA8 + 金叉/趋势/趋势涨缩/创新高低/高低点/总分） -->
    <div v-if="indicatorVisibility.ma38 && ma38Summary" class="ma38-summary">
      <span class="ma38-summary__label">38战法</span>
      <span class="ma38-summary__item">MA3 <b>{{ fmtMa38(ma38Summary.ma3) }}</b></span>
      <span class="ma38-summary__item">MA8 <b>{{ fmtMa38(ma38Summary.ma8) }}</b></span>
      <template v-if="ma38Summary.diffPct != null">
        <span class="ma38-summary__item">差 <b :class="ma38ScoreCls(ma38Summary.diffPct)">{{ ma38Summary.diffPct >= 0 ? '+' : '' }}{{ ma38Summary.diffPct.toFixed(2) }}%</b></span>
      </template>
      <span
        v-for="it in ma38Summary.items"
        :key="it.label"
        class="ma38-summary__item"
      >
        {{ it.label }}
        <b :class="it.strong ? 'sc-strong' : ma38ScoreCls(it.value)">
          {{ it.value > 0 ? '+' : '' }}{{ fmtMa38(it.value, 0) }}
        </b>
      </span>
    </div>
    <VChart v-if="klineOption" :option="klineOption" autoresize :style="{ height: `${klineChartHeight}px` }" />
    <el-empty v-else description="暂无K线数据" :image-size="60" />
  </div>
</template>

<script setup>
import { reactive, computed, toRef } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import { useHoldingTrendCharts } from '@/composables/useHoldingTrendCharts'
import { getPriceDigits } from '@/utils/format'

defineOptions({ name: 'StockPriceChart' })

const props = defineProps({
  /** 股票代码（K线图数据源，东方财富日K OHLC） */
  stockCode: {
    type: String,
    default: '',
  },
  /** 成本价（用于参考线） */
  costPrice: {
    type: [Number, null],
    default: null,
  },
  /** 警戒价格 */
  warningPrice: {
    type: [Number, null],
    default: null,
  },
  /** 撤离价格 */
  withdrawalPrice: {
    type: [Number, null],
    default: null,
  },
  /** 渠道商建议止损区间（如 "9.50-10.00"） */
  channelStopLossRange: {
    type: String,
    default: '',
  },
  /** 图表默认显示天数（常用配置统一控制） */
  chartDisplayDays: {
    type: Number,
    default: 30,
  },
  /** 默认是否勾选「38战法」均线（MA3/MA8 叠加 + 评分摘要）；股池详情页传 true，其余保持默认关闭 */
  ma38Default: {
    type: Boolean,
    default: false,
  },
})

/** 技术指标可见性（默认均隐藏，切换股票时保持；成交量默认显示；38战法默认由 ma38Default 决定） */
const indicatorVisibility = reactive({
  volume: true,
  boll: false,
  macd: false,
  kdj: false,
  skdj: false,
  ma38: props.ma38Default,
})

/** K 线图动态高度：主图 360px，成交量/MACD/KDJ/SKDJ 每个副图 +110px，上限 520px */
const klineChartHeight = computed(() => {
  const subCount = (indicatorVisibility.volume ? 1 : 0)
    + (indicatorVisibility.macd ? 1 : 0)
    + (indicatorVisibility.kdj ? 1 : 0)
    + (indicatorVisibility.skdj ? 1 : 0)
  return Math.min(360 + subCount * 110, 520)
})

/** 使用共享 composable 计算 K线 option（K线不依赖快照，snapshots 传空数组） */
const { klineOption, ma38Indicators, klineLoading } = useHoldingTrendCharts({
  snapshots: [],
  stockCode: toRef(props, 'stockCode'),
  costPrice: toRef(props, 'costPrice'),
  warningPrice: toRef(props, 'warningPrice'),
  withdrawalPrice: toRef(props, 'withdrawalPrice'),
  channelStopLossRange: toRef(props, 'channelStopLossRange'),
  chartDisplayDays: toRef(props, 'chartDisplayDays'),
  indicatorVisibility,
})

/** 格式化38战法数值（null/非数字显示 '-'），价格类按证券类型取小数位 */
function fmtMa38(v, digits = getPriceDigits(props.stockCode)) {
  if (v == null || !Number.isFinite(Number(v))) return '-'
  return Number(v).toFixed(digits)
}

/** 38战法分值着色：正红、负绿、0 灰（A股红涨绿跌） */
function ma38ScoreCls(v) {
  if (v == null || v === 0) return 'sc-0'
  return v > 0 ? 'sc-up' : 'sc-down'
}

/** 38战法评分摘要（仅当勾选「38战法」且指标有效时展示） */
const ma38Summary = computed(() => {
  const ind = ma38Indicators.value
  if (!ind || !ind.ok) return null
  const s = ind.scores
  return {
    ma3: ind.ma3,
    ma8: ind.ma8,
    diffPct: ind.diffPct,
    items: s
      ? [
          { label: '金叉', value: s.goldenCross },
          { label: '趋势', value: s.trend },
          { label: '趋势涨缩', value: s.trendScope },
          { label: '创新高低', value: s.newHighLow },
          { label: '高低点', value: s.highLow },
          { label: '总分', value: s.total, strong: true },
        ]
      : [],
  }
})
</script>

<style scoped>
/* ===== 图表容器 ===== */
.stock-price-chart {
  width: 100%;
}

/* 指标工具栏 */
.chart-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 8px;
  margin-bottom: 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border, var(--border));
}

.chart-toolbar__label {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary, var(--text-primary));
}

.chart-toolbar__hint {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

/* ===== 38战法评分摘要 ===== */
.ma38-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-bottom: 6px;
  padding: 5px 8px;
  border-radius: 4px;
  background: var(--el-fill-color-lighter, #f5f7fa);
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.ma38-summary__label {
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.ma38-summary__item {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.ma38-summary__item b {
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.sc-up {
  color: #f56c6c;
}

.sc-down {
  color: #67c23a;
}

.sc-0 {
  color: #909399;
}

.sc-strong {
  color: var(--text-primary, #303133);
}
</style>
