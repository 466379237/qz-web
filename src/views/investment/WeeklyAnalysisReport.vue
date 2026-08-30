<!--
 * 周分析报告 — 固定 HTML 模板渲染
 * 由后端「周分析」AI 模式输出的固定 JSON（WeeklyAnalysisReportData）驱动，
 * 缺失字段统一显示「暂无法确认」，保证每次展示结构统一。
-->
<template>
  <div class="weekly-report">
    <!-- ① 决策摘要 -->
    <section v-if="report.decisionSummary" class="weekly-report__section">
      <h3 class="weekly-report__title">① 决策摘要</h3>
      <div class="summary-grid">
        <div class="summary-item">
          <div class="summary-item__label">下周方向</div>
          <span :class="['direction-badge', directionClass(summary.direction)]">
            {{ ua(summary.direction) }}
          </span>
        </div>
        <div class="summary-item">
          <div class="summary-item__label">风险等级</div>
          <span :class="['risk-badge', riskClass(summary.riskLevel)]">{{ ua(summary.riskLevel) }}</span>
        </div>
        <div class="summary-item">
          <div class="summary-item__label">建议仓位</div>
          <span class="summary-item__value">{{ ua(summary.suggestedPosition) }}</span>
        </div>
        <div class="summary-item">
          <div class="summary-item__label">核心区间</div>
          <span class="summary-item__value">{{ ua(summary.coreRange) }}</span>
        </div>
        <div class="summary-item">
          <div class="summary-item__label">领涨方向</div>
          <span class="summary-item__value">{{ ua(summary.leadingSector) }}</span>
        </div>
        <div class="summary-item">
          <div class="summary-item__label">回避方向</div>
          <span class="summary-item__value">{{ ua(summary.avoidSector) }}</span>
        </div>
      </div>
    </section>

    <!-- ② 五维数据速览 -->
    <section v-if="fiveDimItems.length" class="weekly-report__section">
      <h3 class="weekly-report__title">② 五维数据速览</h3>
      <div class="dim-grid">
        <div v-for="item in fiveDimItems" :key="item.key" class="dim-card">
          <div class="dim-card__label">{{ item.label }}</div>
          <div class="dim-card__value">{{ ua(item.value) }}</div>
        </div>
      </div>
    </section>

    <!-- ③ 市场多空辩论 -->
    <section v-if="report.bullBearDebate" class="weekly-report__section">
      <h3 class="weekly-report__title">③ 市场多空辩论</h3>
      <div class="debate-grid">
        <div class="debate-col debate-col--bull">
          <div class="debate-col__title">🟢 多头理由</div>
          <ul v-if="bullList.length" class="debate-col__list">
            <li v-for="(reason, idx) in bullList" :key="idx">{{ reason }}</li>
          </ul>
          <p v-else class="debate-col__empty">暂无数据</p>
        </div>
        <div class="debate-col debate-col--bear">
          <div class="debate-col__title">🔴 空头理由</div>
          <ul v-if="bearList.length" class="debate-col__list">
            <li v-for="(reason, idx) in bearList" :key="idx">{{ reason }}</li>
          </ul>
          <p v-else class="debate-col__empty">暂无数据</p>
        </div>
      </div>
      <div v-if="debateVerdict" class="verdict">
        <span class="verdict__label">研究主管判决</span>
        <span class="verdict__text">{{ debateVerdict }}</span>
      </div>
    </section>

    <!-- ④ 风险评估 -->
    <section v-if="report.riskAssessment" class="weekly-report__section">
      <h3 class="weekly-report__title">④ 风险评估</h3>
      <div class="dim-grid">
        <div v-if="riskItems.length" v-for="item in riskItems" :key="item.key" class="dim-card">
          <div class="dim-card__label">{{ item.label }}</div>
          <div class="dim-card__value">{{ ua(item.value) }}</div>
        </div>
      </div>
      <div v-if="riskVerdict" class="verdict">
        <span class="verdict__label">风险主管裁决</span>
        <span class="verdict__text">{{ riskVerdict }}</span>
      </div>
    </section>

    <!-- ⑤ 个股深度分析 -->
    <section v-if="report.stockAnalysis" class="weekly-report__section">
      <h3 class="weekly-report__title">⑤ 个股深度分析</h3>
      <div v-if="report.stockAnalysis.length" class="table-wrap">
        <table class="report-table">
          <thead>
            <tr>
              <th>代码</th>
              <th>名称</th>
              <th>标签</th>
              <th>优先级</th>
              <th>周涨幅</th>
              <th>技术面</th>
              <th>资金面</th>
              <th>催化事件</th>
              <th>多空判断</th>
              <th>操作建议</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in report.stockAnalysis" :key="row.code || idx">
              <td>{{ ua(row.code) }}</td>
              <td class="cell-strong">{{ ua(row.name) }}</td>
              <td>{{ ua(row.tags) }}</td>
              <td>{{ ua(row.priority) }}</td>
              <td>{{ ua(row.weeklyChange) }}</td>
              <td>{{ ua(row.trend) }}</td>
              <td>{{ ua(row.capital) }}</td>
              <td>{{ ua(row.catalyst) }}</td>
              <td>{{ ua(row.judgment) }}</td>
              <td>{{ ua(row.suggestion) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="empty-tip">暂无数据</p>
    </section>

    <!-- ⑥ 个股综合评分 -->
    <section v-if="report.stockScores" class="weekly-report__section">
      <h3 class="weekly-report__title">⑥ 个股综合评分（合格线 6.0）</h3>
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

    <!-- ⑦ 下周操作策略 -->
    <section v-if="report.nextWeekStrategy" class="weekly-report__section">
      <h3 class="weekly-report__title">⑦ 下周操作策略</h3>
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
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { WeeklyAnalysisReportData } from '@/api/hotspot'

defineOptions({ name: 'WeeklyAnalysisReport' })

const props = defineProps<{
  report: WeeklyAnalysisReportData
}>()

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

/** 方向徽章：看多红 / 看空绿 / 震荡黄（遵循 A 股红涨绿跌习惯） */
function directionClass(dir?: string): string {
  const d = String(dir || '').trim()
  if (d.includes('看多') || d.includes('多')) return 'direction--up'
  if (d.includes('看空') || d.includes('空')) return 'direction--down'
  if (d.includes('震荡')) return 'direction--flat'
  return ''
}

/** 风险等级徽章：高红 / 中黄 / 低绿 */
function riskClass(level?: string): string {
  const l = String(level || '').trim()
  if (l.includes('高')) return 'risk--high'
  if (l.includes('低')) return 'risk--low'
  if (l.includes('中')) return 'risk--mid'
  return ''
}

/** 评分颜色：≥ 合格线 6.0 红（强），< 6.0 绿（弱） */
function scoreClass(total?: number): string {
  if (total == null || Number.isNaN(Number(total))) return ''
  return Number(total) >= 6 ? 'score--up' : 'score--down'
}

/** 过滤空字符串的列表项 */
function listText(list?: string[] | null): string[] {
  if (!Array.isArray(list)) return []
  return list.map((x) => String(x).trim()).filter(Boolean)
}

const summary = computed(() => props.report.decisionSummary ?? {})
const debateVerdict = computed(() => props.report.bullBearDebate?.verdict ?? '')
const bullList = computed(() => listText(props.report.bullBearDebate?.bullReasons))
const bearList = computed(() => listText(props.report.bullBearDebate?.bearReasons))
const riskVerdict = computed(() => props.report.riskAssessment?.verdict ?? '')
const strategy = computed(() => props.report.nextWeekStrategy ?? {})
const observationList = computed(() => listText(props.report.nextWeekStrategy?.keyObservations))

/** 五维数据速览 4 个字段卡片 */
const fiveDimItems = computed(() => {
  const d = props.report.fiveDimensions
  if (!d) return []
  return [
    { key: 'marketOverview', label: '市场概览', value: d.marketOverview },
    { key: 'weeklyTech', label: '周线技术', value: d.weeklyTech },
    { key: 'policyNews', label: '政策与事件', value: d.policyNews },
    { key: 'capitalSentiment', label: '资金情绪', value: d.capitalSentiment },
  ]
})

/** 风险评估三方卡片 */
const riskItems = computed(() => {
  const r = props.report.riskAssessment
  if (!r) return []
  return [
    { key: 'aggressive', label: '🔥 激进派', value: r.aggressive },
    { key: 'conservative', label: '🛡️ 保守派', value: r.conservative },
    { key: 'neutral', label: '⚖️ 中性派', value: r.neutral },
  ]
})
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

/* 方向 / 风险徽章 */
.direction-badge,
.risk-badge {
  display: inline-block;
  padding: 1px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
}

.direction--up,
.risk--high {
  background: var(--rise);
}

.direction--down,
.risk--low {
  background: var(--fall);
}

.direction--flat,
.risk--mid {
  background: #f59e0b;
}

/* 五维 / 风险卡片 */
.dim-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
}

.dim-card {
  padding: 8px 10px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

.dim-card__label {
  margin-bottom: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 多空辩论两栏 */
.debate-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.debate-col {
  padding: 8px 10px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

.debate-col__title {
  margin-bottom: 4px;
  font-weight: 600;
}

.debate-col--bull .debate-col__title {
  color: var(--rise);
}

.debate-col--bear .debate-col__title {
  color: var(--fall);
}

.debate-col__list,
.strategy-block__list {
  margin: 0;
  padding-left: 10px;
}

.debate-col__list li + li,
.strategy-block__list li + li {
  margin-top: 2px;
}

.debate-col__empty {
  margin: 0;
  color: var(--el-text-color-secondary);
}

/* 裁决条 */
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

/* 下周策略观察点 */
.strategy-block {
  margin-top: 10px;
}

.strategy-block__label {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 免责声明 */
.weekly-report__disclaimer {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

@media (max-width: 960px) {
  .debate-grid {
    grid-template-columns: 1fr;
  }
}
</style>
