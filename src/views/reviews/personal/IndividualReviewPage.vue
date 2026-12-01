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

    <!-- 个股复盘：持仓信息 / 关联事件 / 关联计划 / 条件单（含条件交易配置）/ 策略配置 / K线图 / AI复盘 / 股票指标 / 复盘笔记 -->
    <div v-else-if="currentHolding" class="holding-card">
      <HoldingInfoPanel @adjust-profit="openAdjustHighestProfitDialog" />
      <EventReviewCard />
      <PlanReviewCard />
      <!-- 条件单 / 基数（P0：检测 + 登记，不阻断复盘） -->
      <BuyPlanReviewCard />
      <StrategyConfigCard />
      <KlineChartCard />
      <AiReviewCard />
      <!-- 条件交易已并入上方「条件单」卡片，这里不再单独成卡 -->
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

</template>

<script setup lang="ts">
/**
 * 环节2（个股复盘）页面 —— /reviews/personal/individual?uuid=xxx&stock=000333
 * 个人复盘拆分多路由改造：个股数据（行情/快照/股池表单）仅在本页加载，
 * 复盘提醒汇总弹窗（冻结上涨/跌破价格线/市场状态确认/多模式）仅在本页挂载；
 * 当前股票由 URL stock 参数唯一驱动（切股 = router.replace 更新参数，刷新/分享链接直达该股）。
 */
defineOptions({ name: 'IndividualReviewPage' })

import { ref, computed, watch, onMounted, onUnmounted, onActivated } from 'vue'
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
import StrategyConfigCard from '../components/StrategyConfigCard.vue'
import IndicatorCard from '../components/IndicatorCard.vue'
import ReviewTrajectoryCard from '../components/ReviewTrajectoryCard.vue'
import PlanReviewCard from '../components/PlanReviewCard.vue'
import BuyPlanReviewCard from '../components/BuyPlanReviewCard.vue'
import EventReviewCard from '../components/EventReviewCard.vue'
import AdjustProfitDialog from '../components/AdjustProfitDialog.vue'
import ReviewRemindersDialog from '../components/ReviewRemindersDialog.vue'
import ReviewIssueDialog from '../components/ReviewIssueDialog.vue'
import ReviewStatusBar from '../components/ReviewStatusBar.vue'
import StopLossPickCard from '../components/StopLossPickCard.vue'
import { providePersonalReview } from '../composables/usePersonalReviewContext'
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
const { tryPrompt: tryHoldingChangePrompt, invalidateForStock } = useHoldingChangeChatPrompt({
  stockCode: computed(() => String(currentHolding.value?.stockCode || '')),
  tradeDate: computed(() => String(currentReviewDate.value || '')),
  reviewUuid: computed(() => String(store.reviewId || '')),
  canPrompt: canPersonalReview,
})

/* ===== 持仓做T对账：进入个股页先跑纯规则对账，失衡才提示聊天回复 =====
 * 对账在工作流里执行（0 次大模型），这里只做异步触发与结果分流：
 *   disabled/skipped/balanced → 不打扰；unbalanced → 交给聊天窗发总结；
 *   接口异常 → 仍尝试聊天询问（聊天是唯一提示出口，不再弹页面内做T窗）。 */
const { check: runReconcile } = useHoldingReconcileCheck()

/** 当前股票/复盘日：提示链路统一从这里取，切股、切复盘日都靠它驱动 */
const promptStockCode = computed(() => String(currentHolding.value?.stockCode || ''))
const promptTradeDate = computed(() => String(currentReviewDate.value || ''))

async function runReconcileThenPrompt(delay = 200) {
  const code = promptStockCode.value
  const date = promptTradeDate.value
  if (!canPersonalReview.value || !/^\d{6}$/.test(code) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return
  const result = await runReconcile(code, date)
  if (!result || result.error) {
    // 对账不可用：仍走聊天询问，延迟避让提醒汇总弹窗
    scheduleHoldingChangePrompt(1800)
    return
  }
  if (result.disabled || result.skipped || result.balanced) return
  // 对账已明确失衡：忽略本地「已处理」标记，由服务端按最新差额决定是否重新询问
  scheduleHoldingChangePrompt(delay, true)
}

/** 延迟触发句柄：与提醒汇总弹窗（1.5s 收集窗口）错峰，避免弹窗/聊天窗叠加 */
let holdingPromptTimer: number | null = null

/**
 * 触发持股变动聊天提示：复盘提醒汇总弹窗打开时先挂起，关闭后再触发；
 * 提示只走全局 AI 聊天窗（chat/proactive/holding-change），不再回退页面内做T弹窗，避免双提示。
 */
function scheduleHoldingChangePrompt(delay = 1800, force = false) {
  if (holdingPromptTimer !== null) window.clearTimeout(holdingPromptTimer)
  holdingPromptTimer = window.setTimeout(async () => {
    holdingPromptTimer = null
    if (remindersDialogVisible.value) return
    await tryHoldingChangePrompt({ force })
  }, delay)
}

/** 切股/切复盘日：作废上一只股票的待确认卡，再跑对账（失衡才走聊天询问） */
watch([promptStockCode, promptTradeDate], ([code], [prevCode]) => {
  // 只作废「离开的那只股票」的卡：切走中兴通讯 → 清中兴通讯的卡；切回来再重新询问、重新输入。
  if (prevCode && /^\d{6}$/.test(String(prevCode)) && prevCode !== code) {
    void invalidateForStock(String(prevCode)).finally(() => runReconcileThenPrompt())
    return
  }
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
 * keep-alive 页面从别的页签切回来时补一次对账 + 询问
 *
 * 场景：在「日内做T」页删掉一条记录后再切回复盘页——组件没有重新挂载，
 * 切股 watch 也不会触发，不补这一下就看不到「持股重新失衡」的询问。
 * 服务端会按最新差额去重，不会每次都重复发消息。
 */
let reviewActivatedOnce = false
onActivated(() => {
  // 首次激活与 onMounted / immediate watch 重叠，跳过；之后再进来才补
  if (!reviewActivatedOnce) {
    reviewActivatedOnce = true
    return
  }
  void runReconcileThenPrompt(400)
})

/**
 * 悬浮目录项：key 对应页面锚点 data-toc-key，label 为目录显示名（环节2 逐股复盘卡片目录）
 */
const tocItems = computed(() => [
  { key: 'aiReview', label: 'AI 复盘总览' },
  { key: 'holding', label: '持仓信息' },
  { key: 'eventTracking', label: '关联事件' },
  { key: 'planReview', label: '关联计划' },
  { key: 'strategyConfig', label: '策略配置' },
  { key: 'kline', label: '指标图' },
  { key: 'stockAiReview', label: 'AI 复盘' },
  { key: 'indicator', label: '股票指标' },
  // 条件单卡片（含条件交易配置）：原独立「条件交易」卡已并入
  { key: 'buyPlan', label: '条件单' },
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
  // 条件单卡片的展开状态在本组件内部，用事件通知它展开
  if (key === 'buyPlan') {
    try { window.dispatchEvent(new CustomEvent('qz:expand-buy-plan')) } catch { /* ignore */ }
    return
  }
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
