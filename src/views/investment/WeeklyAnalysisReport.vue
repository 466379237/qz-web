<!--
 * 统一周期复盘报告 — 固定 HTML 模板渲染（周/月由 report.period 驱动）
 * 由后端「周期复盘」智能体输出的固定 JSON（WeeklyAnalysisReportData）驱动，
 * 融合六区块：①决策摘要 ②热点板块/题材 ③自选池个股统计 ④未来事件与跟踪方向 ⑤个股综合评分 ⑥操作策略
 * 缺失字段统一显示「暂无法确认」，保证每次展示结构统一。
-->
<template>
  <div class="weekly-report">
    <!-- ① 决策摘要（抽离为独立组件，与首页复盘卡片共用） -->
    <WeeklyDecisionSummary :report="report" />

    <!-- ② 热点板块/题材 -->
    <section v-if="report.hotspotSectors" class="weekly-report__section">
      <h3 class="weekly-report__title">② 热点板块/题材</h3>
      <p v-if="periodRangeText" class="weekly-report__range">回顾窗口：{{ periodRangeText }}</p>
      <p class="weekly-report__text">{{ ua(hotspotSectors.overview) }}</p>
      <div v-if="topSectors.length" class="table-wrap">
        <table class="report-table">
          <thead>
            <tr>
              <th>板块</th>
              <th>代码</th>
              <th>区间涨跌</th>
              <th>题材</th>
              <th>逻辑</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in topSectors" :key="row.code || row.name || idx">
              <td class="cell-strong">{{ ua(row.name) }}</td>
              <td>{{ ua(row.code) }}</td>
              <td :class="pctClass(row.changePct)">{{ ua(row.changePct) }}</td>
              <td>{{ ua(row.theme) }}</td>
              <td>{{ ua(row.logic) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="empty-tip">暂无数据</p>
      <div v-if="hotspotSectors.rotation" class="verdict">
        <span class="verdict__label">板块轮动</span>
        <span class="verdict__text">{{ hotspotSectors.rotation }}</span>
      </div>
    </section>

    <!-- ③ 自选池个股统计 -->
    <section v-if="report.watchlistStats" class="weekly-report__section">
      <h3 class="weekly-report__title">③ 自选池个股统计</h3>
      <p class="weekly-report__text">{{ ua(watchlistStats.summary) }}</p>
      <div v-if="watchlistStocks.length" class="table-wrap">
        <table class="report-table">
          <thead>
            <tr>
              <th>名称</th>
              <th>代码</th>
              <th>区间收益</th>
              <th>波动率</th>
              <th>最大回撤</th>
              <th>相对大盘</th>
              <th>点评</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in watchlistStocks" :key="row.code || idx">
              <td class="cell-strong">{{ ua(row.name) }}</td>
              <td>{{ ua(row.code) }}</td>
              <td :class="pctClass(row.periodReturn)">{{ ua(row.periodReturn) }}</td>
              <td>{{ ua(row.volatility) }}</td>
              <td>{{ ua(row.maxDrawdown) }}</td>
              <td :class="pctClass(row.vsMarket)">{{ ua(row.vsMarket) }}</td>
              <td>{{ ua(row.comment) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="empty-tip">暂无数据</p>
      <div v-if="watchlistStats.comparison" class="verdict">
        <span class="verdict__label">对比结论</span>
        <span class="verdict__text">{{ watchlistStats.comparison }}</span>
      </div>
    </section>

    <!-- ④ 未来事件与跟踪方向 -->
    <section v-if="report.forwardEvents" class="weekly-report__section">
      <h3 class="weekly-report__title">④ 未来事件与跟踪方向</h3>
      <!-- 日历/备忘录未记录的候选事件：打开补齐弹窗逐条/批量写入 -->
      <el-button
        v-if="pendingSuggestedRef.length"
        type="warning"
        plain
        size="small"
        class="weekly-report__supplement-btn"
        @click="supplementVisibleRef = true"
      >
        发现 {{ pendingSuggestedRef.length }} 个日历/备忘录未记录的事件，点击补充
      </el-button>
      <el-timeline v-if="eventList.length" class="weekly-report__timeline">
        <el-timeline-item
          v-for="(ev, idx) in eventList"
          :key="`${ev.date || ''}-${ev.title || ''}-${idx}`"
          :timestamp="ua(ev.date)"
          placement="top"
        >
          <div class="event-item__head">
            <span class="event-item__title">{{ ua(ev.title) }}</span>
            <el-tag v-if="ev.type" size="small">{{ ev.type }}</el-tag>
          </div>
          <p class="event-item__impact">{{ ua(ev.impact) }}</p>
          <div v-if="ev.sources && ev.sources.length" class="event-item__sources">
            <el-tag v-for="(src, sIdx) in ev.sources" :key="sIdx" size="small" type="info">
              {{ src }}
            </el-tag>
          </div>
        </el-timeline-item>
      </el-timeline>
      <p v-else class="empty-tip">暂无数据</p>
      <div v-if="forwardEvents.trackingDirection" class="verdict">
        <span class="verdict__label">跟踪方向</span>
        <span class="verdict__text">{{ forwardEvents.trackingDirection }}</span>
      </div>
      <div v-if="focusTargets.length" class="strategy-block">
        <div class="strategy-block__label">重点关注标的</div>
        <ul class="strategy-block__list">
          <li v-for="(t, idx) in focusTargets" :key="t.code || idx">{{ focusText(t) }}</li>
        </ul>
      </div>
    </section>

    <!-- ⑤ 个股综合评分 -->
    <section v-if="report.stockScores" class="weekly-report__section">
      <h3 class="weekly-report__title">⑤ 个股综合评分（合格线 6.0）</h3>
      <div v-if="report.stockScores.length" class="table-wrap">
        <table class="report-table">
          <thead>
            <tr>
              <th>代码</th>
              <th>名称</th>
              <th>趋势(25%)</th>
              <th>估值(20%)</th>
              <th>资金(20%)</th>
              <th>催化(15%)</th>
              <th>风险(20%)</th>
              <th>总分</th>
              <th>评级</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in report.stockScores" :key="row.code || idx">
              <td>{{ ua(row.code) }}</td>
              <td class="cell-strong">{{ ua(row.name) }}</td>
              <td>{{ numText(row.trend) }}</td>
              <td>{{ numText(row.valuation) }}</td>
              <td>{{ numText(row.capital) }}</td>
              <td>{{ numText(row.catalyst) }}</td>
              <td>{{ numText(row.risk) }}</td>
              <td :class="['score-text', scoreClass(row.total)]">{{ numText(row.total, 2) }}</td>
              <td>{{ ua(row.rating) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="empty-tip">暂无数据</p>
    </section>

    <!-- ⑥ 操作策略（周期文案随 report.period 自适应：下周/下月） -->
    <section v-if="report.nextPeriodStrategy" class="weekly-report__section">
      <h3 class="weekly-report__title">⑥ {{ nextPeriodLabel }}操作策略</h3>
      <div class="summary-grid">
        <div class="summary-item">
          <div class="summary-item__label">持仓比例</div>
          <span class="summary-item__value">{{ ua(strategy.positionRatio) }}</span>
        </div>
        <div class="summary-item">
          <div class="summary-item__label">进攻方向</div>
          <span class="summary-item__value">{{ ua(strategy.attackDirection) }}</span>
        </div>
        <div class="summary-item">
          <div class="summary-item__label">防御方向</div>
          <span class="summary-item__value">{{ ua(strategy.defenseDirection) }}</span>
        </div>
      </div>
      <div v-if="observationList.length" class="strategy-block">
        <div class="strategy-block__label">关键观察点</div>
        <ul class="strategy-block__list">
          <li v-for="(obs, idx) in observationList" :key="idx">{{ obs }}</li>
        </ul>
      </div>
    </section>

    <p class="weekly-report__disclaimer">⚠️ 本报告由 AI 基于公开信息和实时数据整理，仅供参考，不构成投资建议。</p>

    <!-- 事件补齐弹窗：添加成功后逐条移除候选并向父级抛出 events-added（可选刷新） -->
    <ReviewEventSupplementDialog
      v-model="supplementVisibleRef"
      :suggested-events="pendingSuggestedRef"
      :period="report.period || 'week'"
      @added="handleEventAdded"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { WeeklyAnalysisReportData } from '@/api/hotspot'
import WeeklyDecisionSummary from './WeeklyDecisionSummary.vue'
import ReviewEventSupplementDialog from '@/components/reviews/ReviewEventSupplementDialog.vue'

defineOptions({ name: 'WeeklyAnalysisReport' })

const props = defineProps<{
  report: WeeklyAnalysisReportData
}>()

const emit = defineEmits<{
  /** 补齐弹窗添加成功：父级可选刷新数据 */
  (e: 'events-added'): void
}>()

/** 候选事件（与服务端注入的 forwardEvents.suggestedEvents 元素一致） */
type SuggestedEvent = NonNullable<
  NonNullable<WeeklyAnalysisReportData['forwardEvents']>['suggestedEvents']
>[number]

/** 空值兜底：统一显示「暂无法确认」 */
function ua(value: string | number | null | undefined): string {
  if (value == null) return '暂无法确认'
  const s = String(value).trim()
  return s || '暂无法确认'
}

/** 数字格式化（评分表用），空值显示「暂无法确认」 */
function numText(value?: number, digits = 1): string {
  if (value == null || Number.isNaN(Number(value))) return '暂无法确认'
  return Number(value).toFixed(digits)
}

/** 评分颜色：≥ 合格线 6.0 红（强），< 6.0 绿（弱） */
function scoreClass(total?: number): string {
  if (total == null || Number.isNaN(Number(total))) return ''
  return Number(total) >= 6 ? 'score--up' : 'score--down'
}

/** 涨跌幅着色：解析文本首个数字，正红负绿（A 股红涨绿跌习惯），非数字不着色 */
function pctClass(text?: string): string {
  const num = parseFloat(String(text ?? ''))
  if (Number.isNaN(num) || num === 0) return ''
  return num > 0 ? 'score--up' : 'score--down'
}

/** 过滤空字符串的列表项 */
function listText(list?: string[] | null): string[] {
  if (!Array.isArray(list)) return []
  return list.map((x) => String(x).trim()).filter(Boolean)
}

/** 重点标的文案：名称(代码)：理由 */
function focusText(t: { code?: string; name?: string; reason?: string }): string {
  const label = t.code ? `${ua(t.name)}（${t.code}）` : ua(t.name)
  return `${label}：${ua(t.reason)}`
}

const hotspotSectors = computed(() => props.report.hotspotSectors ?? {})
const topSectors = computed(() => hotspotSectors.value.topSectors ?? [])
const watchlistStats = computed(() => props.report.watchlistStats ?? {})
const watchlistStocks = computed(() => watchlistStats.value.stocks ?? [])
const forwardEvents = computed(() => props.report.forwardEvents ?? {})
const eventList = computed(() => forwardEvents.value.events ?? [])
const focusTargets = computed(() => forwardEvents.value.focusTargets ?? [])
const strategy = computed(() => props.report.nextPeriodStrategy ?? {})
const observationList = computed(() => listText(props.report.nextPeriodStrategy?.keyObservations))

/** 周期文案：week→下周，month→下月 */
const nextPeriodLabel = computed(() => (props.report.period === 'month' ? '下月' : '下周'))

/** 回顾窗口起止（缺失端显示「暂无法确认」） */
const periodRangeText = computed(() => {
  const r = props.report.periodRange
  if (!r || (!r.start && !r.end)) return ''
  return `${ua(r.start)} ~ ${ua(r.end)}`
})

const supplementVisibleRef = ref(false)
/** 本地剩余候选事件：添加成功后逐条移除，按钮数量实时递减 */
const pendingSuggestedRef = ref<SuggestedEvent[]>([])

watch(
  () => props.report,
  (r) => {
    pendingSuggestedRef.value = [...(r.forwardEvents?.suggestedEvents ?? [])]
  },
  { immediate: true },
)

/** 弹窗添加成功：移除对应候选并通知父级（可选刷新） */
function handleEventAdded(ev: SuggestedEvent) {
  pendingSuggestedRef.value = pendingSuggestedRef.value.filter((e) => e !== ev)
  emit('events-added')
}
</script>

<style scoped>
.weekly-report {
  font-size: 13px;
  line-height: 1.7;
  word-break: break-word;
}

.weekly-report__section + .weekly-report__section {
  margin-top: 10px;
}

.weekly-report__title {
  margin: 0 0 10px;
  font-size: 14px;
  line-height: 1.4;
}

.weekly-report__range {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.weekly-report__text {
  margin: 0 0 8px;
}

.weekly-report__supplement-btn {
  margin-bottom: 10px;
}

.weekly-report__timeline {
  margin: 4px 0 0;
  padding-left: 2px;
}

/* 决策摘要 / 策略网格卡片 */
.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.summary-item {
  padding: 8px 10px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

.summary-item__label {
  margin-bottom: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.summary-item__value {
  font-weight: 600;
}

/* 未来事件时间线条目 */
.event-item__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.event-item__title {
  font-weight: 600;
}

.event-item__impact {
  margin: 2px 0 0;
}

.event-item__sources {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

/* 结论条（轮动/对比/跟踪方向） */
.verdict {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  padding: 8px 10px;
  background: var(--el-fill-color-dark);
  border-radius: 6px;
}

.verdict__label {
  flex-shrink: 0;
  font-weight: 600;
}

/* 表格 */
.table-wrap {
  overflow-x: auto;
}

.report-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.report-table th,
.report-table td {
  border: 1px solid var(--el-border-color);
  padding: 6px 8px;
  text-align: left;
  white-space: normal;
  vertical-align: top;
}

.report-table th {
  background: var(--el-fill-color-dark);
  font-weight: 600;
  white-space: nowrap;
}

.cell-strong {
  font-weight: 600;
}

.score--up {
  color: var(--rise);
  font-weight: 700;
}

.score--down {
  color: var(--fall);
  font-weight: 700;
}

.empty-tip {
  margin: 0;
  color: var(--el-text-color-secondary);
}

/* 策略观察点 / 重点标的 */
.strategy-block {
  margin-top: 10px;
}

.strategy-block__label {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.strategy-block__list {
  margin: 0;
  padding-left: 10px;
}

.strategy-block__list li + li {
  margin-top: 2px;
}

/* 免责声明 */
.weekly-report__disclaimer {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>