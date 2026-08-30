<template>
  <div class="personal-review-page">

    <div v-if="loading" class="loading-state">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else-if="!review" class="empty-state">
      <el-empty description="复盘记录不存在" />
    </div>

    <div v-else class="wizard-body">
      <div class="wizard-container">
        <div class="header-left">
          <el-button link @click="handleBack">
            <el-icon><ArrowLeft /></el-icon>
            返回列表
          </el-button>
        </div>

        <!-- AI 复盘总览 -->
        <AiReviewOverview />

        <!-- 渠道商股票确认前置步骤：新建复盘流程首先展示，确认后进入个人复盘（期间上方 AI 总览并行展示进度） -->
        <ChannelConfirmStep
          v-if="channelConfirmMode"
          data-toc-key="channelConfirm"
          :check="channelHoldingCheck"
          :loading="channelHoldingCheckLoading"
          @confirm="exitChannelConfirmMode"
          @add-stock="handleAddChannelStock"
          @remove-stock="removeChannelStock"
        />

        <!-- 个人复盘向导：须等 AI 总览完成后方可操作 -->
        <div v-else-if="!canPersonalReview" class="personal-review-locked">
          <el-empty description="AI 总览尚未完成，完成后即可开始个人复盘" :image-size="72">
            <el-button type="primary" :loading="aiRetryLoading" @click="retryAiAnalysis">
              重新生成 AI 分析
            </el-button>
          </el-empty>
        </div>
        <template v-else>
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

          <div v-else-if="uneditedHoldings.length === 0 && currentIndex === 0 && !allDraft" class="empty-holdings">
            <el-empty description="所有股票已复盘完成，请点击「完成个人复盘」提交" />
          </div>

          <!-- 关注股购入检查：全部持股草稿完成后展示 -->
          <div v-else-if="allDraft" class="watchlist-purchase-phase" data-toc-key="watchlistPurchase">
            <WatchlistPurchaseCheck
              :check="watchlistPurchaseCheck"
              :loading="purchaseCheckLoading"
              :ai-loading="purchaseCheckAiLoading"
              :saving="purchaseCheckSaving"
              @run-ai="runWatchlistPurchaseAi"
              @update:item="updatePurchaseCheckItem"
              @confirm="confirmWatchlistPurchaseCheck"
            />
            <!-- 渠道商持仓检查：关注股购入检查确认后展示 -->
            <ChannelHoldingCheck
              v-if="purchaseCheckConfirmed"
              data-toc-key="channelHoldingCheck"
              :check="channelHoldingCheck"
              :loading="channelHoldingCheckLoading"
              :ai-loading="channelHoldingCheckAiLoading"
              :saving="channelHoldingCheckSaving"
              @run-ai="runChannelHoldingCheckAiMethod"
              @update:item="updateChannelHoldingCheckItem"
              @confirm="confirmChannelHoldingCheck"
              @add-stock="handleAddChannelStock"
            />
            <div class="wizard-actions">
              <el-button @click="handleBack">
                <el-icon><ArrowLeft /></el-icon>
                返回
              </el-button>
              <div class="wizard-actions-right">
                <el-button
                  type="success"
                  @click="handleComplete"
                  :loading="submitting"
                >
                  <el-icon><Check /></el-icon>
                  完成个人复盘
                </el-button>
              </div>
            </div>
          </div>

          <!-- 个股复盘：持仓信息 / AI复盘+评估 / 策略配置 / 条件交易 / 渠道商参考 / 股票指标 / 复盘笔记 / 关联计划 / 关联事件 -->
          <div v-else-if="currentHolding" class="holding-card">
            <HoldingInfoPanel @adjust-profit="openAdjustHighestProfitDialog" />
            <StockAssessmentCard />
            <StrategyConfigCard />
            <ConditionTradingCard />
            <ChannelRefCard />
            <IndicatorCard />
            <ReviewNotesCard />
            <PlanReviewCard />
            <EventReviewCard />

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
              </div>
            </div>
          </div>
        </template>
      </div>

      <!-- 右侧悬浮目录：点击跳转各复盘模块，滚动自动高亮当前模块 -->
      <FloatingToc
        ref="floatingTocRef"
        :items="tocItems"
        :scroll-delay="300"
        @select="handleTocSelect"
      />
    </div>
  </div>

  <!-- 添加计划弹框 -->
  <PlanFormDialog
    v-model="showPlanDialog"
    :stock-code="currentHolding?.stockCode || ''"
    :stock-name="currentHolding?.stockName || ''"
    :default-date="defaultPlanDate"
    :default-content="planDefaultContent"
    :loading="planSubmitting"
    @confirm="handlePlanConfirm"
  />

  <!-- 计划复盘弹窗 -->
  <ReviewPlanDialog
    v-model="showReviewPlanDialog"
    :plan="currentReviewPlan"
    :submitting="reviewPlanSubmitting"
    @confirm="handleReviewPlanConfirm"
  />

  <!-- 渠道商新增股票弹窗：标题携带渠道商名称，明确操作对象 -->
  <ChannelStockDialog
    v-model="addStockDialogVisible"
    :channel-name="addStockChannelName"
    :loading="addStockSaving"
    @confirm="handleAddStockConfirm"
  />

  <!-- 调整最高盈利弹窗（子组件，内部实时预览与提交） -->
  <AdjustProfitDialog v-model="adjustDialogVisible" />
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewPersonal' })

import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowLeft, ArrowRight, Check, Plus } from '@element-plus/icons-vue'
import StockTabBar from '@/components/reviews/StockTabBar.vue'
import WatchlistPurchaseCheck from '@/components/reviews/WatchlistPurchaseCheck.vue'
import ChannelHoldingCheck from '@/components/reviews/ChannelHoldingCheck.vue'
import ChannelConfirmStep from '@/components/reviews/ChannelConfirmStep.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import ReviewPlanDialog from '@/views/plans/ReviewPlanDialog.vue'
import ChannelStockDialog from '@/components/investment/ChannelStockDialog.vue'
// @ts-ignore - ChannelStockDialog 类型导出
import type { ChannelStockFormData } from '@/components/investment/ChannelStockDialog.vue'
import { isChannelStockSource } from '@/constants/strategyConfig'
import { addChannelStock } from '@/api/channel'
import { usePersonalReview } from '@/composables/usePersonalReview'
// @ts-ignore - holidays.js 无类型声明
import { getNextWorkingDay } from '@/utils/holidays'
// 页面拆分子组件（拆分计划步骤 6）
import AiReviewOverview from './components/AiReviewOverview.vue'
import HoldingInfoPanel from './components/HoldingInfoPanel.vue'
import StockAssessmentCard from './components/StockAssessmentCard.vue'
import StrategyConfigCard from './components/StrategyConfigCard.vue'
import ConditionTradingCard from './components/ConditionTradingCard.vue'
import ChannelRefCard from './components/ChannelRefCard.vue'
import IndicatorCard from './components/IndicatorCard.vue'
import ReviewNotesCard from './components/ReviewNotesCard.vue'
import PlanReviewCard from './components/PlanReviewCard.vue'
import EventReviewCard from './components/EventReviewCard.vue'
import AdjustProfitDialog from './components/AdjustProfitDialog.vue'
import { providePersonalReview } from './composables/usePersonalReviewContext'
import { buildCurrentAiAssessment } from './reviewFormatters'

/**
 * core composable 组装结果：
 * 1) provide 给页面私有子组件（usePersonalReviewContext 取用，避免 props 爆炸）
 * 2) 页面自身模板仍直接解构使用（检查项/弹窗/导航等编排职责留在页面）
 */
const ctx = usePersonalReview()
providePersonalReview(ctx)

const {
  loading, submitting, aiRetryLoading, review, holdings, currentIndex,
  sectionCollapseMap, showPlanDialog, planSubmitting, planDefaultContent,
  showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
  strategyForm,
  currentHolding, currentReviewDate, aiReviewResult, officialQuote,
  canPersonalReview, completedCount, uneditedHoldings, allDraft, progress,
  watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading, purchaseCheckSaving,
  purchaseCheckConfirmed,
  channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading, channelHoldingCheckSaving,
  runWatchlistPurchaseAi, updatePurchaseCheckItem, confirmWatchlistPurchaseCheck,
  runChannelHoldingCheckAiMethod, updateChannelHoldingCheckItem, confirmChannelHoldingCheck,
  refreshChannelHoldingCheck,
  channelConfirmMode, exitChannelConfirmMode, removeChannelStock,
  retryAiAnalysis,
  handleAddPlan, handlePlanConfirm, handleReviewPlanConfirm,
  handleComplete, handleBack, handleTabClick, handlePrev, handleNext,
} = ctx

/** 添加计划默认日期：复盘日之后的下一个工作日（跳过周末与法定节假日） */
const defaultPlanDate = computed(() => getNextWorkingDay(currentReviewDate.value || undefined))

/**
 * 悬浮目录项：key 对应页面锚点 data-toc-key，label 为目录显示名
 * 渠道商参考仅渠道商来源展示；单股「AI 复盘」仅有评估结果时展示
 */
const tocItems = computed(() => {
  if (allDraft.value) {
    const items = [
      { key: 'aiReview', label: 'AI 复盘总览' },
      { key: 'watchlistPurchase', label: '关注股购入检查' },
    ]
    // 渠道商持仓检查：关注股购入检查确认后展示时加入目录
    if (purchaseCheckConfirmed.value) {
      items.push({ key: 'channelHoldingCheck', label: '渠道商持仓检查' })
    }
    return items
  }
  const items = [
    { key: 'aiReview', label: 'AI 复盘总览' },
    { key: 'holding', label: '持仓信息' },
    { key: 'stockAiReview', label: 'AI 复盘' },
    { key: 'assessment', label: '股票评估' },
    { key: 'strategyConfig', label: '策略配置' },
    { key: 'conditionTrading', label: '条件交易' },
    { key: 'channelRef', label: '渠道商参考' },
    { key: 'indicator', label: '股票指标' },
    { key: 'reviewNotes', label: '复盘笔记' },
    { key: 'planReview', label: '关联计划' },
    { key: 'eventTracking', label: '关联事件' },
  ]
  const hasAiAssessment = !!buildCurrentAiAssessment(currentHolding.value, aiReviewResult.value, officialQuote.value)
  return items.filter((i) => {
    if (i.key === 'channelRef') return isChannelStockSource(strategyForm.stockSource)
    if (i.key === 'stockAiReview') return hasAiAssessment
    return true
  })
})
const floatingTocRef = ref()

/**
 * 点击目录项：折叠卡片先自动展开；滚动由 FloatingToc（scrollDelay=300）负责
 * @param key 目录项 key（即锚点 data-toc-key）
 */
function handleTocSelect(key: string) {
  // 非折叠模块无需展开（持仓信息 / 单股 AI 复盘）
  if (key === 'holding' || key === 'stockAiReview') return
  if (sectionCollapseMap[key] === false) {
    sectionCollapseMap[key] = true
  }
}

// 切换股票或目录项变化后，刷新悬浮目录高亮位置
watch(() => currentHolding.value, () => {
  floatingTocRef.value?.refresh()
})
watch(tocItems, () => {
  floatingTocRef.value?.refresh()
})

/* ===== 渠道商新增股票弹窗（渠道商持仓检查面板内） ===== */

const addStockDialogVisible = ref(false)
const addStockChannelId = ref<number | null>(null)
/** 当前正在操作的渠道商名称（弹窗标题展示，明确操作对象） */
const addStockChannelName = ref('')
const addStockSaving = ref(false)

/** 打开渠道商新增股票弹窗（记录渠道商 id 与名称） */
function handleAddChannelStock(channelId: number, channelName: string) {
  addStockChannelId.value = channelId
  addStockChannelName.value = channelName || ''
  addStockDialogVisible.value = true
}

/**
 * 提交渠道商新增股票：组件已完成妙想校验与回填，直接落库并刷新
 */
async function handleAddStockConfirm(data: ChannelStockFormData) {
  if (!addStockChannelId.value) return
  addStockSaving.value = true
  try {
    await addChannelStock(addStockChannelId.value, {
      stockCode: data.stockCode.trim(),
      stockName: data.stockName.trim(),
      buyRange: data.buyRange.trim() || undefined,
      stopLossRange: data.stopLossRange.trim() || undefined,
      position: data.position.trim() || undefined,
      note: data.note.trim() || undefined,
    })
    ElMessage.success('已添加，请对新增股票进行 AI 分析')
    addStockDialogVisible.value = false
    // 强制刷新合并：新股票立即出现在对应渠道商分组
    await refreshChannelHoldingCheck()
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    addStockSaving.value = false
  }
}

/* ===== 调整最高盈利弹窗（子组件 AdjustProfitDialog） ===== */

const adjustDialogVisible = ref(false)

/** 持仓指标网格「调整」按钮回调：有股票代码时打开弹窗（初始化由弹窗内部完成） */
function openAdjustHighestProfitDialog() {
  if (!currentHolding.value?.stockCode) {
    ElMessage.warning('请先选择一只股票')
    return
  }
  adjustDialogVisible.value = true
}
</script>

<style scoped>
.personal-review-page {
  padding: 10px;
  margin: 0 auto;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.loading-state,
.empty-state {
  margin-top: 40px;
}

.wizard-container {
  background: var(--bg-card, #fff);
  border-radius: 8px;
  padding: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

/* 悬浮目录跳转的模块锚点，滚动落点与容器顶部保持 16px 留白
   （子组件内部的锚点由各组件 @import collapseCard.css 覆盖） */
[data-toc-key] {
  scroll-margin-top: 16px;
}

.wizard-progress {
  margin-bottom: 12px;
}

.empty-holdings {
  text-align: center;
  padding: 40px 0;
}

.holding-card {
  margin-top: 8px;
}

.wizard-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 8px;
  border-top: 1px solid var(--border, var(--border));
}

.wizard-actions-right {
  display: flex;
  gap: 8px;
}

.personal-review-locked {
  margin-top: 8px;
  padding: 12px 0;
  background: var(--el-fill-color-blank, #fff);
  border-radius: 8px;
}
</style>
