<!--
 * 训练行情图：起始日前 leadBars 以浅色展示（仅用于开局判断），已揭晓区间实色渲染
 * 未来行情仍不提前下发；所有指标都用 leadBars 预热，训练前区间同样可见
 * 主图支持 MA / BOLL 叠加，副图支持成交量 / MACD / RSI / SKDJ / OBV，按开关动态排布
-->
<template>
  <div class="training-kline">
    <div class="kline-toolbar">
      <span class="kline-toolbar__hint">浅色为起始日前走势</span>
      <el-checkbox
        v-for="item in maIndicatorOptions"
        :key="item.key"
        v-model="indicatorVisible[item.key]"
      >
        {{ item.label }}
      </el-checkbox>
      <span class="kline-toolbar__divider" aria-hidden="true" />
      <el-checkbox
        v-for="item in subIndicatorOptions"
        :key="item.key"
        v-model="indicatorVisible[item.key]"
      >
        {{ item.label }}
      </el-checkbox>
    </div>
    <VChart
      v-if="option"
      :option="option"
      autoresize
      class="kline-chart"
      :style="{ height: `${chartHeight}px` }"
    />
    <el-empty v-else description="暂无已揭晓行情" :image-size="60" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import { TRAINING_KLINE_INDICATORS } from '@/constants/training'
import type { TrainingKlineIndicatorKey } from '@/constants/training'
import { calcBoll, calcMacd, calcObv, calcRsi, calcSkdj } from '@/utils/techIndicators'
import type { TrainingBar } from '@/types'

defineOptions({ name: 'TrainingKlineChart' })

const props = defineProps<{
  bars: TrainingBar[]
  leadBars: TrainingBar[]
}>()

/** 指标开关（默认保留改造前的视觉：MA3/MA6/成交量开启，其余关闭） */
const indicatorVisible = reactive<Record<TrainingKlineIndicatorKey, boolean>>({
  ma3: true,
  ma6: true,
  ma8: false,
  boll: false,
  volume: true,
  macd: false,
  rsi: false,
  skdj: false,
  obv: false,
})

const MA_KEYS: TrainingKlineIndicatorKey[] = ['ma3', 'ma6', 'ma8']

/** 工具栏分两组展示，MA 与副图指标之间加分隔线 */
const maIndicatorOptions = TRAINING_KLINE_INDICATORS.filter((item) => MA_KEYS.includes(item.key))
const subIndicatorOptions = TRAINING_KLINE_INDICATORS.filter((item) => !MA_KEYS.includes(item.key))

const MA_CONFIGS = [
  { key: 'ma3', period: 3, color: '#e6a23c' },
  { key: 'ma6', period: 6, color: '#409eff' },
  { key: 'ma8', period: 8, color: '#9b59b6' },
] as const

const RSI_CONFIGS = [
  { period: 6, color: '#409eff' },
  { period: 12, color: '#e6a23c' },
  { period: 24, color: '#9b59b6' },
]

type SubplotKey = 'volume' | 'macd' | 'rsi' | 'skdj' | 'obv'
const SUBPLOT_KEYS: SubplotKey[] = ['volume', 'macd', 'rsi', 'skdj', 'obv']

/** 训练前 K 线透明度，用于与已揭晓区间区分 */
const LEAD_OPACITY = 0.35

/** 主图与副图布局常量（px） */
const MAIN_TOP = 16
const MAIN_HEIGHT = 220
const SUB_TOP_START = 252
const SUB_HEIGHT = 80
const SUB_GAP = 24
const SUB_STEP = SUB_HEIGHT + SUB_GAP
const BOTTOM_AXIS = 26

/** 含 lead 的完整序列：lead 浅色展示，首日即已有均线值 */
const fullBars = computed(() => [...props.leadBars, ...props.bars])

/** 当前开启的副图（顺序固定，决定 grid 索引） */
const activeSubplots = computed<SubplotKey[]>(() =>
  SUBPLOT_KEYS.filter((key) => indicatorVisible[key]),
)

/** 图表高度随副图数量增长，避免副图被压扁 */
const chartHeight = computed(() => {
  const count = activeSubplots.value.length
  if (!count) return MAIN_TOP + MAIN_HEIGHT + BOTTOM_AXIS
  return SUB_TOP_START + (count - 1) * SUB_STEP + SUB_HEIGHT + BOTTOM_AXIS
})

/** 仅在开关打开时计算指标，避免每次重建 option 都跑全量计算 */
const bollData = computed(() => (indicatorVisible.boll ? calcBoll(fullBars.value) : null))
const macdData = computed(() => (indicatorVisible.macd ? calcMacd(fullBars.value) : null))
const rsiData = computed(() => (indicatorVisible.rsi ? calcRsi(fullBars.value) : null))
const skdjData = computed(() => (indicatorVisible.skdj ? calcSkdj(fullBars.value) : null))
const obvData = computed(() => (indicatorVisible.obv ? calcObv(fullBars.value) : null))

/** 计算某条均线在全序列上的值（leadBars 参与预热） */
function maSeries(period: number): Array<number | null> {
  const all = fullBars.value
  const result: Array<number | null> = []
  for (let i = 0; i < all.length; i++) {
    if (i < period - 1) {
      result.push(null)
      continue
    }
    let sum = 0
    for (let k = i - period + 1; k <= i; k++) sum += all[k].close
    result.push(Number((sum / period).toFixed(2)))
  }
  return result
}

/** 副图 y 轴：成交量隐藏标签，RSI/SKDJ 固定 0–100，OBV 用「万」缩写 */
function subplotYAxis(key: SubplotKey, gridIndex: number): Record<string, any> {
  if (key === 'volume') {
    return {
      gridIndex,
      splitNumber: 2,
      axisLabel: { show: false },
      splitLine: { show: false },
    }
  }
  if (key === 'rsi' || key === 'skdj') {
    return {
      gridIndex,
      min: 0,
      max: 100,
      splitNumber: 2,
      axisLabel: { fontSize: 9, color: '#909399' },
      splitLine: { show: false },
    }
  }
  if (key === 'obv') {
    return {
      gridIndex,
      scale: true,
      splitNumber: 2,
      axisLabel: {
        fontSize: 9,
        color: '#909399',
        formatter: (value: number) =>
          Math.abs(value) >= 1e4 ? `${(value / 1e4).toFixed(0)}万` : `${value}`,
      },
      splitLine: { show: false },
    }
  }
  return {
    gridIndex,
    scale: true,
    splitNumber: 2,
    axisLabel: { fontSize: 9, color: '#909399' },
    splitLine: { show: false },
  }
}

const option = computed<any>(() => {
  const all = fullBars.value
  if (!all.length) return null

  const leadCount = props.leadBars.length
  const startDate = props.bars[0]?.date
  const dates = all.map((bar) => bar.date)
  const subplots = activeSubplots.value

  const candles = all.map((bar, index) => {
    const value = [bar.open, bar.close, bar.low, bar.high]
    // 训练前 K 线逐项降低透明度，避免被误认为可交易日
    return index < leadCount ? { value, itemStyle: { opacity: LEAD_OPACITY } } : value
  })

  const grids = [{ left: 56, right: 16, top: MAIN_TOP, height: MAIN_HEIGHT }]
  subplots.forEach((_, index) => {
    grids.push({
      left: 56,
      right: 16,
      top: SUB_TOP_START + index * SUB_STEP,
      height: SUB_HEIGHT,
    })
  })

  const xAxis = grids.map((_, gridIndex) => {
    const isBottom = gridIndex === grids.length - 1
    return {
      type: 'category',
      gridIndex,
      data: dates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: '#dcdfe6' } },
      axisLabel: { show: isBottom, fontSize: 10, color: '#909399' },
      axisTick: { show: isBottom },
    }
  })

  const yAxis: Record<string, any>[] = [
    {
      scale: true,
      gridIndex: 0,
      splitLine: { lineStyle: { color: '#f0f2f5' } },
      axisLabel: { fontSize: 10, color: '#909399' },
    },
    ...subplots.map((key, index) => subplotYAxis(key, index + 1)),
  ]

  const series: Record<string, any>[] = [
    {
      name: '日K',
      type: 'candlestick',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: candles,
      itemStyle: {
        color: '#f56c6c',
        color0: '#67c23a',
        borderColor: '#f56c6c',
        borderColor0: '#67c23a',
      },
      // 起始日竖向分隔线：左侧为训练前走势，不可交易
      ...(startDate
        ? {
            markLine: {
              symbol: 'none',
              silent: true,
              lineStyle: { color: '#909399', type: 'dashed', width: 1 },
              label: {
                formatter: '训练开始',
                position: 'insideEndTop',
                fontSize: 10,
                color: '#909399',
              },
              data: [{ xAxis: startDate }],
            },
          }
        : {}),
    },
  ]

  // 主图叠加：MA
  MA_CONFIGS.filter((item) => indicatorVisible[item.key]).forEach((item) => {
    series.push({
      name: `MA${item.period}`,
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: maSeries(item.period),
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 1.2, color: item.color },
      itemStyle: { color: item.color },
      z: 5,
    })
  })

  // 主图叠加：BOLL 三轨
  if (bollData.value) {
    series.push(
      {
        name: 'BOLL上轨',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: bollData.value.upper,
        symbol: 'none',
        lineStyle: { color: 'rgba(230,162,60,0.75)', type: 'dashed', width: 1 },
      },
      {
        name: 'BOLL中轨',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: bollData.value.mid,
        symbol: 'none',
        lineStyle: { color: 'rgba(64,158,255,0.75)', type: 'solid', width: 1 },
      },
      {
        name: 'BOLL下轨',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: bollData.value.lower,
        symbol: 'none',
        lineStyle: { color: 'rgba(103,194,58,0.75)', type: 'dashed', width: 1 },
      },
    )
  }

  // 副图：按固定顺序挂到各自 grid
  subplots.forEach((key, index) => {
    const gridIndex = index + 1
    if (key === 'volume') {
      const volumes = all.map((bar, barIndex) => {
        const lead = barIndex < leadCount
        const color = bar.close >= bar.open
          ? `rgba(245,108,108,${lead ? 0.18 : 0.55})`
          : `rgba(103,194,58,${lead ? 0.18 : 0.55})`
        return { value: bar.volume, itemStyle: { color } }
      })
      series.push({
        name: '成交量',
        type: 'bar',
        xAxisIndex: gridIndex,
        yAxisIndex: gridIndex,
        data: volumes,
      })
      return
    }

    if (key === 'macd' && macdData.value) {
      const macdBars = macdData.value.macd.map((value) =>
        value == null
          ? null
          : { value, itemStyle: { color: value >= 0 ? '#f56c6c' : '#67c23a' } },
      )
      series.push(
        {
          name: 'MACD',
          type: 'bar',
          xAxisIndex: gridIndex,
          yAxisIndex: gridIndex,
          data: macdBars,
        },
        {
          name: 'DIF',
          type: 'line',
          xAxisIndex: gridIndex,
          yAxisIndex: gridIndex,
          data: macdData.value.dif,
          showSymbol: false,
          lineStyle: { width: 1.1, color: '#409eff' },
          itemStyle: { color: '#409eff' },
        },
        {
          name: 'DEA',
          type: 'line',
          xAxisIndex: gridIndex,
          yAxisIndex: gridIndex,
          data: macdData.value.dea,
          showSymbol: false,
          lineStyle: { width: 1.1, color: '#e6a23c' },
          itemStyle: { color: '#e6a23c' },
        },
      )
      return
    }

    if (key === 'rsi' && rsiData.value) {
      RSI_CONFIGS.forEach((config) => {
        series.push({
          name: `RSI${config.period}`,
          type: 'line',
          xAxisIndex: gridIndex,
          yAxisIndex: gridIndex,
          data: rsiData.value?.[config.period] || [],
          showSymbol: false,
          lineStyle: { width: 1.1, color: config.color },
          itemStyle: { color: config.color },
        })
      })
      return
    }

    if (key === 'skdj' && skdjData.value) {
      series.push(
        {
          name: 'SKDJ-K',
          type: 'line',
          xAxisIndex: gridIndex,
          yAxisIndex: gridIndex,
          data: skdjData.value.k,
          showSymbol: false,
          lineStyle: { width: 1.1, color: '#409eff' },
          itemStyle: { color: '#409eff' },
        },
        {
          name: 'SKDJ-D',
          type: 'line',
          xAxisIndex: gridIndex,
          yAxisIndex: gridIndex,
          data: skdjData.value.d,
          showSymbol: false,
          lineStyle: { width: 1.1, color: '#e6a23c' },
          itemStyle: { color: '#e6a23c' },
        },
      )
      return
    }

    if (key === 'obv' && obvData.value) {
      series.push({
        name: 'OBV',
        type: 'line',
        xAxisIndex: gridIndex,
        yAxisIndex: gridIndex,
        data: obvData.value,
        showSymbol: false,
        lineStyle: { width: 1.2, color: '#409eff' },
        itemStyle: { color: '#409eff' },
      })
    }
  })

  return {
    animation: false,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross', link: [{ xAxisIndex: 'all' }] },
    },
    legend: { show: false },
    grid: grids,
    xAxis,
    yAxis,
    series,
  }
})
</script>

<style scoped>
.training-kline {
  width: 100%;
}
.kline-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding-bottom: 6px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--border);
}
.kline-toolbar__hint {
  font-size: 12px;
  color: var(--text-secondary);
}
.kline-toolbar__divider {
  width: 1px;
  height: 14px;
  background: var(--border);
}
.kline-chart {
  width: 100%;
}
</style>
