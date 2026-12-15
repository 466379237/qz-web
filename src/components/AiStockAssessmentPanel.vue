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
      <el-descriptions-item label="股票代码">{{ stock.code || '-' }}</el-descriptions-item>
      <el-descriptions-item label="股票名称">{{ stock.name || '-' }}</el-descriptions-item>
      <el-descriptions-item label="收盘价">{{ formatPrice(stock.price) }}</el-descriptions-item>
      <el-descriptions-item label="涨跌幅">
        <span :class="changeClass(stock.changePct)">{{ formatChange(stock.changePct) }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="成交量">{{ stock.volume || '-' }}</el-descriptions-item>
      <el-descriptions-item label="股东户数">
        <template #label>
          股东户数<el-text v-if="stock.holderDataDate" type="info" size="small" class="ai-assess-panel__sub">
            截至{{ stock.holderDataDate }}
          </el-text>
        </template>
        <span>{{ formatHolderNum(stock.holderNum) }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="股东户数环比">
        <span
          v-if="stock.holderNumRatio != null"
          :class="holderRatioClass(stock.holderNumRatio)"
        >
          {{ formatHolderRatio(stock.holderNumRatio) }}
        </span>
        <span v-else>-</span>
      </el-descriptions-item>
      <el-descriptions-item label="融资余额">
        <template #label>
          融资余额<el-text v-if="stock.marginDataDate" type="info" size="small" class="ai-assess-panel__sub">
            截至{{ stock.marginDataDate }}
          </el-text>
        </template>
        <span>{{ formatAmount(stock.marginBalance) }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="融资余额环比">
        <span
          v-if="stock.marginBalanceChangePct != null"
          :class="marginRatioClass(stock.marginBalanceChangePct)"
        >
          {{ formatPercent(stock.marginBalanceChangePct) }}
        </span>
        <span v-else>-</span>
      </el-descriptions-item>
      <el-descriptions-item label="融资买入额">
        <span>{{ formatAmount(stock.marginBuy) }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="融券余额">
        <span>{{ formatAmount(stock.shortBalance) }}</span>
      </el-descriptions-item>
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
        <div :class="['ai-assess-panel__text', { 'hover-zoom-text': hoverZoom }]">{{ item.text }}</div>
      </div>
    </div>

    <div v-if="displayAssessment" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">综合评估</div>
      <div :class="['ai-assess-panel__text', { 'hover-zoom-text': hoverZoom }]">{{ displayAssessment }}</div>
    </div>
    <div v-if="stock.sectorAnalysis" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">板块分析</div>
      <div :class="['ai-assess-panel__text', { 'hover-zoom-text': hoverZoom }]">{{ stock.sectorAnalysis }}</div>
    </div>
    <div v-if="stock.trendAnalysis" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">趋势分析</div>
      <div :class="['ai-assess-panel__text', { 'hover-zoom-text': hoverZoom }]">{{ stock.trendAnalysis }}</div>
    </div>
    <div v-if="indicatorItems.length" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">股票指标分析（按功能维度）</div>
      <el-table :data="indicatorItems" size="small" border class="ai-assess-panel__indicator-table">
        <el-table-column prop="dimension" label="功能维度" min-width="110" />
        <el-table-column label="对应指标" min-width="160">
          <template #default="{ row }">
            <el-tag
              v-for="tag in row.indicatorList"
              :key="tag"
              size="small"
              type="info"
              effect="plain"
              class="ai-assess-panel__indicator-tag"
            >
              {{ tag }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="analysis" label="分析" min-width="220" show-overflow-tooltip />
      </el-table>
    </div>
    <div v-if="strategyItems.length" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">股票指标分析（按战法维度）</div>
      <el-table :data="strategyItems" size="small" border class="ai-assess-panel__indicator-table">
        <el-table-column prop="dimension" label="战法维度" min-width="130" />
        <el-table-column label="对应指标" min-width="150">
          <template #default="{ row }">
            <el-tag
              v-for="tag in row.indicatorList"
              :key="tag"
              size="small"
              type="info"
              effect="plain"
              class="ai-assess-panel__indicator-tag"
            >
              {{ tag }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关键数值" min-width="200">
          <template #default="{ row }">
            <el-tag
              v-for="cap in row.capsules"
              :key="cap.label"
              size="small"
              :type="cap.type"
              effect="plain"
              class="ai-assess-panel__indicator-tag"
              :class="{ 'ai-assess-panel__diff-capsule': cap.clickable }"
              @click="cap.clickable && openDiffDialog(row)"
            >
              {{ cap.label }} {{ cap.value }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="信号" min-width="140">
          <template #default="{ row }">
            <el-tag
              v-if="row.signal && row.signal !== '数据不足'"
              size="small"
              effect="plain"
              :type="signalTagType(row.signal)"
            >
              {{ row.signal }}
            </el-tag>
            <span v-else>{{ row.signal || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="方向" min-width="90" align="center">
          <template #default="{ row }">
            <el-tag
              v-if="row.direction"
              size="small"
              effect="plain"
              :class="directionClass(row.direction)"
            >
              {{ row.direction }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <div v-if="stock.mainForceAnalysis" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">主力分析</div>
      <div :class="['ai-assess-panel__text', { 'hover-zoom-text': hoverZoom }]">{{ stock.mainForceAnalysis }}</div>
    </div>
    <div v-if="displayAdvice" class="ai-assess-panel__block">
      <div class="ai-assess-panel__label">操作建议 / 理由</div>
      <div :class="['ai-assess-panel__text suggestion', { 'hover-zoom-text': hoverZoom }]">{{ displayAdvice }}</div>
    </div>

    <el-collapse v-if="rawJson" class="ai-assess-panel__raw">
      <el-collapse-item title="查看 AI 原始回复" name="raw">
        <pre class="ai-assess-panel__pre">{{ rawJson }}</pre>
      </el-collapse-item>
    </el-collapse>

    <el-dialog
      v-model="diffDialogVisible"
      :title="diffDialogTitle"
      width="560px"
      append-to-body
    >
      <div class="ai-assess-panel__diff-chart-wrap">
        <VChart v-if="diffChartOption" :option="diffChartOption" autoresize style="height: 320px" />
        <el-empty v-else description="暂无历史相差值数据" />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import { ElMessage } from 'element-plus'
import { DataAnalysis } from '@element-plus/icons-vue'
import type { StockAiAssessmentStock } from '@/types/stockAi'
import { getMaDiffHistory } from '@/api/review'
import { useStrategyStore } from '@/stores/strategy'
import { getPriceDigits } from '@/utils/format'

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, MarkLineComponent])

const props = withDefaults(defineProps<{
  stock: StockAiAssessmentStock
  title?: string
  rawJson?: string
  /** 长文本是否支持鼠标悬浮放大（仅 AI 复盘等长文场景开启，默认关闭） */
  hoverZoom?: boolean
  /**
   * 主力行为（洗盘/破位）判断：仅个人复盘传入；
   * 为空时「按战法维度」表格保持原样，不影响股票测评/详情页
   */
  techPattern?: {
    breakLine?: number | null
    supportPrice?: number | null
    resistancePrice?: number | null
    resistanceSource?: string | null
    confidence?: number | null
    isWashout?: boolean
    isBreakdown?: boolean
    fakeBreakdown?: boolean
    structureLabel?: string | null
    verdictLabel?: string | null
  } | null
}>(), {
  title: 'AI 评估',
  rawJson: '',
  hoverZoom: false,
  techPattern: null,
})

const ROLE_VIEW_META = [
  { key: 'long' as const, label: '多头', tagType: 'success' as const },
  { key: 'short' as const, label: '空头', tagType: 'danger' as const },
  { key: 'industry' as const, label: '行业', tagType: 'warning' as const },
  { key: 'volume' as const, label: '成交量', tagType: 'info' as const },
]

/** 指标分析 6 个功能维度（固定键 + 中文标签 + 对应指标，与用户需求表一致） */
const DIMENSION_META = [
  { key: 'trend' as const, label: '趋势方向', indicators: ['Supertrend', 'MACD', 'SMC（市场结构）'] },
  { key: 'support' as const, label: '支撑 / 阻力位', indicators: ['Fibonacci', 'Boll Bands', 'SMC（供需区）'] },
  { key: 'reversal' as const, label: '超买 / 超卖（反转）', indicators: ['RSI', 'KDJ', 'Boll Bands'] },
  { key: 'volatility' as const, label: '波动率 / 止损', indicators: ['ATR', 'Boll Bands', 'Supertrend'] },
  { key: 'volume' as const, label: '资金 / 量能验证', indicators: ['Volume'] },
  { key: 'divergence' as const, label: '背离判断', indicators: ['RSI', 'MACD', 'Volume', 'KDJ'] },
]

/** 内置战法兜底元数据（战法 store 拉取失败/为空时回退，保证历史数据仍可渲染） */
const FALLBACK_STRATEGY_META = [
  { key: 'pullbackLine' as const, label: '回跌线套餐（默认）', indicators: ['警戒线', '撤离线'] },
  { key: 'ma3ma8' as const, label: '38战法', indicators: ['3日平均价', '8日平均价'] },
]

/**
 * 战法维度元数据（动态）：由「战法管理」启用战法驱动（维度联动）
 * 战法管理新增/停用后 store invalidate，本面板下次渲染自动拉新
 */
const strategyStore = useStrategyStore()
const strategyMeta = computed(() => {
  const list = strategyStore.strategiesRef
  if (!list.length) return FALLBACK_STRATEGY_META
  return list.map((s) => ({
    key: s.strategyKey,
    label: s.strategyName,
    indicators: s.indicators || [],
  }))
})
onMounted(() => {
  strategyStore.fetchEnabled()
})

/** 战法维度关键数值胶囊（彩色区分；相差胶囊可点击弹出曲线图） */
export interface StrategyCapsule {
  label: string
  value: string
  type: 'primary' | 'success' | 'warning' | 'info' | 'danger'
  /** 是否可点击（38战法「相差」胶囊为 true，弹出历史曲线） */
  clickable?: boolean
  /** 供曲线弹窗使用的相差百分比 */
  diffPct?: number | null
}

/** 旧对象格式 { boll, macd, kdj, skdj } 回退展示项 */
const LEGACY_INDICATOR_META = [
  { key: 'boll', label: 'BOLL' },
  { key: 'macd', label: 'MACD' },
  { key: 'kdj', label: 'KDJ' },
  { key: 'skdj', label: 'SKDJ' },
]

/**
 * 股票指标分析列表行
 * 新格式（6 维数组）：按 DIMENSION_META 固定输出 6 行，analysis 缺失显示 '-'；
 * 旧格式（对象）：回退 BOLL/MACD/KDJ/SKDJ 四行（仅保留有值的项）
 */
const indicatorItems = computed(() => {
  const analysis = props.stock?.indicatorAnalysis
  if (!analysis || typeof analysis !== 'object') return []

  if (Array.isArray(analysis)) {
    const map = new Map<string, unknown>(
      analysis
        .map((item) => [String(item?.dimension || ''), item?.analysis] as const)
        .filter((entry) => !!entry[0]),
    )
    return DIMENSION_META.map((m) => ({
      key: m.key,
      dimension: m.label,
      indicatorList: m.indicators,
      analysis: map.has(m.key) && String(map.get(m.key)).trim() ? String(map.get(m.key)) : '-',
    }))
  }

  return LEGACY_INDICATOR_META
    .map((m) => ({
      key: m.key,
      dimension: m.label,
      indicatorList: [m.label],
      analysis: (analysis as Record<string, any>)[m.key] != null
        ? String((analysis as Record<string, any>)[m.key])
        : '-',
    }))
    .filter((item) => item.analysis !== '-')
})

/** 紧凑格式化 OBV 量能数值（手）：<1万 原值、≥1万 x.xx万、≥1亿 x.xx亿 */
function formatCompactHand(v: number | null): string | null {
  if (v == null || !Number.isFinite(v)) return null
  const abs = Math.abs(v)
  if (abs >= 1e8) return `${(v / 1e8).toFixed(2)}亿手`
  if (abs >= 1e4) return `${(v / 1e4).toFixed(2)}万手`
  return `${Math.round(v)}手`
}

/**
 * 战法维度列表行（动态：输出「战法管理」启用战法对应的维度行）
 * 数值由服务端权威回写，前端仅格式化展示并推导「关键数值（彩色胶囊）」「信号」；
 * 内置战法（pullbackLine/ma3ma8）有胶囊计算，自建战法仅展示指标标签与分析文本
 */
/** 主力行为行：破位价 / 支撑 / 压力 / 置信度（数据来自 tech_pattern_judge_v1） */
function buildTechPatternRow(pattern: any | null): any | null {
  if (!pattern || typeof pattern !== 'object') return null
  const fmt = (v: any) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n.toFixed(2) : null
  }
  const capsules: StrategyCapsule[] = []
  const breakLine = fmt(pattern.breakLine)
  const support = fmt(pattern.supportPrice)
  const resistance = fmt(pattern.resistancePrice)
  if (breakLine) capsules.push({ label: '破位价', value: breakLine, type: 'danger' })
  if (support) capsules.push({ label: '支撑', value: support, type: 'warning' })
  if (resistance) capsules.push({ label: '压力', value: resistance, type: 'primary' })
  if (pattern.confidence != null && Number.isFinite(Number(pattern.confidence))) {
    capsules.push({ label: '置信度', value: Number(pattern.confidence).toFixed(2), type: 'info' })
  }
  if (!capsules.length) return null

  const structure = pattern.structureLabel || pattern.verdictLabel || ''
  const signal = pattern.isBreakdown
    ? '有效破位'
    : pattern.fakeBreakdown
      ? '假破位'
      : pattern.isWashout
        ? `洗盘${structure ? `（${structure}）` : ''}`
        : '未破位'
  return {
    key: 'techPattern',
    dimension: '主力行为（洗盘/破位）',
    indicatorList: ['洗盘结构', '破位有效性', '压力线'],
    capsules,
    signal,
    // A股配色：破位按看跌展示；洗盘/未破位不强行给方向
    direction: pattern.isBreakdown ? '看跌' : null,
  }
}

const strategyItems = computed(() => {
  const analysis = props.stock?.strategyAnalysis
  const rows: any[] = []
  if (!analysis || !Array.isArray(analysis)) {
    const techOnly = buildTechPatternRow(props.techPattern)
    return techOnly ? [techOnly] : []
  }
  const map = new Map<string, any>(
    analysis.map((it) => [String(it?.dimension || ''), it]),
  )
  rows.push(...strategyMeta.value.map((m) => {
    const item = map.get(m.key)
    const text = (v: any) => (v === null || v === undefined || v === '' ? null : String(v))
    const num = (v: any) => {
      const s = text(v)
      if (!s || Number.isNaN(Number(s))) return null
      return Number(s).toFixed(2)
    }
    const capsules: StrategyCapsule[] = []
    let signal = ''
    if (item) {
      // 统一信号契约读取：优先 item.values（键 = 输出字段 name），回退旧扁平字段（历史数据兼容）
      const getVal = (key: string) =>
        item.values && typeof item.values === 'object' ? item.values[key] : item[key]
      if (m.key === 'pullbackLine') {
        // 回跌线套餐：警戒价 / 撤离价 / 现价 + 触发状态（彩色胶囊）
        const closeRaw = getVal('close')
        const close = num(closeRaw)
        const warning = num(getVal('warningPrice'))
        const withdrawal = num(getVal('withdrawalPrice'))
        if (warning) capsules.push({ label: '警戒', value: warning, type: 'warning' })
        if (withdrawal) capsules.push({ label: '撤离', value: withdrawal, type: 'danger' })
        if (close) capsules.push({ label: '现价', value: close, type: 'info' })
        // signal 由后端统一契约回写；旧数据无 signal 时本地推导（口径与后端一致）
        const contractSignal = text(item.signal)
        signal = contractSignal || '数据不足'
        if (!contractSignal && close && warning) {
          if (withdrawal && Number(closeRaw) <= Number(getVal('withdrawalPrice'))) signal = '触发撤离'
          else if (Number(closeRaw) <= Number(getVal('warningPrice'))) signal = '触发警戒'
          else signal = '高于警戒线'
        }
      } else if (m.key === 'ma3ma8') {
        // 38战法：MA3 / MA8 / 现价 / 相差（相差可点击弹出历史曲线）
        const ma3 = num(getVal('ma3'))
        const ma8 = num(getVal('ma8'))
        const close = num(getVal('close'))
        if (ma3) capsules.push({ label: 'MA3', value: ma3, type: 'primary' })
        if (ma8) capsules.push({ label: 'MA8', value: ma8, type: 'warning' })
        if (close) capsules.push({ label: '现价', value: close, type: 'info' })
        // 相差：带符号百分比 + 较昨日放大/缩小；A股配色（正=红/多头，负=绿/空头）
        const rawDiff = getVal('diffPct') != null && !Number.isNaN(Number(getVal('diffPct'))) ? Number(getVal('diffPct')) : null
        if (rawDiff != null) {
          const diffText = `${rawDiff.toFixed(2)}%`
          const diffChange = text(getVal('diffChange'))
          const suffix = diffChange === '放大' ? ' ↑放大' : diffChange === '缩小' ? ' ↓缩小' : diffChange === '持平' ? ' 持平' : ''
          capsules.push({
            label: '相差',
            value: `${diffText}${suffix}`,
            type: rawDiff > 0 ? 'danger' : rawDiff < 0 ? 'success' : 'info',
            clickable: true,
            diffPct: rawDiff,
          })
        }
        // signal 由后端统一契约回写（state+cross 拼接）；旧数据回退本地拼接
        signal = text(item.signal) || [text(getVal('state')), text(getVal('cross'))].filter(Boolean).join('；') || '数据不足'
      } else if (m.key === 'macd' || m.key === 'macdFast') {
        // MACD战法 / MACD快速战法：现价 / DIF / DEA / MACD柱（数字胶囊，后端权威回写 values）
        const close = num(getVal('close'))
        const dif = num(getVal('dif'))
        const dea = num(getVal('dea'))
        const macdBar = num(getVal('macdBar'))
        if (dif) capsules.push({ label: 'DIF', value: dif, type: 'primary' })
        if (dea) capsules.push({ label: 'DEA', value: dea, type: 'warning' })
        if (macdBar) capsules.push({ label: 'MACD柱', value: macdBar, type: 'info' })
        if (close) capsules.push({ label: '现价', value: close, type: 'info' })
        // signal 由后端统一契约回写（零轴档位 + 交叉位置 + 柱变化拼接）；缺失时回退 '数据不足'
        signal = text(item.signal) || '数据不足'
      } else if (m.key === 'obv') {
        // OBV能量潮战法：OBV / 30日均线 / 现价（量能数值紧凑格式化：亿/万手）
        const obvNum = Number(getVal('obv'))
        const obvMaNum = Number(getVal('obvMa30'))
        const close = num(getVal('close'))
        const obvText = formatCompactHand(Number.isFinite(obvNum) ? obvNum : null)
        const obvMaText = formatCompactHand(Number.isFinite(obvMaNum) ? obvMaNum : null)
        if (obvText) capsules.push({ label: 'OBV', value: obvText, type: 'primary' })
        if (obvMaText) capsules.push({ label: 'MA30', value: obvMaText, type: 'warning' })
        if (close) capsules.push({ label: '现价', value: close, type: 'info' })
        // signal 由后端统一契约回写（量能状态+交叉拼接）；缺失时回退 '数据不足'
        signal = text(item.signal) || '数据不足'
      } else if (m.key === 'rsi') {
        // RSI强弱战法：RSI 值（按区间着色：>70 超买 / <30 超卖）/ 较昨日 / 现价
        const rsiNum = Number(getVal('rsi'))
        const rsiValid = Number.isFinite(rsiNum) ? rsiNum : null
        const close = num(getVal('close'))
        if (rsiValid != null) {
          capsules.push({
            label: 'RSI',
            value: rsiValid.toFixed(2),
            type: rsiValid > 70 ? 'warning' : rsiValid < 30 ? 'success' : 'primary',
          })
        }
        const changeRaw = text(getVal('change'))
        if (changeRaw) {
          const short = changeRaw.replace('较昨日', '')
          capsules.push({
            label: '较昨日',
            value: short,
            type: short === '上升' ? 'danger' : short === '下降' ? 'success' : 'info',
          })
        }
        if (close) capsules.push({ label: '现价', value: close, type: 'info' })
        // signal 由后端统一契约回写（区间+较昨日拼接）；缺失时回退 '数据不足'
        signal = text(item.signal) || '数据不足'
      }
    }
    return {
      key: m.key,
      dimension: m.label,
      indicatorList: m.indicators,
      capsules,
      signal,
      // 战法方向（服务端权威推导）：看涨/看跌/中性；无方向(自建战法/数据不足)为 null
      direction:
        item && (item.direction === '看涨' || item.direction === '看跌' || item.direction === '中性')
          ? (item.direction as '看涨' | '看跌' | '中性')
          : null,
      analysis: item && text(item.analysis) ? String(item.analysis) : '-',
    }
  }))
  const techRow = buildTechPatternRow(props.techPattern)
  if (techRow) rows.push(techRow)
  return rows
})

/** 相差值曲线弹窗状态 */
const diffDialogVisible = ref(false)
const diffDialogTitle = ref('')
const diffChartOption = ref<EChartsOption | null>(null)

/** 点击「相差」胶囊：拉取历史相差值并绘制曲线 */
async function openDiffDialog(row: any) {
  const code = props.stock.code
  if (!code) return
  diffDialogTitle.value = `${props.stock.name || code} · 38战法 MA3/MA8 相差值走势`
  diffDialogVisible.value = true
  diffChartOption.value = null
  try {
    const res = await getMaDiffHistory(code, 60)
    diffChartOption.value = buildDiffChartOption(res?.data || [])
  } catch (e: any) {
    ElMessage.error(e?.message || '获取相差值历史失败')
  }
}

/** 构建相差值曲线配置：A股红涨绿跌（正红 #e85d4c、负绿 #10b981，0 轴虚线分界） */
function buildDiffChartOption(list: Array<{ tradeDate: string; diffPct: number | null }>): EChartsOption {
  const dates = list.map((x) => x.tradeDate)
  const values = list.map((x) => (x.diffPct == null ? null : Number(x.diffPct)))
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 48, right: 16, top: 24, bottom: 28 },
    xAxis: { type: 'category', data: dates, boundaryGap: false, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value', name: '相差%', axisLabel: { fontSize: 10 } },
    series: [{
      type: 'line',
      data: values.map((v) => ({
        value: v,
        itemStyle: {
          color: v == null ? '#909399' : v > 0 ? '#e85d4c' : v < 0 ? '#10b981' : '#909399',
        },
      })),
      smooth: true,
      connectNulls: true,
      lineStyle: { width: 2, color: '#e85d4c' },
      markLine: {
        symbol: 'none',
        data: [{ yAxis: 0 }],
        lineStyle: { type: 'dashed', color: '#909399' },
        label: { show: false },
      },
    }],
  }
}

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
    || roleViewItems.value.length || indicatorItems.value.length || strategyItems.value.length
    || s.sectorAnalysis || s.trendAnalysis || s.mainForceAnalysis
    || props.rawJson
  )
})

function formatPrice(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  return Number(v).toFixed(getPriceDigits(props.stock?.code))
}

/** 股东户数：千分位展示，如 16,481 */
function formatHolderNum(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  return Number(v).toLocaleString('en-US')
}

/** 股东户数环比百分比：带符号，如 +8.1% / -13.0% */
function formatHolderRatio(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  const n = Number(v)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(1)}%`
}

/** 股东户数环比配色：负=筹码集中(利好)用绿(down)，正=筹码分散(偏空)用红(up) */
function holderRatioClass(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return ''
  return Number(v) < 0 ? 'down' : 'up'
}

/** 融资余额等金额（元）：≥1亿显示「X.XX亿」，≥1万显示「X.XX万」，否则元 */
function formatAmount(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  const n = Number(v)
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(2)}亿`
  if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(2)}万`
  return n.toLocaleString('en-US')
}

/** 融资余额环比百分比：带符号，如 +8.1% / -13.0% */
function formatPercent(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  const n = Number(v)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(1)}%`
}

/** 融资余额环比配色：正=杠杆做多(偏多)用红(up)，负=去杠杆(偏空)用绿(down)，符合红涨绿跌 */
function marginRatioClass(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return ''
  return Number(v) > 0 ? 'up' : 'down'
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

/** 战法维度信号标签配色：卖出/撤离/死叉/空头等负面信号用红，买入/金叉/持有/多头等正面用绿，其余警示 */
function signalTagType(signal: string): 'success' | 'warning' | 'info' | 'danger' {
  const dangerKw = ['撤离', '卖出', '死叉', '空头', '减仓', '触发警戒', '触发']
  if (dangerKw.some((kw) => signal.includes(kw))) return 'danger'
  const successKw = ['买入', '金叉', '持有', '多头', '高于警戒线']
  if (successKw.some((kw) => signal.includes(kw))) return 'success'
  return 'warning'
}

/** 战法方向配色：看涨=红(up)、看跌=绿(down)、中性=灰（A股红涨绿跌，与全站趋势配色一致） */
function directionClass(dir: '看涨' | '看跌' | '中性' | string): string {
  if (dir === '看涨') return 'up'
  if (dir === '看跌') return 'down'
  return ''
}
</script>

<style scoped>
.ai-assess-panel {
  margin: 6px 0;
  padding: 6px 7px;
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
  margin-bottom: 6px;
}

/* 股东户数标签内的「截至日期」小字 */
.ai-assess-panel__sub {
  margin-left: 4px;
  font-weight: normal;
}

.ai-assess-panel__desc {
  margin-bottom: 6px;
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

/* 股票指标分析：按功能维度列表（表格 + 指标 tag） */
.ai-assess-panel__indicator-table {
  width: 100%;
  margin-top: 4px;
}

.ai-assess-panel__indicator-tag {
  margin: 2px 4px 2px 0;
}

.ai-assess-panel__text.suggestion {
  color: var(--el-color-primary);
}

.ai-assess-panel__raw {
  margin-top: 6px;
  border: none;
}

.ai-assess-panel__pre {
  margin: 0;
  padding: 10px 6px;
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

/* 方向标签边框与文字同色：EP plain 效果默认边框为浅蓝，这里覆盖变量对齐文字色 */
.el-tag.up {
  --el-tag-border-color: var(--el-color-danger);
}

.el-tag.down {
  --el-tag-border-color: var(--el-color-success);
}
</style>
