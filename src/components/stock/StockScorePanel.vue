<!--
 * StockScorePanel 股票评分展示组件
 * 根据股票指标表单（DK/BOLL/SKDJ/MACD）与评估条件符合率，实时计算并展示 0-10 综合评分。
 * 纯展示组件：不发送请求，评分由内部 computed 实时计算。
-->
<template>
  <div class="stock-score-panel">
    <!-- 综合评分 -->
    <div class="score-overall">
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

    <!-- 指标信号明细 -->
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
        {{ item.label }}：{{ signalText(item.signal) }}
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
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
}

/* 综合评分行 */
.score-overall {
  display: flex;
  align-items: baseline;
  gap: 8px;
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
.score-level--strong { color: #f56c6c; }
.score-level--neutral { color: #909399; }
.score-level--weak { color: #67c23a; }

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
