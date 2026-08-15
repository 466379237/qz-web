<!--
 * 首页-周分析模块
 * 本周板块走势迷你折线图 + 「生成周分析报告」（复用周分析 AI 模式与 WeeklyAnalysisReport 渲染）
-->
<template>
  <BaseCard title="周分析" body-padding="16px">
    <template #header>
      <el-button
        type="primary"
        size="small"
        :loading="weeklyLoading"
        @click="handleWeeklyAnalysis"
      >
        生成周分析报告
      </el-button>
    </template>

    <div v-if="hasData" class="week-chart-wrap">
      <v-chart class="week-chart" :option="chartOption" :autoresize="true" />
    </div>

    <el-alert
      v-if="weeklyError"
      type="error"
      :title="weeklyError"
      show-icon
      :closable="false"
      class="weekly-alert"
    />

    <div v-if="weeklyMeta" class="weekly-meta">
      <span>模式：{{ weeklyMeta.usedAiMode.modeName }}</span>
      <span>模型：{{ weeklyMeta.usedAiModel.modelName }}</span>
      <span v-if="weeklyMeta.dataFetchedAt">数据：{{ weeklyMeta.dataFetchedAt }}</span>
    </div>

    <div v-if="weeklyReportJson" class="weekly-report-wrap">
      <WeeklyAnalysisReport :report="weeklyReportJson" />
    </div>
    <template v-else-if="weeklyReportRaw">
      <el-alert
        type="warning"
        title="AI 未按约定输出固定 JSON，以下为原始返回内容"
        show-icon
        :closable="false"
        class="weekly-alert"
      />
      <pre class="weekly-raw">{{ weeklyReportRaw }}</pre>
    </template>
    <el-empty
      v-else-if="!weeklyLoading && !weeklyError"
      description="点击「生成周分析报告」获取本周复盘与下周策略"
      :image-size="60"
    />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'WeekAnalysisCard' })

import { ref, computed } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import { ElMessage } from 'element-plus'
import { BaseCard } from '@/components/base'
import { weeklyAnalysisHotspots, type WeeklyAnalysisReportData } from '@/api/hotspot'
import { getPeriodChartData, type HotspotsChartBundle } from '@/views/investment/hotspotsChartData'
import WeeklyAnalysisReport from '@/views/investment/WeeklyAnalysisReport.vue'

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, LegendComponent])

/** 折线调色板（前10板块） */
const SERIES_COLORS = [
  '#e85d4c', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
]

const props = defineProps<{
  /** 服务端热点快照（chart.week 优先；无则回退静态数据） */
  chart: HotspotsChartBundle | null
}>()

/** 周分析报告生成状态 */
const weeklyLoading = ref(false)
const weeklyError = ref('')
const weeklyReportJson = ref<WeeklyAnalysisReportData | null>(null)
const weeklyReportRaw = ref('')
const weeklyMeta = ref<{
  dataFetchedAt?: string
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
} | null>(null)

/** 本周周期数据：服务端快照优先，回退静态 TS */
const periodData = computed(() => props.chart?.week || getPeriodChartData('week'))

const hasData = computed(() => periodData.value.dates.length > 0 && periodData.value.series.length > 0)

/** 本周板块走势迷你折线图 */
const chartOption = computed<EChartsOption>(() => {
  const data = periodData.value
  const series = data.series.slice(0, 5).map((s, idx) => ({
    name: s.name,
    type: 'line' as const,
    smooth: true,
    showSymbol: false,
    lineStyle: { width: 1.5 },
    data: s.changePct,
  }))

  return {
    tooltip: { trigger: 'axis', valueFormatter: (v: any) => `${v == null ? '-' : Number(v).toFixed(2)}%` },
    legend: { top: 0, textStyle: { fontSize: 10 } },
    grid: { left: 8, right: 8, top: 28, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      data: data.dates.map((d: string) => d.slice(5)),
      axisLabel: { fontSize: 10 },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#e1e4e8' } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { fontSize: 10, formatter: (v: number) => `${v}%` },
      splitLine: { lineStyle: { color: '#f0f2f5' } },
    },
    color: SERIES_COLORS,
    series,
  }
})

/** 生成周分析报告：调用「周分析」AI 模式，固定 JSON 渲染 */
async function handleWeeklyAnalysis() {
  if (weeklyLoading.value) return
  weeklyLoading.value = true
  weeklyError.value = ''
  weeklyReportJson.value = null
  weeklyReportRaw.value = ''
  weeklyMeta.value = null
  try {
    const res = await weeklyAnalysisHotspots({})
    const data = res.data
    const run = data.result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      weeklyError.value = run?.errorMessage || '周分析生成失败'
    } else {
      // 优先展示固定 JSON（parseResult），解析失败时降级展示原文
      weeklyReportJson.value = (data.result?.parseResult as WeeklyAnalysisReportData | null) || null
      weeklyReportRaw.value = data.result?.responseLog || ''
      weeklyMeta.value = {
        dataFetchedAt: data.dataFetchedAt,
        usedAiMode: data.usedAiMode,
        usedAiModel: data.usedAiModel,
      }
    }
  } catch (e: any) {
    weeklyError.value = e?.message || '周分析生成失败'
    ElMessage.error(e?.message || '周分析生成失败')
  } finally {
    weeklyLoading.value = false
  }
}
</script>

<style scoped>
.week-chart-wrap {
  margin-bottom: 8px;
}

.week-chart {
  width: 100%;
  height: 200px;
}

.weekly-alert {
  margin: 10px 0;
}

.weekly-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin: 8px 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.weekly-raw {
  margin: 0;
  max-height: 320px;
  overflow: auto;
  padding: 12px;
  background: var(--bg-main);
  border-radius: var(--radius);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}

.weekly-report-wrap {
  margin-top: 8px;
}
</style>
