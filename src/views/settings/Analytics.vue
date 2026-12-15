<!--
 * 使用分析（隐藏页，/settings/analytics）
 *
 * - 菜单里不挂入口，只能手输地址进入
 * - 权限：后端下发的能力位 analytics:view（白名单在 qz-backend/.env）
 * - 数据：GET /api/v1/analytics/summary（8 个块一次拉齐）
 * - 时区：后端 SQL 已把 client_ts +8 小时，前端直接展示
-->
<template>
  <div class="analytics-page">
    <!-- 页面级二次校验：即便路由守卫被绕过，也不渲染任何数据 -->
    <el-empty v-if="!authStore.canViewAnalytics" description="没有权限查看使用分析" />

    <template v-else>
      <div class="analytics-toolbar">
        <div class="analytics-title">
          使用分析
          <span class="analytics-sub">{{ scopeLabel }} · 仅白名单账号可见</span>
        </div>
        <div class="analytics-actions">
          <el-radio-group v-model="days" size="small" :disabled="loading" @change="load">
            <el-radio-button :value="7">近 7 天</el-radio-button>
            <el-radio-button :value="30">近 30 天</el-radio-button>
            <el-radio-button :value="90">近 90 天</el-radio-button>
          </el-radio-group>
          <el-button size="small" :loading="loading" @click="load">刷新</el-button>
        </div>
      </div>

      <el-alert
        v-if="!loading && errorMsg"
        type="error"
        :closable="false"
        show-icon
        :title="errorMsg"
        description="接口返回失败。若为 403，请检查 qz-backend/.env 的 ANALYTICS_ALLOWED_USERS 是否包含当前账号，改完需重启后端并刷新页面。"
        class="analytics-alert"
      />
      <el-alert
        v-else-if="!loading && summary && !summary.ready"
        type="warning"
        :closable="false"
        show-icon
        title="数据源不可用"
        :description="summary.error ? `查询失败：${summary.error}` : '埋点数据表尚未就绪，请执行迁移 154。'"
        class="analytics-alert"
      />

      <!-- KPI 条 -->
      <div class="analytics-kpi">
        <el-card v-for="k in kpis" :key="k.label" shadow="never" class="kpi-card">
          <div class="kpi-label">{{ k.label }}</div>
          <div class="kpi-value">{{ k.value }}</div>
          <div class="kpi-hint">{{ k.hint }}</div>
        </el-card>
      </div>

      <div class="analytics-grid">
        <!-- 1. 时段热力图 -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">时段热力图 <span class="block-hint">周几 × 小时，看你什么时候在用</span></div>
          </template>
          <VChart v-if="heatmapOption" :option="heatmapOption" autoresize class="chart" />
          <el-empty v-else description="暂无访问数据" :image-size="60" />
        </el-card>

        <!-- 2. 页面 Top -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">页面 Top <span class="block-hint">按总停留秒排序，不是按访问次数</span></div>
          </template>
          <VChart v-if="pagesOption" :option="pagesOption" autoresize class="chart" />
          <el-empty v-else description="暂无停留数据" :image-size="60" />
        </el-card>

        <!-- 3. 功能使用频次 -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">功能使用频次 <span class="block-hint">哪些动作真的在用</span></div>
          </template>
          <VChart v-if="eventsOption" :option="eventsOption" autoresize class="chart" />
          <el-empty v-else description="还没有手动埋点的动作事件" :image-size="60" />
        </el-card>

        <!-- 4. 曝光点击比 -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">曝光点击比 <span class="block-hint">CTR 低于 5% 的就是摆设</span></div>
          </template>
          <el-table v-if="ctr.length" :data="ctr" size="small" max-height="260">
            <el-table-column prop="target" label="目标" min-width="150" show-overflow-tooltip />
            <el-table-column prop="expose" label="曝光" width="70" align="right" />
            <el-table-column prop="click" label="点击" width="70" align="right" />
            <el-table-column label="CTR" width="90" align="right">
              <template #default="{ row }">
                <el-tag :type="row.ctr < 5 ? 'danger' : 'success'" size="small" effect="plain">
                  {{ row.ctr }}%
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-else description="还没有曝光/点击埋点" :image-size="60" />
        </el-card>

        <!-- 5. 决策数据消费 -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">决策数据消费 Top <span class="block-hint">你查得最多的股票</span></div>
          </template>
          <VChart v-if="codesOption" :option="codesOption" autoresize class="chart" />
          <el-empty v-else description="还没有股票详情访问记录" :image-size="60" />
        </el-card>

        <!-- 6. K 线周期偏好 -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">K 线周期偏好 <span class="block-hint">日线还是周线看得多</span></div>
          </template>
          <VChart v-if="periodOption" :option="periodOption" autoresize class="chart" />
          <el-empty v-else description="还没有周期切换记录" :image-size="60" />
        </el-card>

        <!-- 7. 复盘漏斗 -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">复盘漏斗 <span class="block-hint">哪一步掉得最狠</span></div>
          </template>
          <VChart v-if="funnelOption" :option="funnelOption" autoresize class="chart" />
          <el-empty v-else description="还没有复盘步骤记录" :image-size="60" />
        </el-card>

        <!-- 8. 慢接口 / 报错 -->
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="block-header">慢接口 / 报错 <span class="block-hint">哪里卡、哪里慢</span></div>
          </template>
          <el-tabs v-model="healthTab" class="health-tabs">
            <el-tab-pane :label="`慢接口 ${slow.length}`" name="slow">
              <el-table v-if="slow.length" :data="slow" size="small" max-height="220">
                <el-table-column prop="path" label="接口" min-width="180" show-overflow-tooltip />
                <el-table-column prop="count" label="次数" width="60" align="right" />
                <el-table-column prop="avgMs" label="平均ms" width="80" align="right" />
                <el-table-column prop="maxMs" label="最慢ms" width="80" align="right" />
              </el-table>
              <el-empty v-else description="没有超过 2 秒的接口" :image-size="50" />
            </el-tab-pane>
            <el-tab-pane :label="`报错 ${errors.length}`" name="error">
              <el-table v-if="errors.length" :data="errors" size="small" max-height="220">
                <el-table-column prop="message" label="错误" min-width="200" show-overflow-tooltip />
                <el-table-column prop="count" label="次数" width="60" align="right" />
                <el-table-column label="最近" width="130">
                  <template #default="{ row }">{{ formatTime(row.lastAt) }}</template>
                </el-table-column>
              </el-table>
              <el-empty v-else description="没有前端报错" :image-size="50" />
            </el-tab-pane>
          </el-tabs>
        </el-card>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { HeatmapChart, BarChart, PieChart, FunnelChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
  LegendComponent,
} from 'echarts/components'
import type { EChartsOption } from 'echarts'
import { parseBeijingTime } from '@/utils/dayjs'
import router from '@/router'
import { useAuthStore } from '@/stores/auth'
import { getAnalyticsSummary } from '@/api/analytics'
import type { AnalyticsSummary } from '@/api/analytics'

// keep-alive 按组件 name 做 include（settings/Layout.vue → tabsStore.cachedNames），
// 必须与路由 name 完全一致，否则切走再回来会重新加载
defineOptions({ name: 'SettingsAnalytics' })

use([
  CanvasRenderer,
  HeatmapChart,
  BarChart,
  PieChart,
  FunnelChart,
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
  LegendComponent,
])

const authStore = useAuthStore()

const days = ref(30)
const loading = ref(false)
const summary = ref<AnalyticsSummary | null>(null)
const errorMsg = ref('')
const healthTab = ref('slow')

/** 复盘步骤中文名 */
const STEP_LABEL: Record<string, string> = {
  'channel-confirm': '渠道确认',
  individual: '逐股复盘',
  watchlist: '自选检查',
  'channel-check': '渠道检查',
  submit: '提交',
}

/** K 线周期中文名 */
const PERIOD_LABEL: Record<string, string> = {
  day: '日线',
  week: '周线',
  month: '月线',
  '60': '60分钟',
  '30': '30分钟',
  '15': '15分钟',
  '5': '5分钟',
}

const scopeLabel = computed(() => (summary.value?.scope === 'all' ? '全部账号' : '仅自己'))

/**
 * 路径 → 中文页面名
 *
 * 直接读路由表的 meta.title，不另建映射表：
 * 以后改菜单名，这里的显示自动跟着变。
 * getRoutes() 里 alias 也会各返回一条（/analytics 与 /settings/analytics 同名），
 * 正好两个地址都能翻译。
 */
const PATH_TITLE = new Map<string, string>()
router.getRoutes().forEach((r) => {
  const title = r.meta?.title as string | undefined
  if (r.path && title) PATH_TITLE.set(r.path, title)
})

/** 页面显示名：上报带了标题就用，否则查路由表，都没有就显示原路径 */
function pageLabel(row: { page: string; title?: string }): string {
  if (row.title && row.title !== row.page) return row.title
  return PATH_TITLE.get(row.page) || row.page
}

const kpis = computed(() => {
  const k = summary.value?.kpi
  if (!k) {
    return [
      { label: '会话数', value: '-', hint: '一天来几次' },
      { label: '平均会话', value: '-', hint: '每次待多久' },
      { label: '有效停留', value: '-', hint: '已扣除切后台时间' },
      { label: '复盘完成', value: '-', hint: '完成次数' },
    ]
  }
  const mins = Math.round(k.totalActiveSec / 60)
  return [
    { label: '会话数', value: k.sessions, hint: `日均 ${(k.sessions / days.value).toFixed(1)} 次` },
    { label: '平均会话', value: `${Math.floor(k.avgSessionSec / 60)}分${k.avgSessionSec % 60}秒`, hint: '每次待多久' },
    { label: '有效停留', value: mins >= 60 ? `${(mins / 60).toFixed(1)} 小时` : `${mins} 分钟`, hint: '已扣除切后台时间' },
    { label: '复盘完成', value: k.reviewFinish, hint: '完成次数' },
  ]
})

const pages = computed(() => summary.value?.pages ?? [])
const events = computed(() => summary.value?.events ?? [])
const ctr = computed(() => summary.value?.ctr ?? [])
const funnel = computed(() => summary.value?.funnel ?? [])
const slow = computed(() => summary.value?.health?.slow ?? [])
const errors = computed(() => summary.value?.health?.errors ?? [])

/** 1. 热力图 */
const heatmapOption = computed<EChartsOption | null>(() => {
  const data = summary.value?.heatmap ?? []
  if (!data.length) return null
  const max = Math.max(...data.map((d) => d[2]), 1)
  return {
    tooltip: { position: 'top', formatter: (p: any) => `${['周一','周二','周三','周四','周五','周六','周日'][p.value[1]]} ${p.value[0]}点<br/>${p.value[2]} 个会话` },
    grid: { left: 46, right: 16, top: 10, bottom: 56 },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, h) => `${h}`),
      splitArea: { show: true },
      axisLabel: { color: '#909399', fontSize: 11 },
    },
    yAxis: {
      type: 'category',
      data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
      splitArea: { show: true },
      axisLabel: { color: '#909399', fontSize: 11 },
    },
    visualMap: {
      min: 0,
      max,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemHeight: 80,
      textStyle: { color: '#909399', fontSize: 10 },
      inRange: { color: ['#f2f7ff', '#1d4ed8'] },
    },
    series: [{ type: 'heatmap', data, label: { show: false } }],
  }
})

/** 2. 页面 Top（横向条，y 轴显示中文页面名） */
const pagesOption = computed<EChartsOption | null>(() => {
  const list = [...pages.value].slice(0, 10).reverse()
  if (!list.length) return null
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (p: any) => {
        const row = list[p[0].dataIndex]
        return `${pageLabel(row)}<br/>${row.page}<br/>总停留 ${p[0].value} 秒 · 访问 ${row.pv} 次`
      },
    },
    grid: { left: 8, right: 40, top: 10, bottom: 10, containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: '#909399', fontSize: 11 }, splitLine: { lineStyle: { color: '#f0f0f0' } } },
    yAxis: {
      type: 'category',
      data: list.map((p) => pageLabel(p)),
      axisLabel: { color: '#606266', fontSize: 11, width: 110, overflow: 'truncate' },
    },
    series: [{ type: 'bar', data: list.map((p) => p.totalSec), barMaxWidth: 14, itemStyle: { color: '#3b82f6', borderRadius: [0, 4, 4, 0] } }],
  }
})

/** 3. 功能频次 */
const eventsOption = computed<EChartsOption | null>(() => {
  const list = [...events.value].slice(0, 10).reverse()
  if (!list.length) return null
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 8, right: 40, top: 10, bottom: 10, containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: '#909399', fontSize: 11 }, splitLine: { lineStyle: { color: '#f0f0f0' } } },
    yAxis: { type: 'category', data: list.map((e) => e.event), axisLabel: { color: '#606266', fontSize: 11 } },
    series: [{ type: 'bar', data: list.map((e) => e.count), barMaxWidth: 14, itemStyle: { color: '#10b981', borderRadius: [0, 4, 4, 0] } }],
  }
})

/** 5. 股票消费 Top */
const codesOption = computed<EChartsOption | null>(() => {
  const list = [...(summary.value?.consumption?.codes ?? [])].slice(0, 10).reverse()
  if (!list.length) return null
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 8, right: 40, top: 10, bottom: 10, containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: '#909399', fontSize: 11 }, splitLine: { lineStyle: { color: '#f0f0f0' } } },
    yAxis: { type: 'category', data: list.map((c) => c.code), axisLabel: { color: '#606266', fontSize: 11 } },
    series: [{ type: 'bar', data: list.map((c) => c.count), barMaxWidth: 14, itemStyle: { color: '#f59e0b', borderRadius: [0, 4, 4, 0] } }],
  }
})

/** 6. K 线周期偏好 */
const periodOption = computed<EChartsOption | null>(() => {
  const list = summary.value?.consumption?.periods ?? []
  if (!list.length) return null
  return {
    tooltip: { trigger: 'item', formatter: '{b}: {c} 次 ({d}%)' },
    legend: { bottom: 0, textStyle: { color: '#909399', fontSize: 11 } },
    series: [{
      type: 'pie',
      radius: ['42%', '68%'],
      center: ['50%', '44%'],
      label: { color: '#606266', fontSize: 11 },
      data: list.map((p) => ({ name: PERIOD_LABEL[p.period] ?? p.period, value: p.count })),
    }],
  }
})

/** 7. 复盘漏斗 */
const funnelOption = computed<EChartsOption | null>(() => {
  const list = funnel.value
  if (!list.length) return null
  return {
    tooltip: { trigger: 'item', formatter: '{b}: {c} 个会话' },
    series: [{
      type: 'funnel',
      left: '12%',
      right: '12%',
      top: 10,
      bottom: 10,
      minSize: '18%',
      sort: 'none',
      label: { color: '#606266', fontSize: 11, formatter: (p: any) => `${p.name} ${p.value}` },
      itemStyle: { borderColor: '#fff', borderWidth: 1 },
      data: list.map((f, i) => ({
        name: STEP_LABEL[f.step] ?? f.step,
        value: f.sessions,
        itemStyle: { color: ['#1d4ed8', '#3b82f6', '#60a5fa', '#93c5fd', '#c7d2fe'][i % 5] },
      })),
    }],
  }
})

function formatTime(iso: string) {
  return iso ? parseBeijingTime(iso).format('MM-DD HH:mm') : '-'
}

async function load() {
  if (!authStore.canViewAnalytics) return
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await getAnalyticsSummary({ days: days.value })
    summary.value = res.data
  } catch (error: any) {
    summary.value = null
    errorMsg.value =
      error?.response?.status === 403
        ? '无权限查看使用分析（403）'
        : '加载使用分析数据失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (authStore.canViewAnalytics) void load()
})
</script>

<style scoped>
.analytics-page {
  padding: 16px;
  height: 100%;
  overflow-y: auto;
}

.analytics-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.analytics-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.analytics-sub {
  margin-left: 8px;
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-placeholder);
}

.analytics-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.analytics-alert {
  margin-bottom: 12px;
}

.analytics-kpi {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.kpi-card {
  border-radius: 8px;
}

.kpi-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.kpi-value {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}

.kpi-hint {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.analytics-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.block-card {
  border-radius: 8px;
}

.block-header {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
}

.block-hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.chart {
  height: 260px;
  width: 100%;
}

.health-tabs {
  margin-top: -8px;
}

@media (max-width: 1200px) {
  .analytics-kpi,
  .analytics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
