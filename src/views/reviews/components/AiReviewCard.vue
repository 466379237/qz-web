<template>
  <!-- 单股 AI 复盘卡片：复用通用 AiStockAnalyzer（输入代码/名称 → 统一 AI 分析 → 展示）；
       外层仅保留折叠卡片标题，内层面板不再重复显示标题（避免「AI 复盘」出现两个标题） -->
  <div class="collapse-card" data-toc-key="stockAiReview">
    <div class="collapse-card__header" @click="toggleSection('stockAiReview')">
      <span class="collapse-card__title">AI 复盘</span>
      <div class="collapse-card__actions">
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.stockAiReview }">
          <ArrowDown />
        </el-icon>
      </div>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.stockAiReview" class="collapse-card__body">
        <AiStockAnalyzer
          ref="analyzerRef"
          :initial-keyword="initialKeyword"
          :initial-stock="currentAiAssessment"
          :loading="savingHoldingAiRef"
          hover-zoom
          @result="handleSaveAiResult"
        />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'AiReviewCard' })

import { computed } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import AiStockAnalyzer from '@/components/AiStockAnalyzer.vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { buildCurrentAiAssessment } from '../reviewFormatters'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, currentHolding, aiReviewResult, officialQuote,
  toggleSection, savingHoldingAiRef, saveHoldingAiResult,
} = usePersonalReviewContext()

/** 当前持股对应的统一 AI 评估结构（与股票测评页一致，构建逻辑见 reviewFormatters） */
const currentAiAssessment = computed(() =>
  buildCurrentAiAssessment(currentHolding.value, aiReviewResult.value, officialQuote.value)
)

/**
 * 输入框预填当前持股代码/名称：切换持股后由模板响应式更新，无需额外 watch
 * 优先用股票代码：后端按代码解析身份最可靠（stock_prices 表名称映射不全，
 * 按名称查询可能失败导致行情/战法权威数据为空、战法 div 不展示）
 */
const initialKeyword = computed(() => {
  const h = currentHolding.value
  if (!h) return ''
  return String(h.stockCode || '').trim() || (h.stockName ? `${h.stockName}` : '')
})

/**
 * 统一 AI 分析完成回调：将解析结果写回当前持股的复盘记录
 * （aiReviewResult.stocks 按 code upsert，供复盘详情页等继续展示）
 * @param {{ parsed: object|null }} payload 通用组件结果（含统一评估结构）
 */
async function handleSaveAiResult(payload) {
  if (!payload?.parsed) return
  await saveHoldingAiResult(payload.parsed)
}
</script>

<style scoped>
@import './collapseCard.css';
</style>
