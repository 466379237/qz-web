<template>
  <!-- 单股 AI 复盘卡片：与股票评估共用 AiStockAssessmentPanel；标题可折叠，body 提供手动「AI 分析」入口 -->
  <div class="collapse-card" data-toc-key="stockAiReview">
    <div class="collapse-card__header" @click="toggleSection('stockAiReview')">
      <span class="collapse-card__title">AI 复盘</span>
      <div class="collapse-card__actions">
        <el-button
          size="small"
          type="primary"
          :loading="holdingAiLoading"
          @click.stop="runHoldingAi"
        >
          {{ currentAiAssessment ? '重新 AI 分析' : 'AI 分析' }}
        </el-button>
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.stockAiReview }">
          <ArrowDown />
        </el-icon>
      </div>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.stockAiReview" class="collapse-card__body">
        <AiStockAssessmentPanel
          v-if="currentAiAssessment"
          title="AI 复盘"
          :stock="currentAiAssessment"
        />
        <el-empty
          v-else
          description="该股暂无 AI 复盘，点击上方「AI 分析」按钮手动生成"
          :image-size="72"
        />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'AiReviewCard' })

import { computed } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { buildCurrentAiAssessment } from '../reviewFormatters'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, currentHolding, aiReviewResult, officialQuote,
  toggleSection, holdingAiLoading, runHoldingAi,
} = usePersonalReviewContext()

/** 当前持股对应的统一 AI 评估结构（与股票测评页一致，构建逻辑见 reviewFormatters） */
const currentAiAssessment = computed(() =>
  buildCurrentAiAssessment(currentHolding.value, aiReviewResult.value, officialQuote.value)
)
</script>

<style scoped>
@import './collapseCard.css';
</style>
