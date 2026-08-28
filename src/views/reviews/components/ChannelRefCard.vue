<template>
  <!-- 渠道商参考：独立卡片展示调入区间/止损区间/仓位，仅股票来源为渠道商时显示 -->
  <div
    v-if="isChannelStockSource(strategyForm.stockSource)"
    class="collapse-card"
    data-toc-key="channelRef"
  >
    <div class="collapse-card__header" @click="toggleSection('channelRef')">
      <span class="collapse-card__title">渠道商参考</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.channelRef }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.channelRef" class="collapse-card__body">
        <BaseForm
          :ref="setChannelFormRef"
          :fields="channelFields"
          :model="strategyForm"
          :rules="channelRules"
          :columns="4"
          label-width="100px"
          size="small"
        />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'ChannelRefCard' })

import { ArrowDown } from '@element-plus/icons-vue'
import { BaseForm } from '@/components/base'
import { isChannelStockSource } from '@/constants/strategyConfig'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/**
 * 个人复盘共享上下文。
 * channelFormRef 由 core 声明、validateBeforeSave 通过它触发渠道商三字段校验；
 * 子组件用函数 ref 把实例写回 core 的 ref。
 */
const {
  sectionCollapseMap, strategyForm, channelFields, channelRules,
  channelFormRef, toggleSection,
} = usePersonalReviewContext()

/** 把 BaseForm 实例注册回 core 的 channelFormRef */
function setChannelFormRef(el) {
  channelFormRef.value = el
}
</script>

<style scoped>
@import './collapseCard.css';
</style>
