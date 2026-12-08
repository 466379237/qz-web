<script setup lang="ts">
/**
 * 主动ETF持仓面板（个人复盘第5环节）
 * 展示：汇总统计 / 跨ETF关联标的去重 / 按ETF明细（含新增删除）/ 行业分布
 * 数据由后端 review_active_etf_v1 采集，前端只做展示与重采触发
 */
import { computed, ref } from 'vue'
import type { ActiveEtfCheck } from '@/types'

const props = defineProps<{
  check: ActiveEtfCheck | null
  loading?: boolean
  running?: boolean
}>()

const emit = defineEmits<{
  'run-ai': []
  refresh: []
}>()

/** 面板内部页签：汇总 / 按ETF / 行业 */
const activeTab = ref('summary')

const status = computed(() => props.check?.status || 'PENDING')
const summary = computed(() => props.check?.summary || null)
const etfs = computed(() => props.check?.etfs || [])
const stocks = computed(() => props.check?.stocks || [])
const industries = computed(() => props.check?.industries || [])
const failures = computed(() => props.check?.failures || [])
const progress = computed(() => props.check?.progress || null)
/** 实时行情：code → { price, prevClose, changePct }，后端读取时附加、不落库 */
const quotes = computed(() => props.check?.quotes || {})
const quotesUpdatedAt = computed(() => props.check?.quotesUpdatedAt || '')

const isRunning = computed(() => props.running === true || status.value === 'RUNNING')
const isFailed = computed(() => status.value === 'FAILED')
const hasResult = computed(() => status.value === 'DONE' && (etfs.value.length > 0 || stocks.value.length > 0))
const isEmpty = computed(() => !props.loading && !isRunning && status.value === 'DONE' && etfs.value.length === 0)

/** 统计条数据 */
const statCards = computed(() => [
  { label: '主动ETF', value: summary.value?.etfCount ?? 0, unit: '只' },
  { label: '持仓标的（去重）', value: summary.value?.holdingsCount ?? 0, unit: '只' },
  { label: '新增', value: summary.value?.addedCount ?? 0, unit: '只' },
  { label: '删除', value: summary.value?.removedCount ?? 0, unit: '只' },
])

/** RUNNING 进度百分比：total 未知时按 0 展示（进度条为动态条纹） */
const progressPercent = computed(() => {
  const p = progress.value
  if (!p || !p.total) return 0
  return Math.min(100, Math.round((Number(p.done) / Number(p.total)) * 100))
})

function formatWeight(value: number | null | undefined) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return '-'
  return `${n.toFixed(2)}%`
}

/** 取某代码的实时行情（无则 null） */
function quoteOf(code: string | null | undefined) {
  if (!code) return null
  return quotes.value[code] || null
}

/** 行情涨跌幅文案：+1.23% / -0.45% / - */
function formatQuoteChange(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  const n = Number(value)
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`
}

/** 红涨绿跌：涨→up，跌→down，平盘不染色 */
function quoteClass(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return ''
  const n = Number(value)
  if (n > 0) return 'up'
  if (n < 0) return 'down'
  return ''
}

/** ETF 折叠标题上的行情文案（无行情时返回空串，不展示） */
function etfQuoteLabel(code: string) {
  const quote = quoteOf(code)
  if (!quote) return ''
  return `ETF 今日 ${formatQuoteChange(quote.changePct)}`
}

function changeTagType(changeType: string) {
  if (changeType === 'ADDED') return 'success'
  if (changeType === 'REMOVED') return 'danger'
  return 'info'
}

function changeLabel(changeType: string) {
  if (changeType === 'ADDED') return '新增'
  if (changeType === 'REMOVED') return '删除'
  return '保留'
}
</script>

<template>
  <div class="active-etf-panel" v-loading="loading">
    <div class="aep-header">
      <div class="aep-title-row">
        <span class="aep-title">主动ETF持仓</span>
        <el-tag v-if="isRunning" type="warning" size="small">采集中</el-tag>
        <el-tag v-else-if="isFailed" type="danger" size="small">生成失败</el-tag>
        <el-tag v-else-if="hasResult" type="primary" size="small">已生成</el-tag>
        <el-tag v-else type="info" size="small">待生成</el-tag>
        <span v-if="summary?.generatedAt" class="aep-updated">更新于 {{ new Date(summary.generatedAt).toLocaleString('zh-CN') }}</span>
        <span v-if="quotesUpdatedAt" class="aep-updated">行情更新于 {{ new Date(quotesUpdatedAt).toLocaleTimeString('zh-CN') }}</span>
      </div>
      <p class="aep-desc">
        自动识别股池中的主动ETF（无跟踪指数），采集全部披露持仓并与上一期快照对比新增/删除
      </p>
      <div class="aep-toolbar">
        <el-button size="small" :loading="loading" @click="emit('refresh')">刷新</el-button>
        <el-button
          type="primary"
          size="small"
          :loading="isRunning"
          :disabled="isRunning"
          @click="emit('run-ai')"
        >
          {{ hasResult || isFailed ? '重新采集' : '立即采集' }}
        </el-button>
      </div>
    </div>

    <!-- 采集中 -->
    <div v-if="isRunning" class="aep-running">
      <el-progress :percentage="progressPercent" :indeterminate="!progress?.total" :stroke-width="8" />
      <span class="aep-running-text">{{ progress?.message || '正在采集主动ETF持仓…' }}</span>
    </div>

    <!-- 失败 -->
    <el-alert
      v-else-if="isFailed"
      type="error"
      show-icon
      :closable="false"
      :title="check?.message || '主动ETF采集失败'"
      description="单个ETF失败不会影响其它ETF；可点击「重新采集」重试。"
    />

    <!-- 无主动ETF -->
    <el-empty v-else-if="isEmpty" description="股池中暂无主动ETF（无跟踪指数的ETF）" :image-size="64" />

    <!-- 结果 -->
    <template v-else-if="hasResult">
      <div class="aep-stats">
        <div v-for="card in statCards" :key="card.label" class="aep-stat">
          <span class="aep-stat-value">{{ card.value }}<em>{{ card.unit }}</em></span>
          <span class="aep-stat-label">{{ card.label }}</span>
        </div>
      </div>

      <el-alert
        v-if="failures.length"
        class="aep-failures"
        type="warning"
        show-icon
        :closable="false"
        :title="`${failures.length} 只ETF采集失败（已跳过，不影响其它结果）`"
      >
        <div v-for="f in failures" :key="f.etfCode" class="aep-failure-line">
          {{ f.etfName }}（{{ f.etfCode }}）：{{ f.message }}
        </div>
      </el-alert>

      <el-tabs v-model="activeTab" class="aep-tabs">
        <el-tab-pane label="汇总" name="summary">
          <el-table :data="stocks" size="small" max-height="420" empty-text="暂无关联标的">
            <el-table-column prop="stockCode" label="代码" width="90" />
            <el-table-column prop="stockName" label="名称" min-width="110" show-overflow-tooltip />
            <el-table-column prop="industry" label="行业" width="110" show-overflow-tooltip>
              <template #default="{ row }">{{ row.industry || '-' }}</template>
            </el-table-column>
            <el-table-column label="被持有" width="90" align="center">
              <template #default="{ row }">{{ row.etfCount }} 只</template>
            </el-table-column>
            <el-table-column label="合计权重" width="100" align="right">
              <template #default="{ row }">{{ formatWeight(row.totalWeight) }}</template>
            </el-table-column>
            <el-table-column label="今日涨跌" width="90" align="right">
              <template #default="{ row }">
                <span :class="['aep-quote', quoteClass(quoteOf(row.stockCode)?.changePct)]">
                  {{ formatQuoteChange(quoteOf(row.stockCode)?.changePct) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="变动" width="80" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="changeTagType(row.changeType)">{{ changeLabel(row.changeType) }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="按ETF" name="etf">
          <el-collapse>
            <el-collapse-item v-for="etf in etfs" :key="etf.etfCode" :name="etf.etfCode">
              <template #title>
                <span class="aep-etf-title">
                  {{ etf.etfName }}（{{ etf.etfCode }}）
                  <el-tag size="small" type="info">持仓 {{ etf.holdingCount }}</el-tag>
                  <el-tag v-if="etf.source === 'mobile-top10'" size="small" type="warning">前十大</el-tag>
                  <el-tag v-else size="small" type="success">全部披露</el-tag>
                  <el-tag v-if="etf.baseline" size="small" type="info">首次采集·无对比</el-tag>
                  <span
                    v-if="quoteOf(etf.etfCode)"
                    :class="['aep-quote', quoteClass(quoteOf(etf.etfCode)?.changePct)]"
                  >
                    {{ etfQuoteLabel(etf.etfCode) }}
                  </span>
                  <span class="aep-etf-meta">
                    披露期 {{ etf.reportDate }} · 新增 {{ etf.added.length }} / 删除 {{ etf.removed.length }}
                  </span>
                </span>
              </template>
              <el-table :data="etf.holdings" size="small" max-height="320">
                <el-table-column prop="stockCode" label="代码" width="90" />
                <el-table-column prop="stockName" label="名称" min-width="110" show-overflow-tooltip />
                <el-table-column label="权重" width="90" align="right">
                  <template #default="{ row }">{{ formatWeight(row.weight) }}</template>
                </el-table-column>
                <el-table-column label="行业" width="110" show-overflow-tooltip>
                  <template #default="{ row }">{{ row.industry || '-' }}</template>
                </el-table-column>
                <el-table-column label="今日涨跌" width="90" align="right">
                  <template #default="{ row }">
                    <span :class="['aep-quote', quoteClass(quoteOf(row.stockCode)?.changePct)]">
                      {{ formatQuoteChange(quoteOf(row.stockCode)?.changePct) }}
                    </span>
                  </template>
                </el-table-column>
                <el-table-column label="较上期" width="90" align="center">
                  <template #default="{ row }">
                    <span v-if="row.changePct == null">-</span>
                    <span v-else>{{ Number(row.changePct) > 0 ? '+' : '' }}{{ Number(row.changePct).toFixed(2) }}%</span>
                  </template>
                </el-table-column>
              </el-table>
              <div v-if="etf.added.length || etf.removed.length" class="aep-etf-changes">
                <div v-if="etf.added.length" class="aep-change-line">
                  <span class="aep-change-label is-add">新增</span>
                  {{ etf.added.map((h) => h.stockName).join('、') }}
                </div>
                <div v-if="etf.removed.length" class="aep-change-line">
                  <span class="aep-change-label is-remove">删除</span>
                  {{ etf.removed.map((h) => h.stockName).join('、') }}
                </div>
              </div>
            </el-collapse-item>
          </el-collapse>
        </el-tab-pane>

        <el-tab-pane label="行业分布" name="industry">
          <el-table :data="industries" size="small" max-height="420" empty-text="暂无行业数据">
            <el-table-column prop="industry" label="行业" min-width="140" show-overflow-tooltip />
            <el-table-column label="合计权重" width="110" align="right">
              <template #default="{ row }">{{ formatWeight(row.weight) }}</template>
            </el-table-column>
            <el-table-column label="涉及ETF" width="100" align="center">
              <template #default="{ row }">{{ row.etfCount }} 只</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </template>
  </div>
</template>

<style scoped>
.active-etf-panel {
  padding: var(--space-section, 12px);
  background: var(--bg-card, #fff);
  border: 1px solid var(--border-light, #ebeef5);
  border-radius: var(--radius, 8px);
}

.aep-header {
  margin-bottom: 8px;
}

.aep-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.aep-title {
  font-size: 15px;
  font-weight: 600;
}

.aep-updated {
  font-size: 12px;
  color: var(--text-tertiary, #909399);
}

/* 实时涨跌：红涨绿跌（与渠道商检查面板同口径） */
.aep-quote.up {
  color: var(--rise);
}

.aep-quote.down {
  color: var(--fall);
}

.aep-desc {
  margin: 4px 0 8px;
  font-size: 12px;
  color: var(--text-secondary, #606266);
}

.aep-toolbar {
  display: flex;
  gap: 8px;
}

.aep-running {
  padding: 16px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aep-running-text {
  font-size: 12px;
  color: var(--text-secondary, #606266);
}

.aep-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 8px;
}

.aep-stat {
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 6px;
}

.aep-stat-value {
  font-size: 20px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.aep-stat-value em {
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
  margin-left: 2px;
  color: var(--text-tertiary, #909399);
}

.aep-stat-label {
  font-size: 12px;
  color: var(--text-secondary, #606266);
}

.aep-failures {
  margin-bottom: 8px;
}

.aep-failure-line {
  font-size: 12px;
  line-height: 1.6;
}

.aep-tabs {
  margin-top: 4px;
}

.aep-etf-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-weight: 500;
}

.aep-etf-meta {
  font-size: 12px;
  font-weight: 400;
  color: var(--text-tertiary, #909399);
}

.aep-etf-changes {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.7;
}

.aep-change-line {
  color: var(--text-secondary, #606266);
}

.aep-change-label {
  display: inline-block;
  padding: 0 6px;
  margin-right: 6px;
  border-radius: 4px;
  font-size: 12px;
}

.aep-change-label.is-add {
  color: #67c23a;
  background: rgba(103, 194, 58, 0.12);
}

.aep-change-label.is-remove {
  color: #f56c6c;
  background: rgba(245, 108, 108, 0.12);
}

@media (max-width: 768px) {
  .aep-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
