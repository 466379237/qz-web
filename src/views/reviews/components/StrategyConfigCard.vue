<template>
  <!-- 策略配置 -->
  <div class="collapse-card" data-toc-key="strategyConfig">
    <div class="collapse-card__header" @click="toggleSection('strategyConfig')">
      <span class="collapse-card__title">策略配置</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.strategyConfig }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.strategyConfig" class="collapse-card__body">
        <BaseForm
          :ref="setStrategyFormRef"
          :fields="visibleStrategyFields"
          :model="strategyForm"
          :rules="strategyRules"
          :columns="4"
          label-width="100px"
          size="small"
        >
          <!-- 备注字段插槽：用户备注输入 + 后端自动生成的锁定提示追加显示（红色） -->
          <template #field-note="{ model }">
            <el-input
              v-model="model.note"
              type="textarea"
              :rows="2"
              placeholder="备注信息"
              :class="{ 'note-has-remark': model.remark }"
            />
            <div v-if="model.remark" class="lock-remark-tip">
              <el-icon><WarningFilled /></el-icon>
              <span>{{ model.remark }}</span>
            </div>
          </template>
        </BaseForm>
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'StrategyConfigCard' })

import { computed } from 'vue'
import { ArrowDown, WarningFilled } from '@element-plus/icons-vue'
import { BaseForm } from '@/components/base'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/**
 * 个人复盘共享上下文。
 * strategyFormRef 由 core 声明、validateBeforeSave 通过它触发表单校验；
 * 子组件用函数 ref 把实例写回 core 的 ref，保持既有校验链路不变。
 */
const {
  sectionCollapseMap, strategyForm, strategyFields, strategyRules,
  strategyFormRef, toggleSection,
} = usePersonalReviewContext()

/**
 * 「交易策略」的入口已迁移到网格交易推荐条（GridRecommendBar 内的模式切换），
 * 这里只做展示层过滤：仍复用共享常量 strategyFields 与 strategyForm 里的同一份数据，
 * 不新增/不复制模式字段，保存链路（getSaveData）继续携带原值，避免把已存模式清空。
 */
const visibleStrategyFields = computed(() =>
  strategyFields.filter((field) => field.prop !== 'tradingStrategy')
)

/** 把 BaseForm 实例注册回 core 的 strategyFormRef */
function setStrategyFormRef(el) {
  strategyFormRef.value = el
}
</script>

<style scoped>
@import './collapseCard.css';

/* ========== 备注字段：有自动提示时输入框边框变红 ========== */
.note-has-remark :deep(.el-textarea__inner) {
  border-color: var(--el-color-danger);
}
/* 锁定提示追加显示（红色提示框，显示后端自动生成的欠缺提示） */
.lock-remark-tip {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  padding: 4px 8px;
  background-color: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-5);
  border-radius: 4px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.4;
}
.lock-remark-tip .el-icon {
  flex-shrink: 0;
}
</style>
