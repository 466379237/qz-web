<template>
  <div>
    <!-- AI 复盘结果（与股票测评共用 AiStockAssessmentPanel）；恒定展示区块 + 手动「AI 分析」入口 -->
    <div class="collapse-card" data-toc-key="stockAiReview">
      <div class="collapse-card__header">
        <span class="collapse-card__title">AI 复盘</span>
        <div class="collapse-card__actions">
          <el-button
            size="small"
            type="primary"
            :loading="holdingAiLoading"
            @click="runHoldingAi"
          >
            {{ currentAiAssessment ? '重新 AI 分析' : 'AI 分析' }}
          </el-button>
        </div>
      </div>
      <div class="collapse-card__body">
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
    </div>

    <!-- 股票评估 -->
    <div class="collapse-card" data-toc-key="assessment">
      <div class="collapse-card__header" @click="toggleSection('assessment')">
        <span class="collapse-card__title">股票评估</span>
        <div class="collapse-card__actions">
          <el-button size="small" type="primary" @click.stop="showAddConditionDialog">
            添加条件
          </el-button>
          <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.assessment }">
            <ArrowDown />
          </el-icon>
        </div>
      </div>
      <el-collapse-transition>
        <div v-show="sectionCollapseMap.assessment" class="collapse-card__body">
          <StockAssessment
            :ref="setAssessmentRef"
            v-if="currentHolding?.stockCode"
            :stock-code="currentHolding.stockCode"
            @change="assessmentConditions = $event"
          />
        </div>
      </el-collapse-transition>
    </div>
  </div>
</template>

<script setup>
defineOptions({ name: 'StockAssessmentCard' })

import { computed } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import StockAssessment from '@/components/stock/StockAssessment.vue'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { buildCurrentAiAssessment } from '../reviewFormatters'

/**
 * 个人复盘共享上下文。
 * assessmentRef 由 core 声明、validateBeforeSave/saveCurrentAssessment 通过它调用组件方法；
 * 子组件用函数 ref 把实例写回 core 的 ref，保持既有校验/保存链路不变。
 */
const {
  sectionCollapseMap, currentHolding, assessmentConditions, assessmentRef,
  aiReviewResult, officialQuote, toggleSection,
  holdingAiLoading, runHoldingAi,
} = usePersonalReviewContext()

/** 把 StockAssessment 实例注册回 core 的 assessmentRef（供保存/校验命令式调用） */
function setAssessmentRef(el) {
  assessmentRef.value = el
}

/** 当前持股对应的统一 AI 评估结构（与股票测评页一致，构建逻辑见 reviewFormatters） */
const currentAiAssessment = computed(() =>
  buildCurrentAiAssessment(currentHolding.value, aiReviewResult.value, officialQuote.value)
)

/** 打开添加条件弹窗（委托 StockAssessment 组件内部弹窗） */
function showAddConditionDialog() {
  assessmentRef.value?.openAddConditionDialog?.()
}
</script>

<style scoped>
@import './collapseCard.css';
</style>
