<!--
 * 热点风向 — 图表 + 前4板块推荐股票/ETF
-->
<template>
  <div class="hotspots-page">
    <BaseCard title="热点风向" body-padding="8px 12px 12px">
      <div class="hotspots">
        <div class="hotspots__toolbar">
          <el-tabs v-model="activePeriod" class="hotspots__tabs">
            <el-tab-pane label="今天" name="today" />
            <el-tab-pane label="周分析" name="week" />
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
          涨幅前10板块（{{ periodData.rankMetric }}）· 数据来自妙想 mx-data，拉取于 {{ chartFetchedAt }}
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

    <!-- 今日盯盘 AI 分析（仅今天页签展示，由定时计划 4 条盘中AI分析规则生成） -->
    <BaseCard
      v-if="activePeriod === 'today'"
      title="今日盯盘 AI 分析"
      body-padding="8px 12px 12px"
      class="ai-monitor-card"
    >
      <div class="ai-monitor__toolbar">
        <p class="hotspots__meta ai-monitor__desc">
          交易日 09:35 / 10:00 / 13:05 / 14:35 自动生成的四个方向（情绪/方向/变化/信号）AI 分析。
        </p>
        <el-button size="small" :loading="breadthRefreshing" @click="handleRefreshBreadth">刷新</el-button>
      </div>

      <!-- 大盘广度数据条：与 AI 结论对照验证；无 market 快照时不渲染（红涨绿跌） -->
      <div v-if="marketBreadth" class="ai-monitor__breadth">
        <!-- 涨跌家数始终展示（缺失显示 -，不隐藏、不编造），满足「不只显示涨停/跌停」 -->
        <div class="ai-monitor__breadth-item">
          <span class="ai-monitor__breadth-label">涨跌家数</span>
          <span class="ai-monitor__breadth-up">{{ fmtNum(marketBreadth.breadth?.up) }} 涨</span>
          <span class="ai-monitor__breadth-down">{{ fmtNum(marketBreadth.breadth?.down) }} 跌</span>
          <span v-if="marketBreadth.breadth?.flat != null" class="ai-monitor__breadth-flat">{{ fmtNum(marketBreadth.breadth?.flat) }} 平</span>
        </div>
        <div v-if="hasLimit" class="ai-monitor__breadth-item">
          <span class="ai-monitor__breadth-label">涨停/跌停</span>
          <span class="ai-monitor__breadth-up">{{ fmtNum(marketBreadth.breadth.limitUp) }} 涨停</span>
          <span class="ai-monitor__breadth-down">{{ fmtNum(marketBreadth.breadth.limitDown) }} 跌停</span>
        </div>
        <div v-if="breadthIndices.length" class="ai-monitor__breadth-item">
          <span class="ai-monitor__breadth-label">主要指数</span>
          <span
            v-for="idx in breadthIndices"
            :key="idx.name"
            class="ai-monitor__breadth-index"
            :class="marketClass(idx.changePct)"
          >
            {{ idx.name }} {{ fmtPct(idx.changePct) }}
          </span>
        </div>
        <!-- 板块升温/降温：来自概念板块热度积分（与 month-sectors 页同源），升温红、降温绿 -->
        <div v-if="heatUp.length || heatDown.length" class="ai-monitor__heat">
          <span class="ai-monitor__heat-label">热度板块</span>
          <span v-if="heatUp.length" class="ai-monitor__breadth-up">
            升温：
            <span v-for="h in heatUp" :key="h.conceptId">{{ h.name }} {{ fmtHeat(h.heat) }}</span>
          </span>
          <span v-if="heatDown.length" class="ai-monitor__breadth-down">
            降温：
            <span v-for="h in heatDown" :key="h.conceptId">{{ h.name }} {{ fmtHeat(h.heat) }}</span>
          </span>
          <!-- 热度为定时任务打分快照（非实时），标注打分时间与上方实时数据时间区分 -->
          <span class="ai-monitor__heat-time">打分时间：{{ heatScoredAtText }}</span>
        </div>
        <span class="ai-monitor__breadth-time">
          数据时间：{{ marketBreadth.fetchedAt || marketBreadth.dataTime || '-' }}
        </span>
      </div>

      <!-- 今日盯盘 AI 分析（核心功能）：定时四方向（情绪/方向/变化/信号）大盘动向 + 板块热度参考。
           每张卡片对应一条 AI_ANALYSIS 规则（run.ruleId）；双击标题可手动强制重新执行该方向分析。 -->
      <div v-if="aiRuns.length" class="ai-monitor__grid">
        <div v-for="run in aiRuns" :key="run.id" class="ai-monitor__item">
          <!-- 标题区：双击弹出确认框，强制重新执行该方向 AI 分析（覆盖今日该规则已有结果） -->
          <div
            class="ai-monitor__header"
            style="cursor: pointer"
            title="双击重新执行该方向 AI 分析"
            :class="{ 'is-rerunning': rerunningRuleId === run.ruleId }"
            v-loading="rerunningRuleId === run.ruleId"
            @dblclick="handleReRun(run)"
          >
            <span class="ai-monitor__time">{{ run.runTime || '-' }} · {{ AI_SLOT_LABELS[run.runTime!] || run.direction || run.name }}</span>
            <el-tag
              v-if="run.status === 'DONE' && run.parseResult"
              size="small"
              :type="viewpointTagType(run.parseResult.viewpoint)"
              class="ai-monitor__view"
            >
              <!-- direction 长文本优先（与 AI 分析弹框标题前蓝标签一致），超长省略 + 悬浮完整内容 -->
              <span class="ai-monitor__view__text" :title="viewTagText(run)">{{ viewTagText(run) }}</span>
            </el-tag>
            <el-tag v-else size="small" type="info">
              {{ run.status === 'ERROR' ? '失败' : '未完成' }}
            </el-tag>
          </div>

          <!-- 结构化渲染：summary + points + risk + suggestion -->
          <template v-if="run.parseResult">
            <p class="ai-monitor__summary">{{ run.parseResult.summary }}</p>
            <ul v-if="run.parseResult.points?.length" class="ai-monitor__points">
              <li v-for="(point, idx) in run.parseResult.points" :key="idx">{{ point }}</li>
            </ul>
            <div class="ai-monitor__footer">
              <p><span class="ai-monitor__label">风险</span>{{ run.parseResult.risk }}</p>
              <p><span class="ai-monitor__label">建议</span>{{ run.parseResult.suggestion }}</p>
            </div>
          </template>

          <!-- 降级：解析失败时展示原文，便于排查 -->
          <pre v-else-if="run.result" class="ai-monitor__raw">{{ run.result }}</pre>

          <!-- 失败：展示错误信息 -->
          <p v-else class="ai-monitor__error">{{ run.errorMessage || '暂无分析内容' }}</p>
        </div>
      </div>
      <el-empty v-else-if="!aiRunsLoading" description="今日暂无盘中 AI 分析结果" :image-size="60" />
    </BaseCard>

    <!-- 周分析报告（仅周分析页签展示，由「周分析」skill 按交易团队模式生成） -->
    <BaseCard
      v-if="activePeriod === 'week'"
      title="周分析报告"
      body-padding="8px 12px 12px"
      class="weekly-analysis-card"
    >
      <div class="weekly-analysis__toolbar">
        <p class="hotspots__meta weekly-analysis__desc">
          基于近一周板块与推荐数据，按交易团队模式（股票清单→五维数据→多空辩论→风险评估→个股分析→整合报告）生成周度复盘与下周策略。
        </p>
        <el-button
          type="primary"
          :loading="weeklyLoading"
          @click="handleWeeklyAnalysis"
        >
          生成周分析报告
        </el-button>
      </div>

      <el-alert
        v-if="weeklyError"
        type="error"
        :title="weeklyError"
        show-icon
        :closable="false"
        class="weekly-analysis__alert"
      />

      <div v-if="weeklyMeta" class="weekly-analysis__meta">
        <span>模式：{{ weeklyMeta.usedAiMode.modeName }}</span>
        <span>模型：{{ weeklyMeta.usedAiModel.modelName }}</span>
        <span v-if="weeklyMeta.dataFetchedAt">数据：{{ weeklyMeta.dataFetchedAt }}</span>
        <span v-if="weeklyMeta.dataSource">{{ dataSourceLabel(weeklyMeta.dataSource) }}</span>
      </div>

      <div v-if="weeklyReportJson" class="weekly-analysis__report">
        <WeeklyAnalysisReport :report="weeklyReportJson" />
      </div>
      <template v-else-if="weeklyReportRaw">
        <el-alert
          type="warning"
          title="AI 未按约定输出固定 JSON，以下为原始返回内容"
          show-icon
          :closable="false"
          class="weekly-analysis__alert"
        />
        <pre class="weekly-analysis__raw">{{ weeklyReportRaw }}</pre>
      </template>
      <el-empty
        v-else-if="!weeklyLoading && !weeklyError"
        description="点击「生成周分析报告」获取本周复盘与下周策略"
        :image-size="60"
      />
    </BaseCard>

    <!-- 月度板块策略（仅本月页签展示）：本月主力板块 + 板块分析 + 传统板块提醒 -->
    <BaseCard
      v-if="activePeriod === 'month'"
      title="月度板块策略"
      body-padding="8px 12px 12px"
      class="month-sector-plan-card"
    >
      <div v-if="monthPlan" class="month-sector-plan">
        <div class="plan-section">
          <div class="plan-section__label">本月主力板块</div>
          <div class="plan-section__tags">
            <el-tag
              v-for="sector in monthPlan.sectors"
              :key="sector"
              size="small"
              type="danger"
              effect="plain"
              class="plan-sector-tag"
            >
              {{ sector }}
            </el-tag>
          </div>
        </div>

        <div class="plan-section">
          <div class="plan-section__label">板块分析</div>
          <p class="plan-section__analysis">{{ monthPlan.analysis }}</p>
        </div>

        <div class="plan-section">
          <div class="plan-section__label">传统板块提醒</div>
          <ul class="plan-reminders">
            <li v-for="reminder in monthPlan.reminders" :key="reminder" class="plan-reminders__item">
              {{ reminder }}
            </li>
          </ul>
        </div>
      </div>
      <el-empty v-else description="暂无月度板块策略数据" :image-size="60" />
    </BaseCard>

    <BaseCard title="板块推荐" body-padding="8px 12px 12px" class="hotspots-recommend-card">
      <p class="hotspots__meta">
        基于当前页签涨幅前4板块 · 数据来自妙想 mx-xuangu / mx-data，拉取于 {{ recommendFetchedAt }}
      </p>

      <el-tabs
        v-if="recommends.length"
        v-model="activeSectorTab"
        class="recommend-sector-tabs"
      >
        <el-tab-pane
          v-for="item in recommends"
          :key="sectorTabKey(item)"
          :name="sectorTabKey(item)"
          :label="sectorTabLabel(item)"
        >
          <div class="recommend-panel">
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
                <el-table-column label="投资价值" min-width="220">
                  <template #default="{ row }">
                    <div class="recommend-analysis-cell">
                      {{ row.analysis?.trim() || '-' }}
                    </div>
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="88" fixed="right">
                  <template #default="{ row }">
                    <el-button type="primary" link size="small" @click="goEvaluate(row)">
                      去测评
                    </el-button>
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
        </el-tab-pane>
      </el-tabs>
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
        <span v-if="aiQueryMeta.dataFetchedAt">数据：{{ aiQueryMeta.dataFetchedAt }}</span>
        <span v-if="aiQueryMeta.dataSource">{{ dataSourceLabel(aiQueryMeta.dataSource) }}</span>
        <span v-if="aiQueryMeta.poolSync">股库：{{ poolSyncLabel(aiQueryMeta.poolSync) }}</span>
      </div>
      <el-alert
        v-if="aiQueryMeta?.dataSource === 'stale_snapshot'"
        type="warning"
        :title="`实时拉取失败，已使用上次快照${aiQueryMeta.liveError ? `（${aiQueryMeta.liveError}）` : ''}`"
        show-icon
        :closable="false"
        class="ai-result__alert"
      />
      <el-alert
        v-if="aiQueryMeta?.poolSync?.errors?.length"
        type="warning"
        :title="`部分落库失败：${aiQueryMeta.poolSync.errors.slice(0, 3).join('；')}`"
        show-icon
        :closable="false"
        class="ai-result__alert"
      />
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
defineOptions({ name: 'InvestmentHotspots' })

import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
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
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  hotspotsChartData,
  getPeriodChartData,
  type HotspotPeriod,
  type HotspotsChartBundle,
  type PeriodChartData,
} from './hotspotsChartData'
import {
  hotspotsRecommendData,
  getPeriodRecommends,
  type SectorRecommend,
  type HotspotsRecommendBundle,
} from './hotspotsRecommendData'
import { aiQueryHotspots, getHotspotSnapshot, refreshMarketBreadth, weeklyAnalysisHotspots, type HotspotAiQueryResult, type HotspotMarketBreadth, type WeeklyAnalysisReportData } from '@/api/hotspot'
import { getScheduledAiRuns, runScheduledPlan } from '@/api/scheduledPlan'
import { getMonthlySectorHeat } from '@/api/monthlySector'
import type { ScheduledAiRun, SectorHeatItem } from '@/types'
import type { RecommendStock } from './hotspotsRecommendData'
import { getMonthSectorPlan } from './monthSectorPlan'
import WeeklyAnalysisReport from './WeeklyAnalysisReport.vue'

const router = useRouter()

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

/**
 * 四时段盯盘槽位 → 稳定方向标签：
 * 直接用 runTime 槽位去重与展示，避免受 LLM 返回的 direction 文本波动影响
 * （LLM 对 09:35 可能返回「盘中看情绪」/「盘中看情绪（开盘30分钟）」，
 * 10 点方向页返回行情主线如「科技成长」，导致同时段去重失效、展示混乱）
 */
const AI_SLOT_LABELS: Record<string, string> = {
  '09:35': '情绪',
  '10:00': '方向',
  '13:05': '变化',
  '14:35': '信号',
}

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
  dataFetchedAt?: string
  dataSource?: 'live' | 'stale_snapshot'
  liveError?: string | null
  poolSync?: HotspotAiQueryResult['poolSync']
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
} | null>(null)

/** 周分析报告状态（交易团队模式生成固定 JSON，前端固定模板渲染） */
const weeklyLoading = ref(false)
const weeklyError = ref('')
/** 固定输出 JSON（LLM 输出的 parseResult），为 null 时降级展示原文 */
const weeklyReportJson = ref<WeeklyAnalysisReportData | null>(null)
/** LLM 原始返回（parseResult 为 null 时降级展示，便于排查） */
const weeklyReportRaw = ref('')
const weeklyMeta = ref<{
  dataFetchedAt?: string
  dataSource?: 'live' | 'stale_snapshot'
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
} | null>(null)

/** 服务端快照覆盖静态图表 */
const liveChartByPeriod = ref<Partial<Record<HotspotPeriod, PeriodChartData>>>({})
const liveChartFetchedAt = ref<string | null>(null)
const liveRecommendFetchedAt = ref<string | null>(null)
const chartFetchedAt = computed(() => liveChartFetchedAt.value || hotspotsChartData.fetchedAt)
const recommendFetchedAt = computed(() => liveRecommendFetchedAt.value || hotspotsRecommendData.fetchedAt)

const periodData = computed(() => {
  const live = liveChartByPeriod.value[activePeriod.value]
  if (live) return live
  return getPeriodChartData(activePeriod.value)
})

/** 当前月份板块策略（仅本月页签展示） */
const monthPlan = computed(() => getMonthSectorPlan(new Date().getMonth() + 1))

/** 今日盯盘 AI 分析结果（定时计划 4 条盘中AI分析规则落库 scheduled_ai_runs） */
const aiRuns = ref<ScheduledAiRun[]>([])
const aiRunsLoading = ref(false)
/** 正被手动强制重跑的规则 id（双击标题触发），用于该卡片 loading 展示，同一时间只重跑一个 */
const rerunningRuleId = ref<number | null>(null)
/** 大盘广度刷新中状态（今日盯盘「刷新」按钮：实时拉取广度 + 更新数据条与 AI 卡片） */
const breadthRefreshing = ref(false)

/** 大盘广度快照（东财盘中实时：涨跌家数/涨停跌停/指数），来自 /investment/hotspots/snapshot 的 market 字段 */
const marketBreadth = ref<HotspotMarketBreadth | null>(null)

/** 涨停/跌停是否有可用值 */
const hasLimit = computed(() => {
  const b = marketBreadth.value?.breadth
  return !!(b && (b.limitUp != null || b.limitDown != null))
})

/** 主要指数列表（无则空数组，不渲染） */
const breadthIndices = computed(() => marketBreadth.value?.indices || [])

/** 升温/降温板块各展示条数 */
const HEAT_TOP_N = 10
/** 用户概念板块热度（与 month-sectors 页同源，有效期内积分可为负） */
const sectorHeat = ref<SectorHeatItem[]>([])

/** 最近一次热度打分时间（定时任务落盘时间，非实时；缺失显示 -） */
const heatScoredAt = ref<string | null>(null)
/** 打分时间展示文本：仅保留 MM-DD HH:mm，缩短占位 */
const heatScoredAtText = computed(() => {
  const s = String(heatScoredAt.value || '')
  const m = s.match(/^\d{4}-(\d{2}-\d{2}) (\d{2}:\d{2})/)
  return m ? `${m[1]} ${m[2]}` : s || '-'
})

/** 升温板块：热度 > 0，按热度降序取前 N（红） */
const heatUp = computed(() =>
  [...sectorHeat.value]
    .filter((it) => (it.heat ?? 0) > 0)
    .sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0))
    .slice(0, HEAT_TOP_N),
)

/** 降温板块：热度 < 0，按热度升序（最负在前）取前 N（绿） */
const heatDown = computed(() =>
  [...sectorHeat.value]
    .filter((it) => (it.heat ?? 0) < 0)
    .sort((a, b) => (a.heat ?? 0) - (b.heat ?? 0))
    .slice(0, HEAT_TOP_N),
)

/** 数值格式化：null/NaN 显示 '-' */
function fmtNum(v: number | null | undefined): string {
  if (v == null || Number.isNaN(Number(v))) return '-'
  return String(v)
}

/** 热度格式化：与 month-sectors 一致，保留 1 位小数带符号；null 显示 '-' */
function fmtHeat(v: number | null | undefined): string {
  if (v == null || Number.isNaN(Number(v))) return '-'
  const n = Number(v)
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}`
}

/** 涨跌幅格式化：保留两位，正数带 + */
function fmtPct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(Number(v))) return '-'
  const num = Number(v)
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}%`
}

/** 红涨绿跌：>0 红，<0 绿 */
function marketClass(v: number | null | undefined): string {
  if (v == null || Number.isNaN(Number(v))) return ''
  const num = Number(v)
  if (num > 0) return 'is-up'
  if (num < 0) return 'is-down'
  return ''
}

/** 拉取概念板块热度（升温/降温数据源）；失败清空，不阻断页面 */
async function loadSectorHeat() {
  try {
    const res = await getMonthlySectorHeat()
    sectorHeat.value = (res.data || []).filter((it) => it.heat != null)
    heatScoredAt.value = res.lastScoredAt ?? null
  } catch {
    sectorHeat.value = []
    heatScoredAt.value = null
  }
}

/** 今日盯盘「刷新」按钮：强制刷新大盘广度（后端多主机/多接口新鲜链）后，同步更新广度数据条与 AI 卡片 */
async function handleRefreshBreadth() {
  breadthRefreshing.value = true
  try {
    await refreshMarketBreadth()
  } catch {
    /* 刷新失败保留现有广度数据，静默回退 */
  } finally {
    // 后端写盘后拉快照以刷新广度数据条；再刷 AI 卡片保持一致
    await loadSnapshot()
    await loadAiRuns()
    breadthRefreshing.value = false
  }
}

/**
 * 双击卡片标题：确认后强制重新执行该方向 AI 分析（覆盖今日该规则已有结果）。
 * 后端 `scheduledAiRuns` 同 ruleId+planDate 的旧记录会被软删，新版本以当前时间写入；前端按槽位取最新。
 */
async function handleReRun(run: ScheduledAiRun) {
  const label = AI_SLOT_LABELS[run.runTime!] || run.direction || run.name
  try {
    await ElMessageBox.confirm(
      `重新执行「${label}」AI 分析？\n将覆盖今日该方向已有结果。`,
      '重新执行任务',
      { confirmButtonText: '重新执行', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return // 用户取消，不做任何操作
  }
  rerunningRuleId.value = run.ruleId
  try {
    await runScheduledPlan(run.ruleId, true)
    ElMessage.success('已重新执行')
  } catch (e: any) {
    ElMessage.error(e?.message || '重新执行失败')
  } finally {
    // 刷新 AI 卡片与大盘广度条（后端重跑时会刷新广度）
    await loadAiRuns()
    await loadSnapshot()
    rerunningRuleId.value = null
  }
}

async function loadAiRuns() {
  aiRunsLoading.value = true
  try {
    const res = await getScheduledAiRuns()
    const list = (res.code === 0 ? res.data : []) || []
    // 兼容修复前规则被反复软删重建造成的同方向重复记录：每个方向仅保留最新一条
    aiRuns.value = dedupeAiRuns(list)
  } catch {
    /* 查询失败保留已有结果，静默回退 */
  } finally {
    aiRunsLoading.value = false
  }
}

/**
 * 按运行槽位（runTime）去重：同一 slot 保留 createdAt 最新的一条。
 * 以稳定的槽位为键即可保证每天固定展示 09:35/10:00/13:05/14:35 四个方向，
 * 即使历史脏数据/LLM 方向文本不一致也不会再出现「同时段多张卡片」。
 */
function dedupeAiRuns(list: ScheduledAiRun[]): ScheduledAiRun[] {
  const latestBySlot = new Map<string, ScheduledAiRun>()
  for (const item of list) {
    const slot = item.runTime || ''
    const prev = latestBySlot.get(slot)
    if (!prev || (item.createdAt || '') >= (prev.createdAt || '')) {
      latestBySlot.set(slot, item)
    }
  }
  return [...latestBySlot.values()]
}

/** 观点标签颜色：看多红 / 看空绿 / 震荡橙 / 其他灰（沿用 A 股红涨绿跌习惯） */
function viewpointTagType(viewpoint?: string): 'danger' | 'success' | 'warning' | 'info' {
  if (viewpoint === '看多') return 'danger'
  if (viewpoint === '看空') return 'success'
  if (viewpoint === '震荡') return 'warning'
  return 'info'
}

/** 观点标签文本：优先 direction 长文本（与 AI 分析弹框标题前蓝标签一致），为空回退 观点+强度，再回退「分析」 */
function viewTagText(run: ScheduledAiRun): string {
  if (run.direction) return run.direction
  const v = run.parseResult?.viewpoint
  const l = run.parseResult?.level
  return [v, l].filter(Boolean).join(' ') || '分析'
}

/** AI 查询 / 快照刷新后覆盖静态推荐（含 analysis） */
const liveRecommendsByPeriod = ref<Partial<Record<HotspotPeriod, ReturnType<typeof getPeriodRecommends>>>>({})
const recommends = computed(() => {
  return liveRecommendsByPeriod.value[activePeriod.value] || getPeriodRecommends(activePeriod.value)
})

/** 当前选中的推荐板块页签 */
const activeSectorTab = ref('')

function sectorTabKey(item: SectorRecommend): string {
  return item.sectorCode || item.sectorName
}

function sectorTabLabel(item: SectorRecommend): string {
  return item.sectorCode ? `${item.sectorName} ${item.sectorCode}` : item.sectorName
}

function syncActiveSectorTab() {
  const list = recommends.value
  if (!list.length) {
    activeSectorTab.value = ''
    return
  }
  const keys = list.map(sectorTabKey)
  if (!keys.includes(activeSectorTab.value)) {
    activeSectorTab.value = keys[0]
  }
}

watch(recommends, syncActiveSectorTab, { immediate: true })
watch(activePeriod, syncActiveSectorTab)

function periodLabel(period: HotspotPeriod) {
  if (period === 'week') return '周分析'
  if (period === 'month') return '本月'
  return '今天'
}

function dataSourceLabel(source: 'live' | 'stale_snapshot') {
  return source === 'live' ? '来源：实时拉取' : '来源：降级快照'
}

function poolSyncLabel(sync: NonNullable<HotspotAiQueryResult['poolSync']>) {
  return `概念+${sync.conceptsCreated}/更新${sync.conceptsUpdated} · 成分+${sync.conceptStocksAdded} · 股池股+${sync.poolStocksCreated} ETF+${sync.poolEtfsCreated}`
}

/** 应用服务端快照到页面（图表 + 推荐） */
function applySnapshot(chart: HotspotsChartBundle | null | undefined, recommend: HotspotsRecommendBundle | null | undefined) {
  if (chart) {
    if (chart.fetchedAt) liveChartFetchedAt.value = chart.fetchedAt
    const next: Partial<Record<HotspotPeriod, PeriodChartData>> = { ...liveChartByPeriod.value }
    for (const p of ['today', 'week', 'month'] as HotspotPeriod[]) {
      if (chart[p]) next[p] = chart[p] as PeriodChartData
    }
    liveChartByPeriod.value = next
  }
  if (recommend) {
    if (recommend.fetchedAt) liveRecommendFetchedAt.value = recommend.fetchedAt
    const nextRec: Partial<Record<HotspotPeriod, ReturnType<typeof getPeriodRecommends>>> = {
      ...liveRecommendsByPeriod.value,
    }
    for (const p of ['today', 'week', 'month'] as HotspotPeriod[]) {
      const list = recommend[p]
      if (Array.isArray(list)) {
        nextRec[p] = list.map((item) => ({
          sectorName: item.sectorName,
          sectorCode: item.sectorCode ?? null,
          stocks: (item.stocks || []).map((s) => ({
            code: s.code,
            name: s.name,
            changePct: s.changePct ?? null,
            analysis: s.analysis ?? null,
          })),
          etfs: (item.etfs || []).map((e) => ({
            code: e.code,
            name: e.name,
            changePct: e.changePct ?? null,
          })),
        }))
      }
    }
    liveRecommendsByPeriod.value = nextRec
  }
}

async function loadSnapshot() {
  try {
    const res = await getHotspotSnapshot()
    if (res.code !== 0 || !res.data) return
    if (!res.data.chart && !res.data.recommend && !res.data.market) return
    // 大盘广度快照（无数据时置 null，前端隐藏数据条）
    marketBreadth.value = res.data.market || null
    applySnapshot(res.data.chart, res.data.recommend)
  } catch {
    /* 无快照时保留静态 TS，静默回退 */
  }
}

/** 调用常用配置中的热点风向 AI 模式/模型（查询前后端实时拉最新行情） */
async function handleAiQuery() {
  aiQueryLoading.value = true
  aiQueryError.value = ''
  try {
    const res = await aiQueryHotspots({ period: activePeriod.value })
    const data = res.data as HotspotAiQueryResult
    if (Array.isArray(data.recommends)) {
      liveRecommendsByPeriod.value = {
        ...liveRecommendsByPeriod.value,
        [data.period]: data.recommends.map((item) => ({
          sectorName: item.sectorName,
          sectorCode: item.sectorCode ?? null,
          stocks: (item.stocks || []).map((s) => ({
            code: s.code,
            name: s.name,
            changePct: s.changePct ?? null,
            analysis: s.analysis ?? null,
          })),
          etfs: (item.etfs || []).map((e) => ({
            code: e.code,
            name: e.name,
            changePct: e.changePct ?? null,
          })),
        })),
      }
    }
    // AI 查询会写盘，再拉快照刷新图表；同时刷新今日盯盘 AI 分析与板块热度
    await loadSnapshot()
    await loadAiRuns()
    await loadSectorHeat()
    aiQueryMeta.value = {
      period: data.period,
      dataFetchedAt: data.dataFetchedAt,
      dataSource: data.dataSource,
      liveError: data.liveError,
      poolSync: data.poolSync,
      usedAiMode: data.usedAiMode,
      usedAiModel: data.usedAiModel,
    }
    if (data.poolSync && !data.poolSync.errors?.length) {
      ElMessage.success(
        `已同步股池：概念 ${data.poolSync.conceptsCreated + data.poolSync.conceptsUpdated}，股票+${data.poolSync.poolStocksCreated}，ETF+${data.poolSync.poolEtfsCreated}`,
      )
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

/** 生成周分析报告：调用「周分析」AI 模式（交易团队模式），固定 JSON 渲染到页签内 */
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
      weeklyReportRaw.value = ''
    } else {
      // 优先展示固定 JSON（parseResult），解析失败时降级展示原文
      weeklyReportJson.value = (data.result?.parseResult as WeeklyAnalysisReportData | null) || null
      weeklyReportRaw.value = data.result?.responseLog || ''
      weeklyMeta.value = {
        dataFetchedAt: data.dataFetchedAt,
        dataSource: data.dataSource,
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
/** 跳转股票测评页，完成测评后可加入关注 */
function goEvaluate(row: RecommendStock) {
  const code = String(row.code || '').trim()
  if (!code) return
  router.push({
    name: 'InvestmentStockEvaluate',
    query: { keyword: code },
  })
}

function shortEtfName(name: string): string {
  if (!name) return '-'
  const m = name.match(/[\u4e00-\u9fffA-Za-z0-9]*ETF/)
  if (m) return m[0]
  return name.length > 16 ? `${name.slice(0, 16)}…` : name
}

/** 板块展示名：有 BK 码则「名称(BKxxxx)」 */
function formatSectorLabel(name: string, code: string | null | undefined): string {
  return code ? `${name}(${code})` : name
}

/** 今日截面柱状图 */
function buildBarOption(): EChartsOption {
  const data = periodData.value
  const categories = data.categories?.length ? data.categories : data.topNames
  const codes = data.codes || []
  const labels = categories.map((name, i) => formatSectorLabel(name, codes[i]))
  const values = data.series[0]?.changePct ?? []
  return {
    animation: true,
    animationDuration: 1200,
    animationEasing: 'cubicOut',
    animationDurationUpdate: 800,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const list = Array.isArray(params) ? params : [params]
        const first = list[0]
        const idx = first?.dataIndex ?? 0
        const rawName = categories[idx] || first?.name || ''
        const code = codes[idx]
        const title = formatSectorLabel(rawName, code)
        const lines = list.map((p: any) => {
          const num = p?.value == null || p.value === '' ? null : Number(p.value)
          const pct = num == null || Number.isNaN(num)
            ? '-'
            : `${num > 0 ? '+' : ''}${num.toFixed(2)}%`
          return `${p.marker || ''}${p.seriesName || '涨跌幅'}：${pct}`
        })
        return [title, ...lines].join('<br/>')
      },
    },
    grid: {
      left: 48,
      right: 24,
      top: 24,
      bottom: 88,
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: {
        interval: 0,
        rotate: 35,
        fontSize: 11,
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
  const codes = data.codes || []
  const nameToCode = new Map<string, string | null>()
  data.topNames.forEach((n, i) => nameToCode.set(n, codes[i] ?? null))
  return {
    color: SERIES_COLORS,
    animation: true,
    animationDuration: 1200,
    animationEasing: 'cubicOut',
    animationDurationUpdate: 800,
    tooltip: {
      trigger: 'axis',
      formatter: (params: any) => {
        const list = Array.isArray(params) ? params : [params]
        const axis = list[0]?.axisValueLabel || list[0]?.axisValue || ''
        const lines = list.map((p: any) => {
          const code = nameToCode.get(p.seriesName) ?? null
          const label = formatSectorLabel(p.seriesName, code)
          const num = p?.value == null || p.value === '' ? null : Number(p.value)
          const pct = num == null || Number.isNaN(num)
            ? '-'
            : `${num > 0 ? '+' : ''}${num.toFixed(2)}%`
          return `${p.marker || ''}${label}：${pct}`
        })
        return [axis, ...lines].join('<br/>')
      },
    },
    legend: {
      type: 'scroll',
      top: 0,
      left: 'center',
      formatter: (name: string) => formatSectorLabel(name, nameToCode.get(name)),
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

onMounted(() => {
  void loadSnapshot()
  void loadAiRuns()
  void loadSectorHeat()
})
</script>

<style scoped>
.hotspots-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hotspots-recommend-card {
  margin-top: 0;
}

.month-sector-plan-card {
  margin-top: 0;
}

.month-sector-plan {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.plan-section__label {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.plan-section__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.plan-sector-tag {
  font-size: 12px;
}

.plan-section__analysis {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.plan-reminders {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.plan-reminders__item {
  position: relative;
  padding-left: 7px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

/* 提醒项左侧圆点标记 */
.plan-reminders__item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-warning);
}

.hotspots__toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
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
  margin: 8px 0 6px;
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

.recommend-sector-tabs {
  margin-top: 4px;
}

.recommend-sector-tabs :deep(.el-tabs__header) {
  margin-bottom: 12px;
}

.recommend-panel {
  padding: 0;
  background: transparent;
}

.recommend-block + .recommend-block {
  margin-top: 6px;
}

.recommend-block__label {
  margin-bottom: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.recommend-table {
  width: 100%;
}

.recommend-analysis-cell {
  white-space: normal;
  word-break: break-word;
  line-height: 1.5;
}

.pct-up {
  color: var(--rise);
}

.pct-down {
  color: var(--fall);
}

.ai-result__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-bottom: 6px;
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
  padding: 6px;
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.weekly-analysis-card {
  margin-top: 0;
}

/* ---------- 今日盯盘 AI 分析 ---------- */
.ai-monitor__toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.ai-monitor__desc {
  margin: 2px 0 0;
  flex: 1;
  min-width: 0;
}

/* 大盘广度数据条（红涨绿跌：涨/涨停红、跌/跌停绿、平灰） */
.ai-monitor__breadth {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  margin-top: 6px;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.ai-monitor__breadth-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ai-monitor__breadth-label {
  margin-right: 2px;
  color: var(--el-text-color-secondary);
}

.ai-monitor__breadth-up {
  color: var(--el-color-danger);
}

.ai-monitor__breadth-down {
  color: var(--el-color-success);
}

.ai-monitor__breadth-flat {
  color: var(--el-text-color-secondary);
}

.ai-monitor__breadth-index {
  color: var(--el-text-color-regular);
}

.ai-monitor__breadth-index.is-up {
  color: var(--el-color-danger);
}

.ai-monitor__breadth-index.is-down {
  color: var(--el-color-success);
}

.ai-monitor__breadth-time {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 板块升温/降温条：仿 breadth-item，升温红、降温绿（A股红涨绿跌） */
.ai-monitor__heat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ai-monitor__heat-label {
  margin-right: 2px;
  color: var(--el-text-color-secondary);
}

.ai-monitor__heat .ai-monitor__breadth-up,
.ai-monitor__heat .ai-monitor__breadth-down {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

/* 热度打分时间：灰色小字，与实时"数据时间"区分 */
.ai-monitor__heat-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ai-monitor__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 6px;
}

.ai-monitor__item {
  padding: 6px 7px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ai-monitor__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ai-monitor__time {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

/* 观点标签内层文本：限宽省略 + 原生悬浮提示完整内容（direction 长文本） */
.ai-monitor__view__text {
  display: inline-block;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}

.ai-monitor__summary {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.ai-monitor__points {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ai-monitor__points li {
  position: relative;
  padding-left: 7px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

/* 依据项左侧圆点标记 */
.ai-monitor__points li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
}

.ai-monitor__footer {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.ai-monitor__footer p {
  margin: 0;
}

.ai-monitor__label {
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 12px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
}

.ai-monitor__raw {
  margin: 0;
  max-height: 240px;
  overflow: auto;
  padding: 10px;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

.ai-monitor__error {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.weekly-analysis__toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.weekly-analysis__desc {
  margin: 2px 0 0;
  flex: 1;
  min-width: 0;
}

.weekly-analysis__alert {
  margin-top: 8px;
}

.weekly-analysis__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.weekly-analysis__report {
  margin-top: 6px;
  padding: 8px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.7;
  word-break: break-word;
  max-height: 720px;
  overflow: auto;
}

.weekly-analysis__raw {
  margin: 8px 0 0;
  max-height: 480px;
  overflow: auto;
  padding: 6px;
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

@media (max-width: 960px) {
  .weekly-analysis__toolbar {
    flex-direction: column;
  }
}

@media (max-width: 960px) {
  .recommend-grid {
    grid-template-columns: 1fr;
  }
}
</style>
