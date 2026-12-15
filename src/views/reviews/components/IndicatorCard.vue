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
          :fields="reviewIndicatorFields"
          :model="indicatorForm"
          :rules="indicatorRules"
          :columns="4"
          label-width="100px"
          size="small"
        >
          <!-- 仅 SKDJ 使用富文本说明：三条参考线分段，红绿区分风险与机会 -->
          <template #tooltip-content-skdjStatus>
            <div class="skdj-review-tip">
              <div class="skdj-review-tip__intro">
                <strong>SKDJ 参考线</strong>
                <span>看短线超买超卖与强弱</span>
              </div>

              <div class="skdj-review-tip__lines">
                <div
                  v-for="line in SKDJ_REFERENCE_LINES"
                  :key="line.value"
                  class="skdj-review-tip__line"
                  :class="`is-${line.tone}`"
                >
                  <span class="skdj-review-tip__value">{{ line.value }}</span>
                  <div class="skdj-review-tip__content">
                    <div class="skdj-review-tip__title">{{ line.title }}</div>
                    <div class="skdj-review-tip__desc">{{ line.description }}</div>
                  </div>
                </div>
              </div>

              <div class="skdj-review-tip__note">
                <strong>注意</strong>
                <span>超买不等于马上跌，超卖不等于马上涨；单边行情可能持续钝化。金叉/死叉需结合趋势和其他指标，别单独作为买卖依据。</span>
              </div>
            </div>
          </template>
        </BaseForm>
        <!-- 股票评分面板：随指标表单与评估条件实时计算展示 -->
        <StockScorePanel :model="indicatorForm" :conditions="assessmentConditions" />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'IndicatorCard' })

import { computed } from 'vue'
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

/**
 * 80/50/20 口径参考东方财富百科「慢速随机指标」：
 * 80 上方偏热、20 下方偏冷，50 为强弱中轴且附近信号较弱。
 * 只在本页覆盖 SKDJ，避免股池详情等共用字段配置的页面同步变化。
 */
const SKDJ_REVIEW_TOOLTIP = 'SKDJ 参考线：80 为超买和回档风险参考，50 为强弱中轴，20 为超卖和反弹机会参考。超买不等于马上跌，超卖不等于马上涨，需结合趋势和其他指标。'

/** 三行分开维护：tone 只控制数值和标题颜色，利空绿、利好红、中轴中性。 */
const SKDJ_REFERENCE_LINES = [
  {
    value: '80',
    tone: 'risk',
    title: '超买参考线 · 注意回档风险',
    description: '高于 80：短线偏热，回档风险增大，不宜只凭强势追高。',
  },
  {
    value: '50',
    tone: 'neutral',
    title: '强弱中轴 · 信号较弱',
    description: '50 上方偏强、下方偏弱；50 附近的金叉/死叉参考意义较弱。',
  },
  {
    value: '20',
    tone: 'opportunity',
    title: '超卖参考线 · 留意反弹机会',
    description: '低于 20：短线偏冷，反弹机会增大，但不宜直接当作买入信号。',
  },
]

/** 创建新字段数组覆盖 SKDJ，不能直接修改共享配置对象，否则会污染股池详情。 */
const reviewIndicatorFields = computed(() =>
  indicatorFields.map((field) => field.prop === 'skdjStatus'
    ? {
        ...field,
        tooltip: SKDJ_REVIEW_TOOLTIP,
        tooltipIcon: true,
        tooltipMaxWidth: '400px',
      }
    : field),
)

/** 把 BaseForm 实例注册回 core 的 indicatorFormRef */
function setIndicatorFormRef(el) {
  indicatorFormRef.value = el
}
</script>

<style scoped>
@import './collapseCard.css';
</style>

<!-- tooltip 会 teleport 到 body，scoped 选择器无法命中；用唯一根类限制作用域，避免污染其他气泡 -->
<style>
.skdj-review-tip {
  box-sizing: border-box;
  width: min(370px, calc(100vw - 32px));
  color: rgba(255, 255, 255, 0.82);
  font-size: 12px;
  line-height: 1.5;
}

.skdj-review-tip__intro {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 10px;
}

.skdj-review-tip__intro strong {
  color: #fff;
  font-size: 14px;
  font-weight: 600;
}

.skdj-review-tip__intro span {
  color: rgba(255, 255, 255, 0.55);
}

.skdj-review-tip__lines {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skdj-review-tip__line {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
  padding: 8px 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.05);
}

.skdj-review-tip__value {
  padding: 3px 0;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.82);
  font-family: var(--font-mono);
  font-size: 16px;
  font-weight: 700;
  line-height: 20px;
  text-align: center;
}

.skdj-review-tip__content {
  min-width: 0;
}

.skdj-review-tip__title {
  margin-bottom: 2px;
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
}

.skdj-review-tip__desc {
  color: rgba(255, 255, 255, 0.68);
  line-height: 18px;
}

/* 80：偏热与回档风险，按 A 股习惯使用绿色 */
.skdj-review-tip__line.is-risk {
  border-color: rgba(30, 191, 111, 0.32);
  background: rgba(30, 191, 111, 0.1);
}

.skdj-review-tip__line.is-risk .skdj-review-tip__value,
.skdj-review-tip__line.is-risk .skdj-review-tip__title {
  color: var(--fall, #1ebf6f);
}

/* 20：偏冷与反弹机会，按 A 股习惯使用红色 */
.skdj-review-tip__line.is-opportunity {
  border-color: rgba(246, 81, 89, 0.32);
  background: rgba(246, 81, 89, 0.1);
}

.skdj-review-tip__line.is-opportunity .skdj-review-tip__value,
.skdj-review-tip__line.is-opportunity .skdj-review-tip__title {
  color: var(--rise, #f65159);
}

/* 50：中性强弱中轴，不套用红绿方向色 */
.skdj-review-tip__line.is-neutral .skdj-review-tip__value,
.skdj-review-tip__line.is-neutral .skdj-review-tip__title {
  color: rgba(255, 255, 255, 0.88);
}

.skdj-review-tip__note {
  display: flex;
  gap: 6px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.6);
  line-height: 18px;
}

.skdj-review-tip__note strong {
  flex: 0 0 auto;
  color: var(--warning, #de9400);
  font-weight: 600;
}
</style>
