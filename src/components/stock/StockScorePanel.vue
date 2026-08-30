<!--
 * StockScorePanel 股票评分展示组件
 * 根据股票指标表单（DK/BOLL/SKDJ/MACD）与评估条件符合率，实时计算并展示 0-10 综合评分。
 * 评分采用加权算法：指标权重由「反应时间 + 准确率」预设（见 utils/stockScore.js STOCK_INDICATOR_WEIGHTS），
 * 反应快、准确率高的指标对综合分影响更大，明细按权重降序展示。
 * 左上角"!"帮助图标，悬停可查看本次评分标准。
 * 纯展示组件：不发送请求，评分由内部 computed 实时计算。
-->
<template>
  <div class="stock-score-panel">
    <!-- 综合评分 -->
    <div class="score-overall">
      <!-- 左上角"!"帮助图标：悬停展示本次评分标准（评分公式/指标权重/等级划分） -->
      <el-tooltip placement="top" effect="dark" :show-after="100" popper-class="stock-score-tip">
        <template #content>
          <div class="score-tip">
            <p class="score-tip__title">本次评分标准</p>
            <p class="score-tip__line">
              综合评分（0-10）= 指标加权分
              <template v-if="hasConditions">×0.6 + 评估条件符合率分 ×0.4</template>
              <template v-else>（无评估条件时，即指标加权分）</template>
            </p>
            <p class="score-tip__subtitle">指标权重（按反应时间 + 准确率预设）</p>
            <table class="score-tip__table">
              <thead>
                <tr>
                  <th>指标</th>
                  <th>反应时间</th>
                  <th>准确率</th>
                  <th>权重</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="rule in weightRules" :key="rule.key">
                  <td>{{ rule.label }}</td>
                  <td>{{ rule.reactionTime }}</td>
                  <td>{{ rule.accuracy }}</td>
                  <td>{{ rule.weightRatio }}%</td>
                </tr>
              </tbody>
            </table>
            <p class="score-tip__line">等级划分：≥6 强 ｜ 4~6 中性 ｜ ＜4 弱</p>
            <p class="score-tip__line">信号颜色：看多=红 ｜ 看空=绿 ｜ 中性=灰（A股红涨绿跌惯例）</p>
          </div>
        </template>
        <span class="score-help">!</span>
      </el-tooltip>
      <span class="score-overall__label">综合评分</span>
      <span class="score-overall__num" :class="levelClass">{{ overallScore.toFixed(1) }}</span>
      <el-tag
        size="small"
        effect="dark"
        :type="levelTagType"
        class="score-overall__tag"
      >{{ levelText }}</el-tag>
      <span v-if="!indicatorSetCount" class="score-overall__hint">（尚未填写股票指标）</span>
    </div>

    <!-- 指标信号明细（按权重降序，括号内为该指标预设权重占比） -->
    <div v-if="breakdown.length" class="score-breakdown">
      <span class="score-breakdown__title">指标信号：</span>
      <el-tag
        v-for="item in breakdown"
        :key="item.key"
        size="small"
        :type="signalTagType(item.signal)"
        effect="plain"
        class="score-breakdown__tag"
      >
        {{ item.label }}：{{ signalText(item.signal) }}（{{ weightRatio(item.weight) }}%）
      </el-tag>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import {
  calcIndicatorScore,
  calcAssessmentScore,
  calcOverallScore,
  scoreLevel,
  STOCK_SIGNAL,
  STOCK_SIGNAL_TEXT,
  STOCK_INDICATOR_WEIGHTS,
  STOCK_INDICATOR_LABELS,
} from '@/utils/stockScore'

/** 指标表单对象（dkStatus/bollStatus/skdjStatus/macdStatus） */
const props = defineProps({
  model: {
    type: Object,
    default: () => ({}),
  },
  /** 评估条件符合/不符合列表 { met: [], unmatched: [] } */
  conditions: {
    type: Object,
    default: () => ({ met: [], unmatched: [] }),
  },
})

/** 指标评分明细 */
const indicator = computed(() => calcIndicatorScore(props.model))

/** 条件评分（按符合率） */
const assessment = computed(() => calcAssessmentScore(props.conditions))

/** 是否存在评估条件 */
const hasConditions = computed(() => assessment.value.totalCount > 0)

/** 已设置指标数 */
const indicatorSetCount = computed(() => indicator.value.setCount)

/** 信号明细列表 */
const breakdown = computed(() => indicator.value.breakdown)

/** 综合评分 */
const overallScore = computed(() =>
  calcOverallScore(indicator.value.score, assessment.value.score, hasConditions.value)
)

/** 评分等级（强/中性/弱） */
const level = computed(() => scoreLevel(overallScore.value))

const levelText = computed(() => level.value.level)

/** 等级样式类（颜色随等级变化：强=红/中性=灰/弱=绿） */
const levelClass = computed(() => level.value.className)

/** 等级标签颜色（el-tag type） */
const levelTagType = computed(() => {
  if (level.value.level === '强') return 'danger'
  if (level.value.level === '弱') return 'success'
  return 'info'
})

/** 预设权重总和（用于计算各指标权重占比） */
const presetTotalWeight = Object.values(STOCK_INDICATOR_WEIGHTS).reduce((sum, cfg) => sum + cfg.weight, 0)

/** 根据权重系数计算预设权重占比（%） */
function weightRatio(weight) {
  return presetTotalWeight > 0 ? Math.round((weight / presetTotalWeight) * 100) : 0
}

/** 评分标准 tooltip 中的指标权重规则表（含反应时间/准确率，供本次评分标准展示） */
const weightRules = computed(() =>
  Object.entries(STOCK_INDICATOR_WEIGHTS).map(([key, cfg]) => ({
    key,
    label: STOCK_INDICATOR_LABELS[key] || key,
    reactionTime: cfg.reactionTime,
    accuracy: cfg.accuracy,
    weightRatio: weightRatio(cfg.weight),
  }))
)

/** 指标信号标签颜色（看多=红/看空=绿/中性=灰） */
function signalTagType(signal) {
  if (signal === STOCK_SIGNAL.BULL) return 'danger'
  if (signal === STOCK_SIGNAL.BEAR) return 'success'
  return 'info'
}

/** 指标信号文案 */
function signalText(signal) {
  return STOCK_SIGNAL_TEXT[signal] || '中性'
}
</script>

<style scoped>
.stock-score-panel {
  margin-top: 6px;
  padding: 10px 6px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
}

/* 综合评分行 */
.score-overall {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 左上角"!"帮助图标 */
.score-help {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--el-color-info);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  cursor: help;
  user-select: none;
}

.score-overall__label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.score-overall__num {
  font-size: 26px;
  font-weight: 700;
  line-height: 1;
}

/* 评分数字颜色：强=红 / 中性=灰 / 弱=绿（A股红涨绿跌惯例） */
.score-level--strong { color: var(--danger); }
.score-level--neutral { color: var(--text-tertiary); }
.score-level--weak { color: var(--success); }

.score-overall__hint {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

/* 指标信号明细行 */
.score-breakdown {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}

.score-breakdown__title {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>

<!-- 评分标准 tooltip 内容（el-tooltip 渲染在 body 下，需非 scoped 样式） -->
<style>
.stock-score-tip .score-tip {
  max-width: 340px;
  line-height: 1.6;
}

.stock-score-tip .score-tip__title {
  margin: 0 0 4px;
  font-weight: 700;
}

.stock-score-tip .score-tip__subtitle {
  margin: 8px 0 4px;
  font-weight: 600;
}

.stock-score-tip .score-tip__line {
  margin: 2px 0;
  font-size: 12px;
}

.stock-score-tip .score-tip__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.stock-score-tip .score-tip__table th,
.stock-score-tip .score-tip__table td {
  padding: 2px 6px;
  text-align: left;
  border-bottom: 1px solid rgba(255, 255, 255, 0.15);
}
</style>
