<template>
  <!-- 复盘笔记只读展示：将结构化 personalNote 拆成「摘要徽章行 + 剩余正文」，突出明天计划/股票方案/综合评分 -->
  <div v-if="hasContent" class="rnote">
    <!-- 摘要徽章行：仅展示存在字段；预计明日的涨跌配色随 A 股惯例（红涨/绿跌/横盘灰） -->
    <div v-if="prediction || stockPlan || scoreLine" class="rnote__badges">
      <el-tag v-if="prediction" size="small" effect="plain" :class="predictionTagClass">
        预计明日：{{ prediction }}
      </el-tag>
      <el-tag v-if="stockPlan" size="small" effect="plain">
        股票方案：{{ stockPlan }}
      </el-tag>
      <el-tag v-if="scoreLine" size="small" effect="plain" type="warning">
        综合评分：{{ scoreLine }}
      </el-tag>
    </div>
    <!-- 正文：保留【今天复盘】【明天计划】分段标题 -->
    <div v-if="body" class="rnote__body">{{ body }}</div>
  </div>
  <div v-else class="rnote-empty">暂无笔记</div>
</template>

<script setup>
/**
 * ReviewNoteView - 复盘详情页「个股复盘笔记」结构化展示组件
 * 为什么这么做：personalNote 以【今天复盘】【明天计划】【预计明日】【股票方案】【综合评分】等
 * 文字标签存结构化字段，纯文本原样输出会把关键信息淹没在正文里。这里复用 noteParser 的解析工具，
 * 把可提取的字段抽成徽章行，剩余正文保留原分段展示，且不依赖/修改任何存储结构。
 */
defineOptions({ name: 'ReviewNoteView' })

const props = defineProps({
  /** 个股复盘笔记原文（holding.personalNote） */
  note: { type: String, default: '' },
})

import { computed } from 'vue'
import { parsePrediction, parseStockPlan, stripStructuredLines } from '@/composables/personalReview/noteParser'
import { SCORE_TAG } from '@/utils/stockScore'
import { predictionClass } from '@/views/reviews/reviewFormatters'

/** 预计明日涨跌值（上涨/下跌/横盘/空） */
const prediction = computed(() => parsePrediction(props.note))
/** 股票方案（字典 value 或空） */
const stockPlan = computed(() => parseStockPlan(props.note))
/** 综合评分行（如「7.5分（强）｜DK状态:看多…」，无则空） */
const scoreLine = computed(() => {
  const m = String(props.note || '').match(new RegExp(`${SCORE_TAG}([^\n]*)`))
  return m ? m[1].trim() : ''
})
/** 剩余正文：剥离综合评分/股票方案/预计明日 三行，保留【今天复盘】【明天计划】分段 */
const body = computed(() => stripStructuredLines(props.note))
/** 是否有有效笔记内容（去空白后非空即视为有内容，用于空态「暂无笔记」） */
const hasContent = computed(() => String(props.note || '').trim() !== '')

/** 预计明日徽章配色类：上涨红 / 下跌绿 / 横盘灰（predictionClass 返回 up/down/flat，缺省回退 flat） */
const predictionTagClass = computed(() => `rnote__prediction--${predictionClass(prediction.value) || 'flat'}`)
</script>

<style scoped>
/* 摘要徽章行：间距采用项目压缩一半后标准（6px），不设大留白 */
.rnote__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

/* 预计明日配色：红涨 / 绿跌 / 横盘灰（A股惯例） */
.rnote__prediction--up {
  color: var(--rise);
  border-color: var(--rise);
}
.rnote__prediction--down {
  color: var(--fall);
  border-color: var(--fall);
}
.rnote__prediction--flat {
  color: var(--text-tertiary);
  border-color: var(--el-border-color);
}

/* 正文：保留换行分段，与既有 note-view 阅读风格一致 */
.rnote__body {
  font-size: 13px;
  color: var(--text-primary);
  line-height: 1.6;
  white-space: pre-wrap;
}

/* 空态：灰字斜体，与既有「暂无笔记」一致 */
.rnote-empty {
  font-size: 13px;
  color: var(--text-tertiary);
  font-style: italic;
}
</style>