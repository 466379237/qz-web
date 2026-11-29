<!--
 * 训练分时图（5 分钟粒度）
 * 只渲染服务端已下发的当日分钟档，未来档位用 null 占位，曲线随时间推进逐步揭示。
 * 示意数据（synthetic）必须显式标注，不能伪装成真实行情。
-->
<template>
  <div class="training-minute">
    <div class="training-minute__bar">
      <span class="training-minute__half">{{ half === 'AM' ? '上半场 09:30–11:30' : '下半场 13:00–15:00' }}</span>
      <span class="training-minute__time">{{ clockText }}</span>
      <el-tag v-if="synthetic" size="small" type="warning" effect="plain">示意曲线（日K插值）</el-tag>
      <span v-else-if="source" class="training-minute__source">5 分钟K · {{ source }}</span>
    </div>
    <VChart v-if="option" :option="option" autoresize class="training-minute__chart" :style="{ height: '320px' }" />
    <el-empty v-else description="点「播放」查看当日分时" :image-size="60" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import { TRAINING_MINUTE_BARS_PER_HALF } from '@/constants/training'
import type { TrainingMinutePoint } from '@/types'

defineOptions({ name: 'TrainingMinuteChart' })

const props = defineProps<{
  points: TrainingMinutePoint[]
  prevClose: number
  synthetic: boolean
  source: string
  half: 'AM' | 'PM'
  clockText: string
}>()

const UP_COLOR = '#f56c6c'
const DOWN_COLOR = '#67c23a'
const AVG_COLOR = '#e6a23c'

/** 全天 48 档时刻（上午 09:35–11:30，下午 13:05–15:00） */
function buildTimes(): string[] {
  const make = (start: string, count: number): string[] => {
    const [h, m] = start.split(':').map(Number)
    let total = h * 60 + m
    return Array.from({ length: count }, () => {
      total += 5
      return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
    })
  }
  return [...make('09:30', TRAINING_MINUTE_BARS_PER_HALF), ...make('13:00', TRAINING_MINUTE_BARS_PER_HALF)]
}

const TIMES = buildTimes()

const pointMap = computed(() => {
  const map = new Map<string, TrainingMinutePoint>()
  for (const point of props.points || []) map.set(point.time, point)
  return map
})

/** 累计均价：成交额 ÷ 成交股数 */
const avgSeries = computed(() => {
  let amountSum = 0
  let shareSum = 0
  return TIMES.map((time) => {
    const point = pointMap.value.get(time)
    if (!point) return null
    amountSum += Number(point.amount) || 0
    shareSum += (Number(point.volume) || 0) * 100
    return shareSum > 0 ? Number((amountSum / shareSum).toFixed(3)) : null
  })
})

const option = computed(() => {
  if (!props.points.length) return null
  const priceData = TIMES.map((time) => {
    const point = pointMap.value.get(time)
    return point ? point.close : null
  })
  const volumeData = TIMES.map((time, i) => {
    const point = pointMap.value.get(time)
    if (!point) return null
    return { value: [i, point.volume], itemStyle: { color: point.close >= point.open ? UP_COLOR : DOWN_COLOR } }
  })
  const lastPoint = props.points[props.points.length - 1]
  const isUp = lastPoint.close >= (props.prevClose || lastPoint.open)

  return {
    animation: false,
    grid: [
      { left: 56, right: 16, top: 16, height: 208 },
      { left: 56, right: 16, top: 248, height: 54 },
    ],
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter: (params: any[]) => {
        const price = params.find((item) => item.seriesName === '价格')
        if (!price || price.value == null) return ''
        const pct = props.prevClose > 0 ? ((price.value - props.prevClose) / props.prevClose) * 100 : 0
        const volume = params.find((item) => item.seriesName === '成交量')
        const vol = volume?.value?.[1]
        return [
          `<b>${price.axisValue}</b>`,
          `价格 ${Number(price.value).toFixed(3)}（${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%）`,
          vol == null ? '' : `成交量 ${Number(vol).toLocaleString('zh-CN')} 手`,
        ].filter(Boolean).join('<br/>')
      },
    },
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    xAxis: [
      {
        type: 'category',
        data: TIMES,
        boundaryGap: false,
        axisLabel: { interval: (idx: number) => idx % 6 === 0, fontSize: 11 },
        axisTick: { show: false },
        splitLine: { show: false },
      },
      {
        type: 'category',
        gridIndex: 1,
        data: TIMES,
        boundaryGap: false,
        axisLabel: { show: false },
        axisTick: { show: false },
      },
    ],
    yAxis: [
      {
        type: 'value',
        scale: true,
        splitNumber: 4,
        axisLabel: { fontSize: 11 },
        splitLine: { lineStyle: { type: 'dashed' } },
      },
      {
        type: 'value',
        gridIndex: 1,
        axisLabel: { show: false },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '价格',
        type: 'line',
        data: priceData,
        showSymbol: false,
        connectNulls: false,
        lineStyle: { width: 1.6, color: isUp ? UP_COLOR : DOWN_COLOR },
        itemStyle: { color: isUp ? UP_COLOR : DOWN_COLOR },
        areaStyle: {
          opacity: 0.12,
          color: isUp ? UP_COLOR : DOWN_COLOR,
        },
        markLine: props.prevClose > 0
          ? {
              silent: true,
              symbol: 'none',
              label: { formatter: '昨收', fontSize: 10, color: '#999' },
              lineStyle: { type: 'dashed', color: '#999', width: 1 },
              data: [{ yAxis: props.prevClose }],
            }
          : undefined,
      },
      {
        name: '均价',
        type: 'line',
        data: avgSeries.value,
        showSymbol: false,
        connectNulls: false,
        lineStyle: { width: 1, color: AVG_COLOR },
        itemStyle: { color: AVG_COLOR },
      },
      {
        name: '成交量',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: volumeData,
        barWidth: '60%',
      },
    ],
  }
})
</script>

<style scoped>
.training-minute__bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.training-minute__half {
  font-size: 12px;
  font-weight: 600;
}
.training-minute__time {
  font-size: 12px;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.training-minute__source {
  font-size: 11px;
  color: var(--text-secondary);
}
.training-minute__chart {
  width: 100%;
}
</style>
