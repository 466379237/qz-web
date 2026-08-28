<template>
  <!-- 股票指标 -->
  <div class="collapse-card" data-toc-key="indicator">
    <div class="collapse-card__header" @click="toggleSection('indicator')">
      <span class="collapse-card__title">股票指标</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.indicator }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.indicator" class="collapse-card__body">
        <BaseForm
          :ref="setIndicatorFormRef"
          :fields="indicatorFields"
          :model="indicatorForm"
          :rules="indicatorRules"
          :columns="4"
          label-width="100px"
          size="small"
        />
        <!-- 股票评分面板：随指标表单与评估条件实时计算展示 -->
        <StockScorePanel :model="indicatorForm" :conditions="assessmentConditions" />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'IndicatorCard' })

import { ArrowDown } from '@element-plus/icons-vue'
import { BaseForm } from '@/components/base'
import { StockScorePanel } from '@/components/stock'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/**
 * 个人复盘共享上下文。
 * indicatorFormRef 由 core 声明、validateBeforeSave 通过它触发指标表单校验；
 * 子组件用函数 ref 把实例写回 core 的 ref。
 */
const {
  sectionCollapseMap, indicatorForm, indicatorFields, indicatorRules,
  indicatorFormRef, assessmentConditions, toggleSection,
} = usePersonalReviewContext()

/** 把 BaseForm 实例注册回 core 的 indicatorFormRef */
function setIndicatorFormRef(el) {
  indicatorFormRef.value = el
}
</script>

<style scoped>
@import './collapseCard.css';
</style>
