<!--
 * 首页-热点风向·今天模块
 * 今日涨幅前10板块柱状图 + top 板块名称（服务端快照优先，回退静态数据）
-->
<template>
  <BaseCard title="热点风向 · 今天" body-padding="8px">
    <template #header>
      <el-button link type="primary" class="action-link" @click="goHotspots">查看全部</el-button>
    </template>

    <p class="hotspot-meta">
      {{ periodData.rankMetric }}
      <template v-if="dataDate"> · 数据日期 {{ dataDate }}</template>
      · 数据拉取于 {{ fetchedAt }}
      <el-tag v-if="isStale" size="small" type="warning" effect="plain" class="hotspot-stale-tag">
        非当日数据
      </el-tag>
    </p>

    <div v-if="hasData" class="hotspot-chart-wrap">
      <v-chart class="hotspot-chart" :option="chartOption" :autoresize="true" />
      <div class="hotspot-tags">
        <el-tag
          v-for="(name, idx) in topNames"
          :key="name"
          size="small"
          effect="plain"
          :color="'transparent'"
          class="hotspot-tag"
          @click="goHotspots"
        >
          {{ idx + 1 }}. {{ name }}
        </el-tag>
      </div>
    </div>
    <el-empty v-else description="暂无今日板块数据" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'HotspotTodayCard' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import { BaseCard } from '@/components/base'
import { getPeriodChartData, hotspotsChartData, type HotspotsChartBundle } from '@/views/investment/hotspotsChartData'

use([CanvasRenderer, BarChart, GridComponent, TooltipComponent])

const props = defineProps<{
  /** 服务端热点快照（chart.today 优先；无则回退静态数据） */
  chart: HotspotsChartBundle | null
}>()

const router = useRouter()

/** 今日周期数据：服务端快照优先，回退静态 TS */
const periodData = computed(() => props.chart?.today || getPeriodChartData('today'))

const hasData = computed(() => (periodData.value.categories?.length ?? 0) > 0 && periodData.value.series.length > 0)

const topNames = computed(() => periodData.value.topNames || [])

const fetchedAt = computed(() => props.chart?.fetchedAt || hotspotsChartData.fetchedAt)

/** 行情数据日期；旧快照无 dataDate 时退回 fetchedAt 的日期部分 */
const dataDate = computed(() => {
  const raw = periodData.value.dataDate || fetchedAt.value || ''
  return raw.slice(0, 10)
})

/**
 * 非当日数据判定：数据日期不是今天即视为过期。
 * 为什么：拉取失败时会保留旧快照，过去无任何提示，用户会误以为展示的是当日热点。
 */
const isStale = computed(() => {
  if (!dataDate.value) return false
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return dataDate.value !== today
})

/** 板块展示名：有 BK 码则「名称(BKxxxx)」 */
function formatSectorLabel(name: string, code: string | null | undefined): string {
  return code ? `${name}(${code})` : name
}

/** 今日截面柱状图配置 */
const chartOption = computed<EChartsOption>(() => {
  const data = periodData.value
  const categories = data.categories?.length ? data.categories : data.topNames
  const codes = data.codes || []
  const labels = categories.map((name: string, i: number) => formatSectorLabel(name, codes[i]))
  const values = data.series[0]?.changePct ?? []
  // A股红涨绿跌：正涨幅红、负涨幅绿
  const colors = values.map((v: number | null) => (v == null ? '#909399' : v >= 0 ? '#e85d4c' : '#10b981'))

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const p = params[0]
        const v = p?.value
        const text = v == null ? '-' : `${v > 0 ? '+' : ''}${Number(v).toFixed(2)}%`
        return `${p?.name}<br/>涨跌幅：${text}`
      },
    },
    grid: { left: 8, right: 8, top: 16, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { fontSize: 10, interval: 0, rotate: 30 },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#e1e4e8' } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { fontSize: 10, formatter: (v: number) => `${v}%` },
      splitLine: { lineStyle: { color: '#f0f2f5' } },
    },
    series: [
      {
        type: 'bar',
        data: values,
        barWidth: '55%',
        itemStyle: { color: (p: any) => colors[p.dataIndex] ?? '#e85d4c', borderRadius: [3, 3, 0, 0] },
      },
    ],
  }
})

/** 跳转热点风向页 */
function goHotspots() {
  router.push('/investment/hotspots')
}
</script>

<style scoped>
.hotspot-meta {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.hotspot-stale-tag {
  margin-left: 6px;
}

.hotspot-chart-wrap {
  display: flex;
  flex-direction: column;
}

.hotspot-chart {
  width: 100%;
  height: 220px;
}

.hotspot-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.hotspot-tag {
  cursor: pointer;
}
</style>
