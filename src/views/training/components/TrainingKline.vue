<!--
 * 训练行情图：只用「已揭晓」K线渲染蜡烛 + 成交量 + MA3/MA6/MA8
 * leadBars 只参与均线计算，不画出来（保证首日只看到区间第一天）
-->
<template>
  <div class="training-kline">
    <div class="kline-toolbar">
      <span class="kline-toolbar__title">行情走势</span>
      <span class="kline-toolbar__hint">仅展示已揭晓区间</span>
      <el-checkbox v-model="maVisible[3]">MA3</el-checkbox>
      <el-checkbox v-model="maVisible[6]">MA6</el-checkbox>
      <el-checkbox v-model="maVisible[8]">MA8</el-checkbox>
    </div>
    <VChart v-if="option" :option="option" autoresize class="kline-chart" />
    <el-empty v-else description="暂无已揭晓行情" :image-size="60" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import type { TrainingBar } from '@/types'

defineOptions({ name: 'TrainingKlineChart' })

const props = defineProps<{
  bars: TrainingBar[]
  leadBars: TrainingBar[]
}>()

/** 均线开关（A 股口径：涨红跌绿） */
const maVisible = reactive<Record<number, boolean>>({ 3: true, 6: true, 8: false })

const MA_COLORS: Record<number, string> = { 3: '#e6a23c', 6: '#409eff', 8: '#9b59b6' }

/** 含 lead 的完整序列，用于让首日就有 MA 值 */
const fullBars = computed(() => [...props.leadBars, ...props.bars])

/** 计算某条均线在「已揭晓区」上的值（前面用 lead 补齐） */
function maSeries(period: number): Array<number | null> {
  const all = fullBars.value
  const offset = props.leadBars.length
  const result: Array<number | null> = []
  for (let i = offset; i < all.length; i++) {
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

const option = computed<any>(() => {
  if (!props.bars.length) return null
  const dates = props.bars.map((bar) => bar.date)
  const candles = props.bars.map((bar) => [bar.open, bar.close, bar.low, bar.high])
  const volumes = props.bars.map((bar, index) => ({
    value: bar.volume,
    itemStyle: { color: bar.close >= bar.open ? 'rgba(245,108,108,.55)' : 'rgba(103,194,58,.55)' },
  }))

  const maLines = [3, 6, 8]
    .filter((period) => maVisible[period])
    .map((period) => ({
      name: `MA${period}`,
      type: 'line',
      data: maSeries(period),
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 1.2, color: MA_COLORS[period] },
      itemStyle: { color: MA_COLORS[period] },
      z: 5,
    }))

  return {
    animation: false,
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
    legend: { show: false },
    grid: [
      { left: 56, right: 16, top: 16, height: '58%' },
      { left: 56, right: 16, top: '76%', height: '16%' },
    ],
    xAxis: [
      {
        type: 'category',
        data: dates,
        boundaryGap: true,
        axisLine: { lineStyle: { color: '#dcdfe6' } },
        axisLabel: { fontSize: 10, color: '#909399' },
      },
      {
        type: 'category',
        gridIndex: 1,
        data: dates,
        axisLabel: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
      },
    ],
    yAxis: [
      {
        scale: true,
        splitLine: { lineStyle: { color: '#f0f2f5' } },
        axisLabel: { fontSize: 10, color: '#909399' },
      },
      {
        gridIndex: 1,
        splitNumber: 2,
        axisLabel: { show: false },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '日K',
        type: 'candlestick',
        data: candles,
        itemStyle: {
          color: '#f56c6c',
          color0: '#67c23a',
          borderColor: '#f56c6c',
          borderColor0: '#67c23a',
        },
      },
      ...maLines,
      {
        name: '成交量',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: volumes,
      },
    ],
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
.kline-toolbar__title {
  font-size: 13px;
  font-weight: 600;
}
.kline-toolbar__hint {
  font-size: 12px;
  color: var(--text-secondary);
}
.kline-chart {
  height: 340px;
  width: 100%;
}
</style>
