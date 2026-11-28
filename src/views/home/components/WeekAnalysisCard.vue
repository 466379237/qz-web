<!--
 * 首页-周期复盘模块（精简版，周/月紧凑切换）
 * 只展示：当前周期板块走势迷你折线图 + ① 决策摘要 + 元信息 + 「生成复盘报告」+「查看完整复盘」
 * 完整报告（融合六区块）跳转 /home/weekly-analysis 独立页展示（携带 query.period），避免首页内容过多
 * 页面加载自动读取最近一次对应周期的复盘报告，并常显数据时间
-->
<template>
  <BaseCard :title="cardTitle" body-padding="8px" v-track-expose="{ target: 'home_weekly_card' }">
    <template #header>
      <el-radio-group v-model="periodRef" size="small">
        <el-radio-button value="week">周</el-radio-button>
        <el-radio-button value="month">月</el-radio-button>
      </el-radio-group>
      <el-button
        type="primary"
        size="small"
        :loading="weeklyLoading"
        @click="handleWeeklyAnalysis"
      >
        {{ generateText }}
      </el-button>
    </template>

    <div v-if="hasData" class="week-chart-wrap">
      <v-chart class="week-chart" :option="chartOption" :autoresize="true" />
      <div v-if="chartDataTime" class="week-chart-time">板块走势数据：{{ chartDataTime }}</div>
    </div>

    <el-alert
      v-if="weeklyError"
      type="error"
      :title="weeklyError"
      show-icon
      :closable="false"
      class="weekly-alert"
    />

    <!-- 数据时间常显：有报告即展示 数据时间 / 生成时间 / 来源 -->
    <div v-if="weeklyMeta && hasReport" class="weekly-meta">
      <span v-if="weeklyMeta.usedAiMode">模式：{{ weeklyMeta.usedAiMode.modeName }}</span>
      <span v-if="weeklyMeta.usedAiModel">模型：{{ weeklyMeta.usedAiModel.modelName }}</span>
      <span v-if="weeklyMeta.dataFetchedAt" class="weekly-meta__time">
        数据时间：{{ weeklyMeta.dataFetchedAt }}
        <template v-if="weeklyMeta.dataSource === 'stale_snapshot'">（降级快照）</template>
      </span>
      <span v-if="weeklyMeta.generatedAt" class="weekly-meta__time">
        生成时间：{{ formatGenTime(weeklyMeta.generatedAt) }} · {{ weeklyMeta.source === 'MANUAL' ? '手动' : '定时' }}
      </span>
    </div>

    <!-- 首页只展示 ① 决策摘要；完整报告（融合六区块）跳转详情页 -->
    <div v-if="weeklyReportJson" class="weekly-report-wrap">
      <WeeklyDecisionSummary :report="weeklyReportJson" />
    </div>
    <template v-else-if="weeklyReportRaw">
      <el-alert
        type="warning"
        title="AI 未按约定输出固定 JSON，原始内容请查看详情页"
        show-icon
        :closable="false"
        class="weekly-alert"
      />
    </template>
    <el-empty
      v-else-if="!weeklyLoading && !initialLoading && !weeklyError"
      :description="emptyDesc"
      :image-size="60"
    />

    <div v-if="hasReport" class="weekly-detail-entry">
      <el-button link type="primary" @click="goDetail">查看完整复盘 »</el-button>
    </div>
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'WeekAnalysisCard' })

import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import { ElMessage } from 'element-plus'
import { BaseCard } from '@/components/base'
import {
  weeklyAnalysisHotspots,
  getLatestWeeklyAnalysis,
  type ReviewPeriod,
  type WeeklyAnalysisReportData,
} from '@/api/hotspot'
import { getPeriodChartData, type HotspotsChartBundle } from '@/views/investment/hotspotsChartData'
import WeeklyDecisionSummary from '@/views/investment/WeeklyDecisionSummary.vue'

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, LegendComponent])

/** 折线调色板（前10板块） */
const SERIES_COLORS = [
  '#e85d4c', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
]

const props = defineProps<{
  /** 服务端热点快照（按当前周期取 chart.week/chart.month；无则回退静态数据） */
  chart: HotspotsChartBundle | null
}>()

const router = useRouter()

/** 复盘周期：默认周复盘，紧凑切换周/月 */
const periodRef = ref<ReviewPeriod>('week')

/** 周期文案：卡片标题/按钮/提示随周期自适应 */
const periodName = computed(() => (periodRef.value === 'month' ? '月分析' : '周分析'))
const cardTitle = computed(() => periodName.value)
const generateText = computed(() => `生成${periodName.value}报告`)
const emptyDesc = computed(() =>
  periodRef.value === 'month'
    ? `暂无月复盘报告，点击「${generateText.value}」立即获取`
    : `每交易日 10:00 自动生成，或点击「${generateText.value}」立即获取`,
)

/** 跳转复盘报告详情页（携带当前周期，详情页据此初始化） */
function goDetail() {
  router.push({ name: 'HomeWeeklyAnalysis', query: { period: periodRef.value } })
}

/** 切换周期：重新拉取对应周期的最近报告 */
watch(periodRef, () => {
  loadLatestWeeklyAnalysis()
})

/** 周分析报告生成状态 */
const weeklyLoading = ref(false)
/** 首次加载最近报告的进行中状态（避免空态闪烁） */
const initialLoading = ref(true)
const weeklyError = ref('')
const weeklyReportJson = ref<WeeklyAnalysisReportData | null>(null)
const weeklyReportRaw = ref('')
const weeklyMeta = ref<{
  dataFetchedAt?: string | null
  /** live=实时拉取；stale_snapshot=降级旧快照 */
  dataSource?: 'live' | 'stale_snapshot' | null
  usedAiMode: { id: number; modeName: string } | null
  usedAiModel: { id: number; modelName: string } | null
  /** 报告生成时间（后端 created_at，ISO 或本地字符串） */
  generatedAt?: string | null
  /** SCHEDULE=定时 / MANUAL=手动 */
  source?: 'SCHEDULE' | 'MANUAL'
} | null>(null)

/** 是否已有可展示的报告内容（JSON 或降级原文） */
const hasReport = computed(() => !!weeklyReportJson.value || !!weeklyReportRaw.value)

/** 板块走势快照时间（服务端快照自带 fetchedAt） */
const chartDataTime = computed(() => props.chart?.fetchedAt || '')

/** 当前周期走势数据：服务端快照优先，回退静态 TS */
const periodData = computed(() => props.chart?.[periodRef.value] || getPeriodChartData(periodRef.value))

const hasData = computed(() => periodData.value.dates.length > 0 && periodData.value.series.length > 0)

/** 生成时间格式化为 MM-DD HH:mm（兼容 ISO 字符串） */
function formatGenTime(raw: string): string {
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}`
}

/** 当前周期板块走势迷你折线图 */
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

/** 加载序号：快速切换周期时丢弃过期响应，避免旧周期报告覆盖新周期 */
let loadSeq = 0

/** 页面加载/切换周期：读取最近一次对应周期的复盘报告 */
async function loadLatestWeeklyAnalysis() {
  const seq = ++loadSeq
  initialLoading.value = true
  weeklyError.value = ''
  try {
    const res = await getLatestWeeklyAnalysis(periodRef.value)
    if (seq !== loadSeq) return
    const run = res.code === 0 ? res.data?.run : null
    // 无论有无报告都重置展示态，避免切换周期后残留上一周期的内容
    weeklyReportJson.value = run?.report || null
    weeklyReportRaw.value = run?.report ? '' : (run?.rawResult || '')
    weeklyMeta.value = run
      ? {
          dataFetchedAt: run.dataFetchedAt,
          dataSource: run.dataSource,
          usedAiMode: run.usedAiMode || null,
          usedAiModel: run.usedAiModel || null,
          generatedAt: run.generatedAt,
          source: run.source,
        }
      : null
    if (run?.status === 'ERROR' && !run.report && !run.rawResult) {
      weeklyError.value = run.errorMessage || `最近一次${periodName.value}生成失败`
    }
  } catch (e: any) {
    // 加载失败静默处理，保持空态可手动生成
    console.warn('加载最近复盘报告失败:', e?.message || e)
  } finally {
    if (seq === loadSeq) initialLoading.value = false
  }
}

/** 生成复盘报告：按当前周期调用统一复盘工作流，固定 JSON 渲染（后端同步落库 source=MANUAL） */
async function handleWeeklyAnalysis() {
  if (weeklyLoading.value) return
  weeklyLoading.value = true
  weeklyError.value = ''
  weeklyReportJson.value = null
  weeklyReportRaw.value = ''
  weeklyMeta.value = null
  try {
    const res = await weeklyAnalysisHotspots({ period: periodRef.value })
    const data = res.data
    const run = data.result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      weeklyError.value = run?.errorMessage || `${periodName.value}生成失败`
    } else {
      // 优先展示固定 JSON（parseResult），解析失败时降级展示原文
      weeklyReportJson.value = (data.result?.parseResult as WeeklyAnalysisReportData | null) || null
      weeklyReportRaw.value = data.result?.responseLog || ''
      weeklyMeta.value = {
        dataFetchedAt: data.dataFetchedAt,
        dataSource: data.dataSource,
        usedAiMode: data.usedAiMode,
        usedAiModel: data.usedAiModel,
        // 手动生成即视为当前时间，与定时记录展示口径一致
        generatedAt: new Date().toISOString(),
        source: 'MANUAL',
      }
    }
  } catch (e: any) {
    weeklyError.value = e?.message || `${periodName.value}生成失败`
    ElMessage.error(e?.message || `${periodName.value}生成失败`)
  } finally {
    weeklyLoading.value = false
  }
}

onMounted(loadLatestWeeklyAnalysis)
</script>

<style scoped>
.week-chart-wrap {
  margin-bottom: 8px;
}

.week-chart {
  width: 100%;
  height: 200px;
}

.week-chart-time {
  font-size: 12px;
  color: var(--text-secondary);
  text-align: right;
}

.weekly-alert {
  margin: 10px 0;
}

.weekly-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 8px;
  margin: 8px 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.weekly-meta__time {
  color: var(--text-secondary);
}

.weekly-report-wrap {
  margin-top: 8px;
}

.weekly-detail-entry {
  margin-top: 8px;
  text-align: right;
}
</style>
