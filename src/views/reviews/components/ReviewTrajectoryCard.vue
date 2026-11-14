<template>
  <!-- 复盘轨迹（替代原「复盘笔记」卡片）：K线 + 今日收盘原点 + 140° 明后两日预测扇形 + 历史日志点 -->
  <div class="collapse-card" data-toc-key="reviewNotes">
    <div class="collapse-card__header" @click="toggleSection('reviewNotes')">
      <span class="collapse-card__title">复盘轨迹<span style="color: var(--danger); margin-left: 4px;">*</span></span>
      <div class="collapse-card__actions">
        <el-tag v-if="noteDirty" size="small" type="warning" effect="plain">有未保存改动</el-tag>
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.reviewNotes }">
          <ArrowDown />
        </el-icon>
      </div>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.reviewNotes" class="collapse-card__body">
        <!-- 结构化输入：预计明日涨跌 + 股票方案（与笔记标签行同步，逻辑沿用原复盘笔记卡片） -->
        <div class="traj-toolbar">
          <span class="traj-toolbar__label">预计明天涨跌</span>
          <el-select
            v-model="currentPrediction"
            placeholder="请选择"
            size="small"
            clearable
            class="traj-toolbar__select"
          >
            <el-option v-for="opt in EXPECT_OPTIONS" :key="opt" :label="opt" :value="opt" />
          </el-select>
          <span class="traj-toolbar__label">股票方案</span>
          <DictSelect
            v-model="currentStockPlan"
            :dict-key="stockPlanDictKey"
            placeholder="请选择"
            size="small"
            clearable
            width="120px"
            class="traj-toolbar__select"
          />
          <span v-if="todayChangeText" class="traj-toolbar__today" :class="todayChangeClass">
            今日：{{ todayChangeText }}
          </span>
        </div>

        <!-- 轨迹图：悬停 K 线显示当日日志，点击日志点切换下方详情（点击历史点图表回到当天） -->
        <ReviewTrajectoryChart
          :klines="chartKlines"
          :forecast="forecast"
          :note-points="notePoints"
          :active-date="selectedDate"
          :digits="digits"
          :visible-count="chartDisplayDays"
          :loading="klineLoading"
          :is-history="isHistoryView"
          :anchor-date="chartKlines.length ? chartKlines[chartKlines.length - 1].date : ''"
          @select-day="handleSelectDay"
        />

        <!-- 图例 + 预测区间读数 -->
        <div class="traj-legend">
          <span class="traj-legend__item"><i class="traj-legend__dot traj-legend__dot--up" />涨</span>
          <span class="traj-legend__item"><i class="traj-legend__dot traj-legend__dot--down" />跌</span>
          <span class="traj-legend__item"><i class="traj-legend__dot traj-legend__dot--note" />日志点</span>
          <span class="traj-legend__item"><i class="traj-legend__fan" />预测扇形 140°</span>
          <span v-if="forecastText" class="traj-legend__readout">{{ forecastText }}</span>
        </div>

        <!-- 当天：可编辑（保存仍走页面底部「暂存 / 下一只」） -->
        <div v-if="isTodaySelected" class="traj-panel">
          <div class="traj-panel__head">
            <span class="traj-panel__day">{{ todayLabel }}</span>
            <el-tag size="small" type="success" effect="plain">可编辑</el-tag>
            <span v-if="lastSavedAt" class="traj-panel__saved">已保存 {{ lastSavedAt }}</span>
          </div>
          <el-input
            v-model="currentNote"
            type="textarea"
            :rows="6"
            placeholder="请在模板基础上补充复盘内容..."
          />
          <div class="traj-panel__foot">保存请用页面底部「暂存 / 下一只」；历史日志点点击可回看</div>
        </div>

        <!-- 历史：只读回看 -->
        <div v-else class="traj-panel">
          <div class="traj-panel__head">
            <span class="traj-panel__day">{{ selectedDateLabel }}</span>
            <el-tag size="small" type="info" effect="plain">历史 · 只读</el-tag>
            <el-button link type="primary" size="small" @click="backToToday">返回今天</el-button>
          </div>
          <div v-if="selectedPrediction" class="traj-panel__prediction">
            预计明日：<span :class="predictionClass(selectedPrediction)">{{ selectedPrediction }}</span>
          </div>
          <!-- 当天记录的综合评分（历史回看核心信息，旧记录未写评分行时明确标注） -->
          <div class="traj-panel__score">
            当日综合评分：
            <template v-if="recordScore != null">
              <b>{{ recordScore.toFixed(1) }}</b>
              <span :class="scoreLevelClass(recordScore)">（{{ scoreLevel(recordScore).level }}）</span>
            </template>
            <span v-else class="traj-panel__score-empty">当时未记录</span>
          </div>
          <div class="traj-panel__note">{{ selectedNote || '当日无笔记内容' }}</div>
        </div>
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'ReviewTrajectoryCard' })

import { computed, ref, watch } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import { DictSelect } from '@/components/base'
import { getPriceDigits } from '@/utils/format'
import { calcIndicatorScore, calcAssessmentScore, calcOverallScore, scoreLevel } from '@/utils/stockScore'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { predictionClass } from '../reviewFormatters'
import ReviewTrajectoryChart from './ReviewTrajectoryChart.vue'
import { useTrajectoryKline, buildNotePoints } from '@/composables/personalReview/useReviewTrajectory'
import { buildTrajectoryForecast } from '@/composables/personalReview/trajectoryForecast'
import { isTemplateOnlyNote, parseScore } from '@/composables/personalReview/noteParser'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, toggleSection,
  currentHolding, currentNote, currentPrediction, currentStockPlan, stockPlanDictKey,
  EXPECT_OPTIONS, todayChangeText, officialQuote, currentReviewDate, chartDisplayDays,
  previousRecordList, parsePrediction, stripStructuredLines,
  indicatorForm, assessmentConditions,
  noteDirty, lastSavedAt,
} = usePersonalReviewContext()

/** 周几文案（避免额外引入本地化依赖） */
const WEEK_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 今天（本次复盘日）的 YYYY-MM-DD */
const todayDate = computed(() => String(currentReviewDate.value || '').slice(0, 10))

/** 当前股票代码 → 拉取日K（切股自动重载） */
const stockCodeRef = computed(() => currentHolding.value?.stockCode || '')
const { klines, loading: klineLoading } = useTrajectoryKline(stockCodeRef)

/** 价格小数位（股票 2 位 / ETF·转债 3 位） */
const digits = computed(() => getPriceDigits(currentHolding.value?.stockCode))

/** 当前选中的日志日期（默认今天） */
const selectedDate = ref(todayDate.value)
watch(todayDate, (date) => { selectedDate.value = date })
watch(stockCodeRef, () => { selectedDate.value = todayDate.value })

/** 是否选中今天（今天可编辑，历史只读） */
const isTodaySelected = computed(() => !selectedDate.value || selectedDate.value === todayDate.value)

/** 图表锚点日期：选中历史日志点时回退到那天，否则为复盘日（今天） */
const chartDate = computed(() => String(selectedDate.value || todayDate.value || '').slice(0, 10))

/** 当前是否处于历史回看态（选中日 ≠ 复盘日） */
const isHistoryView = computed(() => !!chartDate.value && chartDate.value !== todayDate.value)

/**
 * 复盘记录集合：历史记录（按复盘日期） + 当天输入框实时内容
 * 当天以输入框为准，保证未保存时图上也能马上出现/更新日志点
 */
const records = computed(() => {
  const list = (previousRecordList.value || []).map((record) => ({
    date: String(record?.reviewTime || '').slice(0, 10),
    note: String(record?.note || ''),
    prediction: parsePrediction(record?.note),
    title: String(record?.reviewTitle || ''),
  }))
  if (todayDate.value) {
    const todayIndex = list.findIndex((item) => item.date === todayDate.value)
    if (todayIndex >= 0) list.splice(todayIndex, 1)
    const todayNote = String(currentNote.value || '')
    list.push({
      date: todayDate.value,
      // 只有模板骨架（无正文）视为还没写，避免图上出现空日志点
      note: isTemplateOnlyNote(todayNote) ? '' : todayNote,
      prediction: currentPrediction.value || '',
      title: '本次复盘',
    })
  }
  return list
})

/** 选中的日志记录（今天与历史共用，历史面板据此取当天记录的评分/正文） */
const selectedRecord = computed(() => records.value.find((item) => item.date === selectedDate.value) || null)

/**
 * 图表用日K：截到锚点日期。
 * 今天以「复盘日=今天」为原点，复盘日之后才产生的新行情不参与，避免图上的「今收」与权威日K的"今日涨跌"不一致；
 * 历史回看则截到那一天，否则「当时的坐标图」会提前暴露未来走势
 */
const chartKlines = computed(() => {
  const date = chartDate.value
  if (!date) return klines.value
  return klines.value.filter((bar) => String(bar?.date || '').slice(0, 10) <= date)
})

/** 日志点：只落在有 K 线且有笔记的交易日（历史回看时自然只到锚点日为止） */
const notePoints = computed(() => buildNotePoints(chartKlines.value, records.value))

/** 今日收盘价：优先权威日K，缺失时回退复盘日最后一根 K 线收盘 */
const todayClose = computed(() => {
  const quoteClose = Number(officialQuote.value?.close)
  if (Number.isFinite(quoteClose) && quoteClose > 0) return quoteClose
  const last = chartKlines.value[chartKlines.value.length - 1]
  return Number(last?.close) || 0
})

/** 锚点日收盘价：今天仍优先权威行情，历史取锚点日最后一根 K 线收盘 */
const chartClose = computed(() => {
  if (!isHistoryView.value) return todayClose.value
  const last = chartKlines.value[chartKlines.value.length - 1]
  return Number(last?.close) || 0
})

/** 历史记录里记录的当天综合评分（笔记里的【综合评分】行，无则 null） */
const recordScore = computed(() => parseScore(selectedRecord.value?.note || ''))

/**
 * 股票指标综合评分（0-10）：与「股票指标」卡片的评分面板同口径
 * 无条件时 = 指标加权分；有条件时 = 指标×0.6 + 条件×0.4
 */
const overallScore = computed(() => {
  const indicator = calcIndicatorScore(indicatorForm)
  const assessment = calcAssessmentScore(assessmentConditions.value)
  return calcOverallScore(indicator.score, assessment.score, assessment.totalCount > 0)
})

/** 锚点日评分：今天取实时评分（与评分面板同口径），历史取当天记录的评分（未记录为 null） */
const chartScore = computed(() => (isHistoryView.value ? recordScore.value : overallScore.value))

/** 锚点日评分文案：4.2（中性）；未记录时为空串 */
const chartScoreText = computed(() => (
  chartScore.value == null ? '' : `${chartScore.value.toFixed(1)}（${scoreLevel(chartScore.value).level}）`
))

/**
 * 明后两日预测：方向由锚点日综合评分决定（5 分中性）
 * 历史回看用当天记录的评分；当天没记录评分时不画扇形（不用中性分臆造方向）
 */
const forecast = computed(() => {
  if (isHistoryView.value && recordScore.value == null) return null
  return buildTrajectoryForecast({
    close: chartClose.value,
    score: chartScore.value ?? 5,
  })
})

/** 今天标题：2026-11-11 周三 */
const todayLabel = computed(() => {
  if (!todayDate.value) return '今天'
  const date = new Date(`${todayDate.value}T00:00:00`)
  const week = Number.isNaN(date.getTime()) ? '' : WEEK_LABELS[date.getDay()]
  return week ? `${todayDate.value} ${week} · 今天` : `${todayDate.value} · 今天`
})

/** 选中历史日期标题：2026-11-06 周五 */
const selectedDateLabel = computed(() => {
  const dateText = selectedDate.value
  if (!dateText) return '历史记录'
  const date = new Date(`${dateText}T00:00:00`)
  const week = Number.isNaN(date.getTime()) ? '' : WEEK_LABELS[date.getDay()]
  return week ? `${dateText} ${week}` : dateText
})

/** 选中历史记录的预计明日 */
const selectedPrediction = computed(() => selectedRecord.value?.prediction || '')
/** 选中历史记录的笔记正文（剥离结构化标签行） */
const selectedNote = computed(() => stripStructuredLines(selectedRecord.value?.note || ''))

/** 今日涨跌颜色（文案格式：上涨 +2.35% / 下跌 -1.20%） */
const todayChangeClass = computed(() => predictionClass(todayChangeText.value?.split(' ')[0]))

/** 预测区间读数：综合评分 6.8（强）｜T+1 12.99（12.89–13.09）· T+2 13.12（12.93–13.31）
 *  历史回看改用当天记录的评分，并明确标注「当时」 */
const forecastText = computed(() => {
  if (isHistoryView.value && recordScore.value == null) return '当时未记录综合评分，不绘制预测扇形'
  const value = forecast.value
  if (!value) return ''
  const fmt = (price) => Number(price).toFixed(digits.value)
  const prefix = isHistoryView.value ? '当时综合评分' : '综合评分'
  return `${prefix} ${chartScoreText.value}｜T+1 ${fmt(value.t1.mid)}（${fmt(value.t1.low)}–${fmt(value.t1.high)}）`
    + ` · T+2 ${fmt(value.t2.mid)}（${fmt(value.t2.low)}–${fmt(value.t2.high)}）`
})

/**
 * 评分档位的样式类（强=红 / 中性=灰 / 弱=绿，与股票指标评分面板同口径）
 * @param {number} score 综合评分 0-10
 */
function scoreLevelClass(score) {
  return `traj-panel__score-level--${scoreLevel(score).className.split('--')[1]}`
}

/**
 * 点击图上日志点：切换选中日期（历史只读，今天回到编辑态）
 * @param {string} date YYYY-MM-DD
 */
function handleSelectDay(date) {
  if (!date) return
  selectedDate.value = date
}

/** 返回今天编辑态 */
function backToToday() {
  selectedDate.value = todayDate.value
}
</script>

<style scoped>
@import './collapseCard.css';

/* ===== 顶部结构化输入 ===== */
.traj-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  margin-bottom: 6px;
}

.traj-toolbar__label {
  font-size: 13px;
  color: var(--text-secondary, var(--text-tertiary));
}

.traj-toolbar__select {
  width: 120px;
}

.traj-toolbar__today {
  margin-left: auto;
  font-size: 12px;
}

/* 红涨绿跌（A股惯例） */
.traj-toolbar__today.up { color: var(--rise); }
.traj-toolbar__today.down { color: var(--fall); }
.traj-toolbar__today.flat { color: var(--text-tertiary); }

/* ===== 图例 ===== */
.traj-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 4px 0 8px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

.traj-legend__item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.traj-legend__dot {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  display: inline-block;
}

.traj-legend__dot--up { background: var(--rise); }
.traj-legend__dot--down { background: var(--fall); }
.traj-legend__dot--note {
  background: #409eff;
  border-radius: 50%;
}

.traj-legend__fan {
  width: 10px;
  height: 10px;
  display: inline-block;
  border-radius: 2px;
  background: rgba(245, 108, 108, 0.18);
  border: 1px dashed #f56c6c;
}

.traj-legend__readout {
  color: var(--text-tertiary);
}

/* ===== 当日编辑 / 历史只读面板 ===== */
.traj-panel {
  margin-top: 4px;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
}

.traj-panel__head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.traj-panel__day {
  font-size: 13px;
  font-weight: 500;
}

.traj-panel__saved {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-tertiary);
}

.traj-panel__prediction {
  margin-bottom: 4px;
  font-size: 13px;
}

.traj-panel__prediction .up { color: var(--rise); }
.traj-panel__prediction .down { color: var(--fall); }
.traj-panel__prediction .flat { color: var(--text-tertiary); }

/* 历史面板：当天记录的综合评分（强=红 / 中性=灰 / 弱=绿） */
.traj-panel__score {
  margin-bottom: 4px;
  font-size: 13px;
}

.traj-panel__score-level--strong { color: var(--rise); }
.traj-panel__score-level--neutral { color: var(--text-tertiary); }
.traj-panel__score-level--weak { color: var(--fall); }
.traj-panel__score-empty { color: var(--text-tertiary); }

.traj-panel__note {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--text-secondary, var(--text-tertiary));
}

.traj-panel__foot {
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-tertiary);
}
</style>
