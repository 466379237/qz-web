<!--
 * 复盘 / 股票测评共用的 AI 评估展示面板
 * 行情 → 标签 → 四角色 → 文案块 → 可选原始 JSON
-->
<template>
  <div v-if="hasContent" class="ai-assess-panel">
    <div v-if="title" class="ai-assess-panel__title">
      <el-icon><DataAnalysis /></el-icon>
      {{ title }}
    </div>

    <el-descriptions :column="2" border size="small" class="ai-assess-panel__desc">
      <el-descriptions-item label="证券代码">{{ stock.code || '-' }}</el-descriptions-item>
      <el-descriptions-item label="证券名称">{{ stock.name || '-' }}</el-descriptions-item>
      <el-descriptions-item label="收盘价">{{ formatPrice(stock.price) }}</el-descriptions-item>
      <el-descriptions-item label="涨跌幅">
        <span :class="changeClass(stock.changePct)">{{ formatChange(stock.changePct) }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="成交量">{{ stock.volume || '-' }}</el-descriptions-item>
      <el-descriptions-item label="放量/缩量">
        <el-tag v-if="stock.volumeChange" :type="volumeChangeTagType(stock.volumeChange)" size="small">
          {{ stock.volumeChange }}
        </el-tag>
        <span v-else>-</span>
      </el-descriptions-item>
      <el-descriptions-item label="行业/板块">{{ stock.industry || '-' }}</el-descriptions-item>
      <el-descriptions-item label="板块联动">
        <el-tag v-if="stock.sectorLinked" :type="sectorLinkedTagType(stock.sectorLinked)" size="small">
          {{ stock.sectorLinked }}
        </el-tag>
        <span v-else>-</span>
      </el-descriptions-item>
      <el-descriptions-item label="数据日期">{{ stock.dataDate || '-' }}</el-descriptions-item>
      <el-descriptions-item label="下跌企稳">
        <el-tag v-if="stock.priceStabilized" :type="stabilizedTagType(stock.priceStabilized)" size="small">
          {{ stock.priceStabilized }}
        </el-tag>
        <span v-else>-</span>
      </el-descriptions-item>
      <el-descriptions-item label="AI建议" :span="2">
        <el-tag v-if="stock.suggest" :type="suggestTagType(stock.suggest)" size="small">
          {{ stock.suggest }}
        </el-tag>
        <span v-else>-</span>
      </el-descriptions-item>
    </el-descriptions>

    <div v-if="roleViewItems.length" class="ai-assess-panel__roles">
      <div v-for="item in roleViewItems" :key="item.key" class="ai-assess-panel__block">
        <div class="ai-assess-panel__label">
          <el-tag size="small" :type="item.tagType" effect="plain">{{ item.label }}</el-tag>
        </div>
        <div class="ai-assess-panel__text">{{ item.text }}</div>
      </div>
    </div>

    <div v-if="displayAssessment" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">综合评估</div>
      <div class="ai-assess-panel__text">{{ displayAssessment }}</div>
    </div>
    <div v-if="stock.sectorAnalysis" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">板块分析</div>
      <div class="ai-assess-panel__text">{{ stock.sectorAnalysis }}</div>
    </div>
    <div v-if="stock.trendAnalysis" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">趋势分析</div>
      <div class="ai-assess-panel__text">{{ stock.trendAnalysis }}</div>
    </div>
    <div v-if="indicatorItems.length" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">股票指标分析</div>
      <div v-for="item in indicatorItems" :key="item.label" class="ai-assess-panel__indicator">
        <el-tag size="small" type="primary" effect="plain">{{ item.label }}</el-tag>
        <span class="ai-assess-panel__text">{{ item.text }}</span>
      </div>
    </div>
    <div v-if="stock.mainForceAnalysis" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">主力分析</div>
      <div class="ai-assess-panel__text">{{ stock.mainForceAnalysis }}</div>
    </div>
    <div v-if="displayAdvice" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">操作建议 / 理由</div>
      <div class="ai-assess-panel__text suggestion">{{ displayAdvice }}</div>
    </div>

    <el-collapse v-if="rawJson" class="ai-assess-panel__raw">
      <el-collapse-item title="查看 AI 原始回复" name="raw">
        <pre class="ai-assess-panel__pre">{{ rawJson }}</pre>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DataAnalysis } from '@element-plus/icons-vue'
import type { StockAiAssessmentStock } from '@/types/stockAi'

const props = withDefaults(defineProps<{
  stock: StockAiAssessmentStock
  title?: string
  rawJson?: string
}>(), {
  title: 'AI 评估',
  rawJson: '',
})

const ROLE_VIEW_META = [
  { key: 'long' as const, label: '多头', tagType: 'success' as const },
  { key: 'short' as const, label: '空头', tagType: 'danger' as const },
  { key: 'industry' as const, label: '行业', tagType: 'warning' as const },
  { key: 'volume' as const, label: '成交量', tagType: 'info' as const },
]

/** BOLL/MACD/KDJ/SKDJ 指标分析项（仅展示有值的项） */
const INDICATOR_META = [
  { key: 'boll' as const, label: 'BOLL' },
  { key: 'macd' as const, label: 'MACD' },
  { key: 'kdj' as const, label: 'KDJ' },
  { key: 'skdj' as const, label: 'SKDJ' },
]

const indicatorItems = computed(() => {
  const analysis = props.stock?.indicatorAnalysis
  if (!analysis || typeof analysis !== 'object') return []
  return INDICATOR_META
    .map((m) => ({ ...m, text: (analysis as any)[m.key] }))
    .filter((item) => !!item.text && String(item.text).trim())
})

const roleViewItems = computed(() => {
  const views = props.stock?.roleViews
  if (!views || typeof views !== 'object') return []
  return ROLE_VIEW_META
    .map((m) => ({ ...m, text: (views as any)[m.key] }))
    .filter((item) => !!item.text)
})

const displayAssessment = computed(() =>
  String(props.stock.assessment || props.stock.summary || '').trim(),
)

const displayAdvice = computed(() => {
  const advice = String(props.stock.advice || '').trim()
  const reason = String(props.stock.reason || '').trim()
  if (advice && reason && advice !== reason) return `${advice}\n${reason}`
  return advice || reason
})

const hasContent = computed(() => {
  const s = props.stock
  return !!(
    s.code || s.name || s.suggest || displayAssessment.value || displayAdvice.value
    || roleViewItems.value.length || indicatorItems.value.length
    || s.sectorAnalysis || s.trendAnalysis || s.mainForceAnalysis
    || props.rawJson
  )
})

function formatPrice(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  return Number(v).toFixed(2)
}

function formatChange(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  const n = Number(v)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}

function changeClass(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return ''
  const n = Number(v)
  if (n > 0) return 'up'
  if (n < 0) return 'down'
  return ''
}

function suggestTagType(suggest: string): 'success' | 'warning' | 'info' | 'danger' {
  if (suggest === '关注') return 'success'
  if (suggest === '观望') return 'warning'
  if (suggest === '不建议') return 'danger'
  return 'info'
}

function volumeChangeTagType(v: string): 'success' | 'warning' | 'info' | 'danger' {
  if (v === '放量') return 'warning'
  return 'info'
}

function sectorLinkedTagType(v: string): 'success' | 'warning' | 'info' | 'danger' {
  if (v === '是') return 'success'
  if (v === '弱联动') return 'warning'
  return 'info'
}

function stabilizedTagType(v: string): 'success' | 'warning' | 'info' | 'danger' {
  if (v === '是') return 'success'
  if (v === '否') return 'danger'
  return 'info'
}
</script>

<style scoped>
.ai-assess-panel {
  margin: 12px 0;
  padding: 12px 14px;
  background: var(--el-fill-color-lighter);
  border-radius: 8px;
  border: 1px solid var(--el-border-color-lighter);
}

.ai-assess-panel__title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}

.ai-assess-panel__desc {
  margin-bottom: 12px;
}

.ai-assess-panel__roles {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.ai-assess-panel__block {
  margin-bottom: 10px;
}

.ai-assess-panel__block:last-child {
  margin-bottom: 0;
}

.ai-assess-panel__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}

.ai-assess-panel__text {
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

/* 股票指标分析：标签 + 文本 单行布局 */
.ai-assess-panel__indicator {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 6px;
}

.ai-assess-panel__indicator:last-child {
  margin-bottom: 0;
}

.ai-assess-panel__text.suggestion {
  color: var(--el-color-primary);
}

.ai-assess-panel__raw {
  margin-top: 12px;
  border: none;
}

.ai-assess-panel__pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 280px;
  overflow: auto;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.5;
}

.up {
  color: var(--el-color-danger);
}

.down {
  color: var(--el-color-success);
}
</style>
