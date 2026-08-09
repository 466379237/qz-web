<!--
 * 热点风向 — 图表 + 前4板块推荐股票/ETF
-->
<template>
  <div class="hotspots-page">
    <BaseCard title="热点风向" body-padding="16px 24px 24px">
      <div class="hotspots">
        <div class="hotspots__toolbar">
          <el-tabs v-model="activePeriod" class="hotspots__tabs">
            <el-tab-pane label="今天" name="today" />
            <el-tab-pane label="本周" name="week" />
            <el-tab-pane label="本月" name="month" />
          </el-tabs>
          <div class="hotspots__actions">
            <el-button type="primary" plain :loading="aiQueryLoading" @click="handleAiQuery">
              AI 查询
            </el-button>
            <el-button type="primary" plain @click="replayAnimation">演示走势</el-button>
          </div>
        </div>

        <p class="hotspots__meta">
          涨幅前10板块（{{ periodData.rankMetric }}）· 数据来自妙想 mx-data，拉取于 {{ hotspotsChartData.fetchedAt }}
        </p>

        <div v-if="hasData" class="hotspots__chart-wrap">
          <v-chart
            ref="chartRef"
            class="hotspots__chart"
            :option="chartOption"
            :autoresize="true"
            @zr:click="onChartClick"
          />
        </div>
        <el-empty v-else description="暂无板块走势数据" />
      </div>
    </BaseCard>

    <BaseCard title="板块推荐" body-padding="16px 24px 24px" class="hotspots-recommend-card">
      <p class="hotspots__meta">
        基于当前页签涨幅前4板块 · 数据来自妙想 mx-xuangu / mx-data，拉取于 {{ hotspotsRecommendData.fetchedAt }}
      </p>

      <div v-if="recommends.length" class="recommend-grid">
        <div v-for="item in recommends" :key="item.sectorName" class="recommend-panel">
          <h3 class="recommend-panel__title">{{ item.sectorName }}</h3>

          <div class="recommend-block">
            <div class="recommend-block__label">推荐股票</div>
            <el-table
              v-if="item.stocks.length"
              :data="item.stocks"
              size="small"
              stripe
              class="recommend-table"
            >
              <el-table-column prop="code" label="代码" width="88" />
              <el-table-column prop="name" label="名称" min-width="96" show-overflow-tooltip />
              <el-table-column label="涨跌幅" width="88" align="right">
                <template #default="{ row }">
                  <span :class="changeClass(row.changePct)">{{ formatPct(row.changePct) }}</span>
                </template>
              </el-table-column>
            </el-table>
            <el-empty v-else description="暂无推荐股票" :image-size="48" />
          </div>

          <div class="recommend-block">
            <div class="recommend-block__label">相关 ETF</div>
            <el-table
              v-if="item.etfs.length"
              :data="item.etfs"
              size="small"
              stripe
              class="recommend-table"
            >
              <el-table-column prop="code" label="代码" width="88" />
              <el-table-column label="名称" min-width="96" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ shortEtfName(row.name) }}
                </template>
              </el-table-column>
              <el-table-column label="涨跌幅" width="88" align="right">
                <template #default="{ row }">
                  <span :class="changeClass(row.changePct)">{{ formatPct(row.changePct) }}</span>
                </template>
              </el-table-column>
            </el-table>
            <el-empty v-else description="暂无相关 ETF" :image-size="48" />
          </div>
        </div>
      </div>
      <el-empty v-else description="暂无板块推荐数据" />
    </BaseCard>

    <el-dialog
      v-model="aiDialogVisible"
      title="热点风向 AI 查询结果"
      width="720px"
      destroy-on-close
    >
      <div v-if="aiQueryMeta" class="ai-result__meta">
        <span>周期：{{ periodLabel(aiQueryMeta.period) }}</span>
        <span>模式：{{ aiQueryMeta.usedAiMode.modeName }}</span>
        <span>模型：{{ aiQueryMeta.usedAiModel.modelName }}</span>
      </div>
      <el-alert
        v-if="aiQueryError"
        type="error"
        :title="aiQueryError"
        show-icon
        :closable="false"
        class="ai-result__alert"
      />
      <pre v-else class="ai-result__body">{{ aiQueryText }}</pre>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, LineChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
} from 'echarts/components'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import { BaseCard } from '@/components/base'
import { ElMessage } from 'element-plus'
import {
  hotspotsChartData,
  getPeriodChartData,
  type HotspotPeriod,
} from './hotspotsChartData'
import {
  hotspotsRecommendData,
  getPeriodRecommends,
} from './hotspotsRecommendData'
import { aiQueryHotspots, type HotspotAiQueryResult } from '@/api/hotspot'

use([
  CanvasRenderer,
  BarChart,
  LineChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
])

/** 折线调色板（前10板块） */
const SERIES_COLORS = [
  '#e85d4c', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
]

const UP_COLOR = '#e85d4c'
const DOWN_COLOR = '#10b981'

const activePeriod = ref<HotspotPeriod>('today')
const chartRef = ref<InstanceType<typeof VChart> | null>(null)
const animToken = ref(0)
/** 动画重播中，避免连点重复触发 */
const isReplaying = ref(false)

const aiQueryLoading = ref(false)
const aiDialogVisible = ref(false)
const aiQueryText = ref('')
const aiQueryError = ref('')
const aiQueryMeta = ref<{
  period: HotspotPeriod
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
} | null>(null)

const periodData = computed(() => getPeriodChartData(activePeriod.value))
const recommends = computed(() => getPeriodRecommends(activePeriod.value))

function periodLabel(period: HotspotPeriod) {
  if (period === 'week') return '本周'
  if (period === 'month') return '本月'
  return '今天'
}

/** 调用常用配置中的热点风向 AI 模式/模型 */
async function handleAiQuery() {
  aiQueryLoading.value = true
  aiQueryError.value = ''
  try {
    const res = await aiQueryHotspots({ period: activePeriod.value })
    const data = res.data as HotspotAiQueryResult
    aiQueryMeta.value = {
      period: data.period,
      usedAiMode: data.usedAiMode,
      usedAiModel: data.usedAiModel,
    }
    const result = data.result
    const run = result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      aiQueryError.value = run.errorMessage || 'AI 调用失败'
      aiQueryText.value = ''
    } else {
      aiQueryText.value = result?.responseLog
        || (result?.parseResult ? JSON.stringify(result.parseResult, null, 2) : '（无返回内容）')
    }
    aiDialogVisible.value = true
  } catch (e: any) {
    ElMessage.error(e?.message || 'AI 查询失败')
  } finally {
    aiQueryLoading.value = false
  }
}

const hasData = computed(() => {
  const data = periodData.value
  if (data.chartType === 'bar') {
    return (data.categories?.length ?? 0) > 0 && data.series.length > 0
  }
  return data.dates.length > 0 && data.series.length > 0
})

function formatPct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(Number(value))) return '-'
  const num = Number(value)
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}%`
}

function changeClass(value: number | null | undefined): string {
  if (value == null || Number.isNaN(Number(value))) return ''
  const num = Number(value)
  if (num > 0) return 'pct-up'
  if (num < 0) return 'pct-down'
  return ''
}

/** ETF 全称过长时截成可读短名 */
function shortEtfName(name: string): string {
  if (!name) return '-'
  const m = name.match(/[\u4e00-\u9fffA-Za-z0-9]*ETF/)
  if (m) return m[0]
  return name.length > 16 ? `${name.slice(0, 16)}…` : name
}

/** 今日截面柱状图 */
function buildBarOption(): EChartsOption {
  const data = periodData.value
  const categories = data.categories?.length ? data.categories : data.topNames
  const values = data.series[0]?.changePct ?? []
  return {
    animation: true,
    animationDuration: 1200,
    animationEasing: 'cubicOut',
    animationDurationUpdate: 800,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (value) => {
        if (value == null || value === '') return '-'
        const num = Number(value)
        return `${num > 0 ? '+' : ''}${num.toFixed(2)}%`
      },
    },
    grid: {
      left: 48,
      right: 24,
      top: 24,
      bottom: 72,
    },
    xAxis: {
      type: 'category',
      data: categories,
      axisLabel: {
        interval: 0,
        rotate: 30,
      },
    },
    yAxis: {
      type: 'value',
      name: '涨跌幅(%)',
      axisLabel: {
        formatter: (value: number) => `${value}%`,
      },
      splitLine: {
        lineStyle: { type: 'dashed', opacity: 0.5 },
      },
    },
    series: [
      {
        name: data.series[0]?.name || '涨跌幅',
        type: 'bar',
        data: values.map((v) => {
          const num = v == null ? 0 : Number(v)
          return {
            value: num,
            itemStyle: {
              color: num >= 0 ? UP_COLOR : DOWN_COLOR,
            },
          }
        }),
        barMaxWidth: 36,
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          data: [{ yAxis: 0 }],
          lineStyle: { color: '#94a3b8', type: 'dashed', width: 1 },
        },
      },
    ],
  }
}

/** 本周/本月多系列折线图 */
function buildLineOption(): EChartsOption {
  const data = periodData.value
  return {
    color: SERIES_COLORS,
    animation: true,
    animationDuration: 1200,
    animationEasing: 'cubicOut',
    animationDurationUpdate: 800,
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value) => {
        if (value == null || value === '') return '-'
        const num = Number(value)
        return `${num > 0 ? '+' : ''}${num.toFixed(2)}%`
      },
    },
    legend: {
      type: 'scroll',
      top: 0,
      left: 'center',
    },
    grid: {
      left: 52,
      right: 24,
      top: 48,
      bottom: 32,
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: data.dates,
      axisLabel: {
        hideOverlap: true,
      },
    },
    yAxis: {
      type: 'value',
      name: '涨跌幅(%)',
      axisLabel: {
        formatter: (value: number) => `${value}%`,
      },
      splitLine: {
        lineStyle: { type: 'dashed', opacity: 0.5 },
      },
    },
    series: data.series.map((item, index) => ({
      name: item.name,
      type: 'line' as const,
      smooth: true,
      showSymbol: data.dates.length <= 8,
      symbolSize: 6,
      data: item.changePct,
      emphasis: { focus: 'series' as const },
      ...(index === 0
        ? {
            markLine: {
              silent: true,
              symbol: 'none' as const,
              label: { show: false },
              data: [{ yAxis: 0 }],
              lineStyle: { color: '#94a3b8', type: 'dashed' as const, width: 1 },
            },
          }
        : {}),
    })),
  }
}

function buildOption(): EChartsOption {
  return periodData.value.chartType === 'bar' ? buildBarOption() : buildLineOption()
}

const chartOption = computed(() => {
  void animToken.value
  return buildOption()
})

/** 重播绘制动画 */
async function replayAnimation() {
  if (isReplaying.value) return
  const inst = chartRef.value
  if (!inst) return
  isReplaying.value = true
  try {
    inst.clear()
    animToken.value += 1
    await nextTick()
    inst.setOption(buildOption(), true)
  } finally {
    window.setTimeout(() => {
      isReplaying.value = false
    }, 1300)
  }
}

function onChartClick() {
  void replayAnimation()
}

watch(activePeriod, async () => {
  await nextTick()
  animToken.value += 1
})
</script>

<style scoped>
.hotspots-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.hotspots-recommend-card {
  margin-top: 0;
}

.hotspots__toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.hotspots__tabs {
  flex: 1;
  min-width: 0;
}

.hotspots__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.hotspots__tabs :deep(.el-tabs__header) {
  margin-bottom: 0;
}

.hotspots__meta {
  margin: 8px 0 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.hotspots__chart-wrap {
  height: 480px;
}

.hotspots__chart {
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.recommend-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.recommend-panel {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--radius, 8px);
  padding: 12px 14px 14px;
  background: var(--el-bg-color);
}

.recommend-panel__title {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.recommend-block + .recommend-block {
  margin-top: 12px;
}

.recommend-block__label {
  margin-bottom: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.recommend-table {
  width: 100%;
}

.pct-up {
  color: #e85d4c;
}

.pct-down {
  color: #10b981;
}

.ai-result__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.ai-result__alert {
  margin-bottom: 8px;
}

.ai-result__body {
  margin: 0;
  max-height: 480px;
  overflow: auto;
  padding: 12px;
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

@media (max-width: 960px) {
  .recommend-grid {
    grid-template-columns: 1fr;
  }
}
</style>
