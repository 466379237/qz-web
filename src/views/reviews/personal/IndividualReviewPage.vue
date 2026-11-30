<template>
  <!-- 环节2：个股逐股复盘（个股进度与股票切换栏仅在本环节展示）
       AI 总览未完成时锁定（与原单页行为一致，重试入口经 store.retryAiAnalysis） -->
  <div v-if="!canPersonalReview" class="personal-review-locked">
    <el-empty description="AI 总览尚未完成，完成后即可开始个人复盘" :image-size="72">
      <el-button type="primary" :loading="store.aiRetryLoading" @click="store.retryAiAnalysis">
        重新生成 AI 分析
      </el-button>
    </el-empty>
  </div>

  <div v-else>
    <el-progress
      :percentage="progress"
      :stroke-width="8"
      :format="() => `${completedCount}/${holdings.length}`"
      class="wizard-progress"
    />

    <!-- 保存状态条：已保存时间 + 本只必填进度（可点击定位）+ 整份进度 -->
    <ReviewStatusBar
      :saved-at="lastSavedAt"
      :fill="currentFillState"
      :progress-text="`${completedCount}/${holdings.length}`"
      @focus="focusRequiredField"
    />
   
    <!-- 股票切换卡片栏（当前股票由 URL stock 参数驱动，切换时实时更新地址栏） -->
    <StockTabBar
      :holdings="holdings"
      :current-index="currentIndex"
      @select="handleTabClick"
    />
 <!-- 需更新止损价推荐卡片：加权随机抽 3 只重点股票，点击跳转该股条件交易 -->
    <StopLossPickCard
      :holdings="holdings"
      :stock-pool-data-map="stockPoolDataMap"
      @pick="handleStopLossPick"
    />
    <div v-if="holdings.length === 0" class="empty-holdings">
      <el-empty description="该复盘没有持股数据，请返回重新创建" />
      <el-button type="primary" @click="handleBack">返回复盘列表</el-button>
    </div>

    <div v-else-if="uneditedHoldings.length === 0 && currentIndex === 0 && !allDraft" class="empty-holdings">
      <el-empty description="所有股票已复盘完成，请点击「完成个人复盘」提交" />
    </div>

    <!-- 个股复盘：持仓信息 / 关联事件 / 关联计划 / 股票评估 / 策略配置 / K线图 / AI复盘 / 股票指标 / 条件交易 / 复盘笔记 -->
    <div v-else-if="currentHolding" class="holding-card">
      <HoldingInfoPanel @adjust-profit="openAdjustHighestProfitDialog" />
      <EventReviewCard />
      <PlanReviewCard />
      <!-- 交易记录 / 基数（P0：检测 + 登记，不阻断复盘） -->
      <BuyPlanReviewCard />
      <StockAssessmentCard />
      <StrategyConfigCard />
      <KlineChartCard />
      <AiReviewCard />
      <ConditionTradingCard />
      <IndicatorCard />
     
      <ReviewTrajectoryCard />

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
          <!-- 暂存：跳过「下一只」门禁校验直接落库当前股票输入（不切股、不改进度状态），下次打开回显 -->
          <el-button
            size="default"
            :loading="staging"
            @click="handleStage"
            v-track="{ target: 'review_draft_save' }"
          >
            <el-icon><Files /></el-icon>
            暂存
          </el-button>
          <el-button type="primary" @click="handleNext" v-if="!allDraft">
            下一只
            <el-icon><ArrowRight /></el-icon>
          </el-button>
          <!-- 全部股票复盘完成后（allDraft），回跳规范逐股界面时也可直接提交 -->
          <el-button
            v-if="allDraft"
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

    <div v-else class="empty-holdings">
      <el-empty description="暂无可见持股数据" />
    </div>
  </div>

  <!-- 右侧悬浮目录：环节2 逐股复盘卡片目录，点击跳转各复盘模块，滚动自动高亮 -->
  <FloatingToc
    v-if="canPersonalReview"
    ref="floatingTocRef"
    :items="tocItems"
    :scroll-delay="300"
    default-collapsed
    @select="handleTocSelect"
  />

  <!-- 添加计划弹框 -->
  <PlanFormDialog
    v-model="showPlanDialog"
    :stock-code="planStock?.stockCode || currentHolding?.stockCode || ''"
    :stock-name="planStock?.stockName || currentHolding?.stockName || ''"
    :default-date="defaultPlanDate"
    :default-content="planDefaultContent"
    :loading="planSubmitting"
    @confirm="handlePlanConfirm"
    @memo="handleMemoConfirm"
  />

  <!-- 计划复盘弹窗 -->
  <ReviewPlanDialog
    v-model="showReviewPlanDialog"
    :plan="currentReviewPlan"
    :submitting="reviewPlanSubmitting"
    @confirm="handleReviewPlanConfirm"
  />

  <!-- 调整最高盈利弹窗（子组件，内部实时预览与提交） -->
  <AdjustProfitDialog v-model="adjustDialogVisible" />

  <!-- 复盘提醒汇总弹窗：进入环节2 / 切股时自动触发的多类提醒（市场状态确认 / 冻结上涨 /
       跌破价格线 / 多模式提醒）合并为一个弹窗分区展示——仅本环节页挂载（源头隔离） -->
  <ReviewRemindersDialog
    v-model="remindersDialogVisible"
    :reminders="pendingReminders"
    :tier-tip="marketStatusTierTip"
    @close="closeRemindersDialog"
    @action="handleReminderAction"
  />

  <!-- 提交门禁问题清单：一次列全「还差什么」，每条可「去修」自动定位 -->
  <ReviewIssueDialog
    v-model="reviewIssueDialogVisible"
    :issues="reviewIssues"
    :action-text="reviewIssueAction"
    :current-code="currentHolding?.stockCode || ''"
    @fix="focusReviewIssue"
  />

  <!-- 卖出做T 聊天式引导：当日卖出但未登记反T首腿时提示，确认后走现有做T 预览/落库 -->
  <DoTSellHintDialog
    v-model="sellHintVisible"
    :hint="sellHintData"
    :stage="sellHintStage"
    :qty="sellHintQty"
    :price="sellHintPrice"
    :preview="sellHintPreview"
    :error="sellHintError"
    :previewing="sellHintPreviewing"
    :submitting="sellHintSubmitting"
    @update:qty="handleSellHintQtyChange"
    @update:price="handleSellHintPriceChange"
    @preview="previewSellHint"
    @submit="submitSellHint"
    @back="backSellHint"
    @dismiss="dismissSellHint"
  />
</template>

<script setup lang="ts">
/**
 * 环节2（个股复盘）页面 —— /reviews/personal/individual?uuid=xxx&stock=000333
 * 个人复盘拆分多路由改造：个股数据（行情/快照/股池表单）仅在本页加载，
 * 复盘提醒汇总弹窗（冻结上涨/跌破价格线/市场状态确认/多模式）仅在本页挂载；
 * 当前股票由 URL stock 参数唯一驱动（切股 = router.replace 更新参数，刷新/分享链接直达该股）。
 */
defineOptions({ name: 'IndividualReviewPage' })

import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, ArrowRight, Check, Files, Plus } from '@element-plus/icons-vue'
import StockTabBar from '@/components/reviews/StockTabBar.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import ReviewPlanDialog from '@/views/plans/ReviewPlanDialog.vue'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { usePersonalReview } from '@/composables/usePersonalReview'
// @ts-ignore - holidays.js 无类型声明
import { getNextWorkingDay } from '@/utils/holidays'
import { isForceLogoutInProgress } from '@/utils/forceLogout'
// 环节2 逐股复盘子卡片（provide/inject 共享上下文，避免逐层透传 props）
import AiReviewCard from '../components/AiReviewCard.vue'
import HoldingInfoPanel from '../components/HoldingInfoPanel.vue'
import KlineChartCard from '../components/KlineChartCard.vue'
import StockAssessmentCard from '../components/StockAssessmentCard.vue'
import StrategyConfigCard from '../components/StrategyConfigCard.vue'
import ConditionTradingCard from '../components/ConditionTradingCard.vue'
import IndicatorCard from '../components/IndicatorCard.vue'
import ReviewTrajectoryCard from '../components/ReviewTrajectoryCard.vue'
import PlanReviewCard from '../components/PlanReviewCard.vue'
import BuyPlanReviewCard from '../components/BuyPlanReviewCard.vue'
import EventReviewCard from '../components/EventReviewCard.vue'
import AdjustProfitDialog from '../components/AdjustProfitDialog.vue'
import ReviewRemindersDialog from '../components/ReviewRemindersDialog.vue'
import ReviewIssueDialog from '../components/ReviewIssueDialog.vue'
import DoTSellHintDialog from '../components/DoTSellHintDialog.vue'
import ReviewStatusBar from '../components/ReviewStatusBar.vue'
import StopLossPickCard from '../components/StopLossPickCard.vue'
import { providePersonalReview } from '../composables/usePersonalReviewContext'
import { useDoTSellHint } from '../composables/useDoTSellHint'
import { useHoldingChangeChatPrompt } from '../composables/useHoldingChangeChatPrompt'
import { useHoldingReconcileCheck } from '../composables/useHoldingReconcileCheck'

/** 环节公共数据/导航经 store；个股域经 usePersonalReview composable */
const store = useReviewFlowStore()
const ctx = usePersonalReview()
providePersonalReview(ctx)

const {
  submitting, holdings, currentIndex, stockPoolDataMap,
  sectionCollapseMap, showPlanDialog, planSubmitting, planDefaultContent, planStock,
  showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
  currentHolding, currentReviewDate,
  canPersonalReview, completedCount, uneditedHoldings, allDraft, progress,
  handleAddPlan, handlePlanConfirm, handleMemoConfirm, handleReviewPlanConfirm,
  handleComplete, handleBack, handleTabClick, handlePrev, handleNext,
  // 暂存（跳过门禁直接落库、不切股、不改进度状态）
  staging, handleStage,
  // 提交门禁问题清单（一次列全 + 逐条定位）
  reviewIssueDialogVisible, reviewIssueAction, reviewIssues, focusReviewIssue,
  // 保存状态条 + 未保存改动标记
  lastSavedAt, currentFillState, noteDirty,
  // 复盘提醒汇总弹窗（多类自动提醒合并展示 + 市场状态档位预览联动）
  pendingReminders, remindersDialogVisible, marketStatusTierTip,
  handleReminderAction, closeRemindersDialog,
  // 需更新止损价推荐卡片跳转
  focusConditionTradingByCode,
} = ctx

/** 添加计划默认日期：复盘日之后的下一个工作日（跳过周末与法定节假日） */
const defaultPlanDate = computed(() => getNextWorkingDay(currentReviewDate.value || undefined))

/* ===== 持股数量较上一交易日变动：聊天窗主动提示（多=正T / 少=反T） =====
 * 为什么不直接弹页面内弹窗：需求要求走全局 AI 聊天窗，确认卡与聊天登记同源；
 * 后端负责判方向与生成确认卡，本页只负责在合适时机触发一次。 */
const { tryPrompt: tryHoldingChangePrompt } = useHoldingChangeChatPrompt({
  stockCode: computed(() => String(currentHolding.value?.stockCode || '')),
  tradeDate: computed(() => String(currentReviewDate.value || '')),
  reviewUuid: computed(() => String(store.reviewId || '')),
  canPrompt: canPersonalReview,
})

/* ===== 持仓做T对账：进入个股页先跑纯规则对账，失衡才提示聊天回复 =====
 * 对账在工作流里执行（0 次大模型），这里只做异步触发与结果分流：
 *   disabled/skipped/balanced → 不打扰；unbalanced → 交给聊天窗发总结；
 *   接口异常 → 回退旧检测（持股变动提示 → 卖出做T弹窗），保证不丢能力。 */
const { check: runReconcile } = useHoldingReconcileCheck()

async function runReconcileThenPrompt(delay = 200) {
  const code = String(currentHolding.value?.stockCode || '')
  const date = String(currentReviewDate.value || '')
  if (!canPersonalReview.value || !/^\d{6}$/.test(code) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return
  const result = await runReconcile(code, date)
  if (!result || result.error) {
    // 对账不可用：回退旧检测，延迟避让提醒汇总弹窗
    scheduleHoldingChangePrompt(1800)
    return
  }
  if (result.disabled || result.skipped || result.balanced) return
  scheduleHoldingChangePrompt(delay)
}

/* ===== 卖出做T 聊天式引导：当日卖出但未登记反T首腿时提示 =====
 * 检测失败静默，不影响复盘主流程；用户忽略/登记成功后在本地记住，避免重复打扰。 */
const sellHintStockCode = computed(() => String(currentHolding.value?.stockCode || ''))
const sellHintTradeDate = computed(() => String(currentReviewDate.value || ''))
const sellHintReviewUuid = computed(() => String(store.reviewId || ''))
const {
  visibleRef: sellHintVisible,
  hintRef: sellHintData,
  stageRef: sellHintStage,
  qtyRef: sellHintQty,
  priceRef: sellHintPrice,
  previewRef: sellHintPreview,
  errorRef: sellHintError,
  previewingRef: sellHintPreviewing,
  submittingRef: sellHintSubmitting,
  maybeCheck: checkSellHint,
  preview: previewSellHint,
  submit: submitSellHint,
  back: backSellHint,
  dismiss: dismissSellHint,
  close: closeSellHint,
} = useDoTSellHint({
  stockCode: sellHintStockCode,
  tradeDate: sellHintTradeDate,
  reviewUuid: sellHintReviewUuid,
})

/** 数量输入：弹窗只负责上报，状态仍由 composable 统一维护 */
function handleSellHintQtyChange(value: number) {
  sellHintQty.value = value
  // 预览后改数量会让预览结论失真，退回引导步骤重新预览
  if (sellHintStage.value === 'preview') backSellHint()
}

/** 卖出价输入：快照差值场景没有真实成交价，允许用户改成实际卖出价 */
function handleSellHintPriceChange(value: number) {
  sellHintPrice.value = value
  if (sellHintStage.value === 'preview') backSellHint()
}

/** 延迟触发句柄：与提醒汇总弹窗（1.5s 收集窗口）错峰，避免弹窗/聊天窗叠加 */
let holdingPromptTimer: number | null = null

/**
 * 触发持股变动聊天提示：复盘提醒汇总弹窗打开时先挂起，关闭后再触发；
 * 聊天侧未处理（未启用 / 接口失败）时才回退到原卖出做T 弹窗兜底，避免双提示。
 */
function scheduleHoldingChangePrompt(delay = 1800) {
  if (holdingPromptTimer !== null) window.clearTimeout(holdingPromptTimer)
  holdingPromptTimer = window.setTimeout(async () => {
    holdingPromptTimer = null
    if (remindersDialogVisible.value) return
    const result = await tryHoldingChangePrompt()
    if (result === 'none') void checkSellHint()
  }, delay)
}

/** 切股/切复盘日：先收起上一只的引导，再跑对账（失衡才提示） */
watch([sellHintStockCode, sellHintTradeDate], ([code], [prevCode]) => {
  if (sellHintVisible.value && code !== prevCode) closeSellHint()
  void runReconcileThenPrompt()
}, { immediate: true })

/** 提醒汇总弹窗关闭后再补一次检测（打开期间被挂起的提示） */
watch(remindersDialogVisible, (visible) => {
  if (!visible) void runReconcileThenPrompt(200)
})

/**
 * 需更新止损价推荐卡片点击：跳转到该股票的条件交易页签（切换 + 展开 + 滚动）
 */
function handleStopLossPick(payload: { code: string }) {
  focusConditionTradingByCode(payload.code)
}

/** 状态条上的必填项点击：复用问题清单的定位能力（展开卡片 + 滚动到锚点） */
function focusRequiredField(key: string) {
  focusReviewIssue({ key, anchor: key, stockCode: currentHolding.value?.stockCode || '', reason: '' })
}

/* ===== 未保存改动保护：路由离开 + 关闭/刷新浏览器都拦一道 =====
 * 原先切侧边栏或关页签，没点「暂存/下一只」的笔记直接丢，用户毫无感知。 */
onBeforeRouteLeave(async () => {
  // 11:30 强制退出是系统行为，不能弹「未保存」把人留在页面上
  if (!noteDirty.value || isForceLogoutInProgress()) return true
  try {
    await ElMessageBox.confirm(
      '这一只的复盘笔记有改动还没保存，离开后会丢失。',
      '有未保存的改动',
      { confirmButtonText: '仍然离开', cancelButtonText: '留下继续编辑', type: 'warning' },
    )
    return true
  } catch {
    return false
  }
})

function handleBeforeUnload(e: BeforeUnloadEvent) {
  if (!noteDirty.value || isForceLogoutInProgress()) return
  e.preventDefault()
  e.returnValue = ''
}

onMounted(() => window.addEventListener('beforeunload', handleBeforeUnload))
onUnmounted(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  if (holdingPromptTimer !== null) window.clearTimeout(holdingPromptTimer)
})

/**
 * 悬浮目录项：key 对应页面锚点 data-toc-key，label 为目录显示名（环节2 逐股复盘卡片目录）
 */
const tocItems = computed(() => [
  { key: 'aiReview', label: 'AI 复盘总览' },
  { key: 'holding', label: '持仓信息' },
  { key: 'eventTracking', label: '关联事件' },
  { key: 'planReview', label: '关联计划' },
  { key: 'assessment', label: '股票评估' },
  { key: 'strategyConfig', label: '策略配置' },
  { key: 'kline', label: '指标图' },
  { key: 'stockAiReview', label: 'AI 复盘' },
  { key: 'indicator', label: '股票指标' },
  { key: 'conditionTrading', label: '条件交易' },
  { key: 'reviewNotes', label: '复盘轨迹' },
])
const floatingTocRef = ref()

/**
 * 点击目录项：折叠卡片先自动展开；滚动由 FloatingToc（scrollDelay=300）负责
 * @param key 目录项 key（即锚点 data-toc-key）
 */
function handleTocSelect(key: string) {
  // 持仓信息为非折叠模块，无需展开
  if (key === 'holding') return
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
  /* 固定在内容区底部：卡片收起后列表变短、卡片很多时列表变长，
     操作按钮始终在视野内，不用为了点「下一只」再滑到底 */
  position: sticky;
  bottom: 0;
  z-index: 30;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 6px;
  background: var(--bg-card, #fff);
  border-top: 1px solid var(--border, var(--border));
  border-radius: 0 0 6px 6px;
  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.07);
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

/* 悬浮目录跳转的模块锚点：落点需避开吸顶条再留空隙（与原页口径一致） */
[data-toc-key] {
  scroll-margin-top: 240px;
}
</style>
