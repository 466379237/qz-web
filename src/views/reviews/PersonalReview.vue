<template>
  <div class="personal-review-page">

    <div v-if="loading" class="loading-state">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else-if="!review" class="empty-state">
      <el-empty description="复盘记录不存在" />
    </div>

    <div v-else class="wizard-container">
      <div class="header-left">
        <el-button link @click="handleBack">
          <el-icon><ArrowLeft /></el-icon>
          返回列表
        </el-button>
        <h2 class="page-title">个人复盘 - {{ review?.title }}</h2>
      </div>
      <el-progress
        :percentage="progress"
        :stroke-width="8"
        :format="() => `${completedCount}/${holdings.length}`"
        class="wizard-progress"
      />

      <!-- 股票切换卡片栏 -->
      <StockTabBar
        :holdings="holdings"
        :current-index="currentIndex"
        @select="handleTabClick"
      />

      <div v-if="holdings.length === 0" class="empty-holdings">
        <el-empty description="该复盘没有持股数据，请返回重新创建" />
        <el-button type="primary" @click="handleBack">返回复盘列表</el-button>
      </div>

      <div v-else-if="uneditedHoldings.length === 0 && currentIndex === 0" class="empty-holdings">
        <el-empty description="所有股票已复盘完成，请点击「完成个人复盘」提交" />
      </div>

      <div v-else-if="currentHolding" class="holding-card">
        <div class="stock-info">
          <div class="stock-name-row">
            <span class="stock-name">{{ currentHolding.stockName }}</span>
            <el-tag size="small" type="info">{{ currentHolding.stockCode }}</el-tag>
            <el-tag v-if="currentHolding.personalReviewStatus === 'DRAFT'" size="small" type="warning">草稿</el-tag>
            <el-tag v-else-if="currentHolding.personalReviewStatus === 'COMPLETED'" size="small" type="success">已完成</el-tag>
            <el-tag v-else size="small" type="info">未编辑</el-tag>
            <el-tooltip
              v-if="currentRiskStatus?.dangerLevel === 'danger' || currentRiskStatus?.dangerLevel === 'warning'"
              :content="dangerReasonText"
              placement="top"
              effect="dark"
            >
              <el-tag v-if="currentRiskStatus?.dangerLevel === 'danger'" type="danger" size="small" effect="dark" style="margin-left: 4px; cursor: help;">
                危险
              </el-tag>
              <el-tag v-else type="warning" size="small" style="margin-left: 4px; cursor: help;">
                注意
              </el-tag>
            </el-tooltip>
          </div>
          <div v-if="pnlInfo" class="stock-pnl" :class="{ 'profit': pnlInfo.isProfit, 'loss': !pnlInfo.isProfit }">
            {{ pnlInfo.text }}
          </div>
        </div>

        <div class="holding-metrics">
          <div class="metric-item">
            <span class="metric-label">持仓数量</span>
            <span class="metric-value">
              {{ currentHolding.quantity || '-' }}
              <span v-if="stockLockText" class="lock-tip-text">{{ stockLockText }}</span>
            </span>
          </div>
          <div class="metric-item">
            <span class="metric-label">成本价</span>
            <span class="metric-value">{{ currentHolding.costPrice || '-' }}</span>
          </div>
          <!-- 总价卡片（成本价 × 持仓数量）+ 金额锁定红色提示 -->
          <div class="metric-item">
            <span class="metric-label">总价</span>
            <span class="metric-value">
              {{ totalCostText }}
              <span v-if="amountLockText" class="lock-tip-text">{{ amountLockText }}</span>
            </span>
          </div>
          <div class="metric-item">
            <span class="metric-label">现价</span>
            <span class="metric-value">{{ currentHolding.latestPrice || '-' }}</span>
          </div>
          <div class="metric-item">
            <span class="metric-label">回跌率</span>
            <span class="metric-value" :class="currentDrawdownFormatted !== '0.00%' ? 'down' : ''">
              {{ currentDrawdownFormatted }}
            </span>
          </div>
          <!-- 档位卡片：推荐档位 + 实际档位合并双行显示 -->
          <div class="metric-item grid-tier-metric">
            <span class="metric-label">档位</span>
            <div class="metric-value-multi">
              <div class="tier-row">
                <span class="tier-tag">推荐</span>
                <span class="tier-value">{{ currentGridTier || '-' }}</span>
              </div>
              <div class="tier-row">
                <span class="tier-tag">实际</span>
                <span class="tier-value">{{ currentGridTradingLabel || '-' }}</span>
              </div>
            </div>
          </div>
          <div class="metric-item">
            <span class="metric-label">警戒价格</span>
            <span class="metric-value warning-price">{{ currentWarningPrice != null ? currentWarningPrice.toFixed(3) : '-' }}</span>
          </div>
          <div class="metric-item">
            <span class="metric-label">撤离价格</span>
            <span class="metric-value withdrawal-price">{{ currentWithdrawalPrice != null ? currentWithdrawalPrice.toFixed(3) : '-' }}</span>
          </div>
          <div class="metric-item">
            <span class="metric-label">股价趋势</span>
            <span class="metric-value" :class="trendClass">{{ trendText }}</span>
          </div>
          <div class="metric-item" v-if="matchedTrendRule">
            <span class="metric-label">趋势参考</span>
            <span class="metric-value" :class="trendClass">
              {{ matchedTrendRule.label }}
              <el-tooltip
                v-if="matchedTrendRule.description"
                :content="matchedTrendRule.description"
                placement="top"
                effect="dark"
              >
                <el-icon class="rule-tip-icon"><InfoFilled /></el-icon>
              </el-tooltip>
            </span>
          </div>
        </div>


        <!-- 盈亏趋势图 -->
        <div class="collapse-card">
          <div class="collapse-card__header" @click="toggleSection('drawdownChart')">
            <span class="collapse-card__title">盈亏趋势</span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.drawdownChart }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.drawdownChart" class="collapse-card__body">
              <div v-if="drawdownChartOption" class="drawdown-chart">
                <VChart :option="drawdownChartOption" autoresize style="height: 240px;" />
              </div>
            </div>
          </el-collapse-transition>
        </div>
        <!-- 股票评估 -->
        <div class="collapse-card">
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
                ref="assessmentRef"
                v-if="currentHolding?.stockCode"
                :stock-code="currentHolding.stockCode"
              />
            </div>
          </el-collapse-transition>
        </div>


        <!-- 策略配置 -->
        <div class="collapse-card">
          <div class="collapse-card__header" @click="toggleSection('strategyConfig')">
            <span class="collapse-card__title">策略配置</span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.strategyConfig }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.strategyConfig" class="collapse-card__body">
              <BaseForm
                ref="strategyFormRef"
                :fields="strategyFields"
                :model="strategyForm"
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

        <!-- 复盘笔记（含上一条记录 + 笔记输入） -->
        <div class="collapse-card">
          <div class="collapse-card__header" @click="toggleSection('reviewNotes')">
            <span class="collapse-card__title">复盘笔记</span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.reviewNotes }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.reviewNotes" class="collapse-card__body">
              <!-- 上一条复盘记录（该股票的历史复盘记录） -->
              <div v-if="previousRecord" class="previous-record">
                <div class="previous-record-content">
                  <div class="prev-stock-info">
                    <span class="prev-stock-name">{{ previousRecord.stockName }}</span>
                    <el-tag size="small" type="info">{{ previousRecord.stockCode }}</el-tag>
                    <span class="prev-review-title">{{ previousRecord.reviewTitle }}</span>
                    <span class="prev-review-time">{{ previousRecord.reviewTime?.slice(0, 10) }}</span>
                  </div>
                  <div v-if="previousRecord.note" class="prev-note">
                    <span class="prev-note-label">笔记：</span>
                    <span class="prev-note-text">{{ previousRecord.note }}</span>
                  </div>
                  <div v-else class="prev-note empty">无笔记</div>
                </div>
              </div>
              <div v-else-if="previousRecordLoading" class="previous-record">
                <span class="prev-loading">查询中...</span>
              </div>

              <div class="review-input-section">
                <el-input
                  v-model="currentNote"
                  type="textarea"
                  :rows="8"
                  placeholder="请在模板基础上补充复盘内容..."
                  class="review-textarea"
                />
              </div>
            </div>
          </el-collapse-transition>
        </div>


        <div class="wizard-actions">
          <el-button @click="handlePrev" :disabled="currentIndex === 0">
            <el-icon><ArrowLeft /></el-icon>
            上一只
          </el-button>
          <div class="wizard-actions-right">
            <el-button size="default" @click="handleAddPlan">
              <el-icon><Plus /></el-icon>
              添加计划
            </el-button>
            <el-button type="primary" @click="handleNext" v-if="!allDraft">
              下一只
              <el-icon><ArrowRight /></el-icon>
            </el-button>
            <el-button type="success" @click="handleComplete" v-if="allDraft" :loading="submitting">
              <el-icon><Check /></el-icon>
              完成个人复盘
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 添加计划弹框 -->
  <PlanFormDialog
    v-model="showPlanDialog"
    :stock-code="currentHolding?.stockCode || ''"
    :stock-name="currentHolding?.stockName || ''"
    :loading="planSubmitting"
    @confirm="handlePlanConfirm"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, ArrowRight, ArrowDown, Check, Plus, InfoFilled, WarningFilled } from '@element-plus/icons-vue'
import StockAssessment from '@/components/stock/StockAssessment.vue'
import { BaseForm } from '@/components/base'
import StockTabBar from '@/components/reviews/StockTabBar.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import { usePersonalReview } from '@/composables/usePersonalReview'
import VChart from 'vue-echarts'
import 'echarts'

const {
  // 状态
  loading, submitting, review, holdings, currentIndex,
  previousRecord, previousRecordLoading,
  sectionCollapseMap, strategyFormRef,
  assessmentRef, showPlanDialog, planSubmitting,
  // 策略配置
  strategyForm, strategyFields,
  // Store
  holdingStore,
  // 计算属性
  currentHolding, currentNote,
  completedCount, uneditedHoldings, allDraft, progress,
  pnlInfo, currentRiskStatus, currentDrawdownFormatted, dangerReasonText, matchedTrendRule,
  currentWarningPrice, currentWithdrawalPrice,
  currentWarningLine, currentWithdrawalLine, currentGridTier,
  currentGridTradingLabel,
  totalCostText, stockLockText, amountLockText,
  // 图表
  drawdownChartOption,
  // 方法
  handlePrev, handleNext, handleAddPlan, handlePlanConfirm,
  handleComplete, handleBack, handleTabClick,
  toggleSection,
} = usePersonalReview()

/** 股价趋势文案（统一格式："连涨 第3天" / "连跌 第2天" / "横盘 第5天"） */
const trendText = computed(() => {
  const t = currentHolding.value?.trendType
  if (!t || t === '无') return '无'
  return `${t} 第${currentHolding.value?.trendDays}天`
})

/** 趋势颜色：红涨绿跌（A股惯例），横盘灰色 */
const trendClass = computed(() => {
  const t = currentHolding.value?.trendType
  if (t === '连涨') return 'trend-profit'   // 红
  if (t === '连跌') return 'trend-loss'     // 绿
  if (t === '横盘') return 'trend-flat'     // 灰
  return ''
})

/** 打开添加条件弹窗（委托 StockAssessment 组件内部弹窗） */
function showAddConditionDialog() {
  assessmentRef.value?.openAddConditionDialog?.()
}
</script>

<style scoped>
.personal-review-page {
  padding: 20px;
  margin: 0 auto;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  margin: 0;
}

.progress-text {
  font-size: 14px;
  color: var(--text-secondary, #909399);
}

.loading-state,
.empty-state {
  margin-top: 40px;
}

.wizard-container {
  background: var(--bg-card, #fff);
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

.wizard-progress {
  margin-bottom: 24px;
}

.empty-holdings {
  text-align: center;
  padding: 40px 0;
}

.holding-card {
  margin-top: 16px;
}

.stock-info {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
}

.stock-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stock-name {
  font-size: 24px;
  font-weight: 600;
}

.stock-pnl {
  font-size: 18px;
  font-weight: 600;
}

.stock-pnl.profit {
  color: #f56c6c;
}

.stock-pnl.loss {
  color: #67c23a;
}

.holding-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}

.metric-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  background: var(--bg-light, #f5f7fa);
  border-radius: 6px;
}

.metric-label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.metric-value {
  font-size: 16px;
  font-weight: 500;
}
.metric-value.warning-price { color: #E6A23C; }
.metric-value.withdrawal-price { color: #F56C6C; }
/* 股价趋势颜色：红涨绿跌，横盘灰色（A股惯例） */
.metric-value.trend-profit { color: #F56C6C; }
.metric-value.trend-loss { color: #67C23A; }
.metric-value.trend-flat { color: #909399; }

/* 趋势参考：InfoFilled 图标样式（悬停显示规律说明） */
.metric-value .rule-tip-icon {
  margin-left: 4px;
  font-size: 14px;
  vertical-align: middle;
  cursor: help;
  opacity: 0.6;
  transition: opacity 0.2s;
}
.metric-value .rule-tip-icon:hover {
  opacity: 1;
}

.review-input-section {
  margin-bottom: 0;
}

.review-textarea {
  width: 100%;
}

.wizard-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 16px;
  border-top: 1px solid var(--border, #ebeef5);
}

.wizard-actions-right {
  display: flex;
  gap: 8px;
}

/* ===== 自定义折叠卡片 ===== */
.collapse-card {
  margin-bottom: 16px;
  border: 1px solid var(--border, #ebeef5);
  border-radius: 6px;
  overflow: hidden;
}

.collapse-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  background: #f5f7fa;
  cursor: pointer;
  user-select: none;
}

.collapse-card__title {
  font-size: 14px;
  font-weight: 600;
}

.collapse-card__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.collapse-card__arrow {
  transition: transform 0.25s;
  font-size: 14px;
}

.collapse-card__arrow.is-expanded {
  transform: rotate(180deg);
}

.collapse-card__body {
  padding: 16px;
}

/* ===== 盈亏趋势图 ===== */
.drawdown-chart {
  width: 100%;
}

/* ===== 上一条记录 ===== */
.previous-record {
  margin-bottom: 16px;
  padding: 12px;
  background: #fafafa;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}

.previous-record-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prev-stock-info {
  display: flex;
  align-items: center;
  gap: 6px;
}

.prev-stock-name {
  font-weight: 500;
  font-size: 14px;
}

.prev-review-title {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  margin-left: 4px;
}

.prev-review-time {
  font-size: 11px;
  color: #c0c4cc;
  margin-left: auto;
}

.prev-loading {
  font-size: 13px;
  color: #c0c4cc;
}

.prev-note {
  font-size: 13px;
  color: var(--text-secondary, #909399);
  line-height: 1.5;
}

.prev-note.empty {
  color: #c0c4cc;
  font-style: italic;
}

.prev-note-label {
  color: var(--text-secondary, #909399);
}

/* ========== 档位卡片：双行显示推荐/实际档位 ========== */
.grid-tier-metric .metric-value-multi {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tier-row {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  line-height: 1.4;
}
.tier-tag {
  display: inline-block;
  padding: 0 4px;
  font-size: 11px;
  color: var(--el-color-info);
  background-color: var(--el-color-info-light-9);
  border-radius: 2px;
  flex-shrink: 0;
}
.tier-value {
  font-weight: 500;
}

/* ========== 锁定提示：值后追加红色文字（持仓数量/总价卡片） ========== */
.lock-tip-text {
  display: inline-block;
  margin-left: 4px;
  padding: 0 4px;
  font-size: 11px;
  color: var(--el-color-danger);
  background-color: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-5);
  border-radius: 2px;
  line-height: 1.4;
}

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