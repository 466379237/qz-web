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
    <ReviewWorkspaceHeader
      :holdings="holdings"
      :current-holding="currentHolding"
      :current-index="currentIndex"
      :completed-count="completedCount"
      :review-date="currentReviewDate"
      :saved-at="lastSavedAt"
      :saving="staging || submitting"
      :dirty="noteDirty"
      :dirty-ids="dirtyIds"
      :fill-items="currentFillState.items"
      :pending-count="pendingTaskCount"
      @select="handleTabClick"
      @issues="openCurrentIssues"
    />

    <nav class="review-module-nav" aria-label="复盘模块导航">
      <button
        v-for="module in reviewModules"
        :key="module.key"
        type="button"
        class="review-module-nav__item"
        :class="{ 'is-active': activeModule === module.key }"
        @click="handleModuleSelect(module.key)"
      >
        {{ module.label }}
        <span v-if="module.key === 'risk' && pendingTaskCount" class="review-module-nav__badge">{{ pendingTaskCount }}</span>
      </button>
    </nav>

    <div v-if="holdings.length === 0" class="empty-holdings">
      <el-empty description="该复盘没有持股数据，请返回重新创建" />
      <el-button type="primary" @click="handleBack">返回复盘列表</el-button>
    </div>

    <div v-else-if="uneditedHoldings.length === 0 && currentIndex === 0 && !allDraft" class="empty-holdings">
      <el-empty description="所有股票已复盘完成，请点击「完成个人复盘」提交" />
    </div>

    <div v-else-if="currentHolding" class="review-workspace">
      <div class="review-workspace__main">
        <section id="review-module-overview" class="review-module" data-review-module="overview">
          <div class="review-module__heading">
            <div>
              <h3>复盘总览</h3>
              <p>先看持仓与 AI 结论，再进入计划、交易和笔记。</p>
            </div>
          </div>
          <!-- 渠道商股票已被取消警示（环节1 确认后检测：来源已自动调整为「不再持有」） -->
          <el-alert
            v-if="currentHolding?.channelCancelled"
            class="channel-cancelled-alert"
            type="warning"
            :closable="false"
            show-icon
            title="该渠道商股票已被取消，股票来源已调整为「不再持有」"
          />
          <HoldingInfoPanel @adjust-profit="openAdjustHighestProfitDialog" />
          <AiReviewCard />
          <KlineChartCard />
        </section>

        <section id="review-module-plans" class="review-module" data-review-module="plans">
          <div class="review-module__heading">
            <div>
              <h3>计划与事件</h3>
              <p>处理关联计划与事件，新增计划入口集中在这里。</p>
            </div>
            <el-button type="primary" plain @click="handleAddPlan">
              <el-icon><Plus /></el-icon>
              添加计划
            </el-button>
          </div>
          <PlanReviewCard />
          <EventReviewCard />
        </section>

        <section id="review-module-risk" class="review-module" data-review-module="risk">
          <div class="review-module__heading">
            <div>
              <h3>交易与风控</h3>
              <p>条件单记录与条件交易配置分开管理，策略参数在配置页签维护。</p>
            </div>
          </div>
          <!-- 三号战法 v9：按最新日K给出今日信号与挂单建议（只读，不自动下单） -->
          <StrategyV9Card
            :stock-code="String(currentHolding?.stockCode || '')"
            :stock-name="String(currentHolding?.stockName || '')"
          />
          <StopLossPickCard
            :holdings="holdings"
            :stock-pool-data-map="stockPoolDataMap"
            @pick="handleStopLossPick"
          />
          <BuyPlanReviewCard />
          <StrategyConfigCard />
        </section>

        <section id="review-module-notes" class="review-module" data-review-module="notes">
          <div class="review-module__heading">
            <div>
              <h3>指标与笔记</h3>
              <p>完成本只必填指标与复盘轨迹，保存后可继续下一只。</p>
            </div>
          </div>
          <IndicatorCard />
          <ReviewTrajectoryCard />
        </section>

        <div class="wizard-actions">
          <el-button text :disabled="currentIndex === 0" @click="handlePrev">
            <el-icon><ArrowLeft /></el-icon>
            上一只
          </el-button>
          <div class="wizard-actions-right">
            <el-button :loading="staging" :disabled="submitting" @click="handleStage" v-track="{ target: 'review_draft_save' }">
              <el-icon><Files /></el-icon>
              保存草稿
            </el-button>
            <el-button v-if="!allDraft" type="primary" :loading="submitting" :disabled="staging" @click="handleNext">
              完成本只并下一只
              <el-icon><ArrowRight /></el-icon>
            </el-button>
            <el-button v-else type="success" :loading="submitting" :disabled="staging" @click="handleComplete">
              <el-icon><Check /></el-icon>
              完成个人复盘
            </el-button>
          </div>
        </div>
      </div>

      <aside class="review-workspace__aside">
        <div class="review-workspace__aside-head">
          <strong>本只待办</strong>
          <span>{{ currentFillState.done }}/{{ currentFillState.total }}</span>
        </div>
        <button
          v-for="item in currentFillState.items"
          :key="item.key"
          type="button"
          class="review-task"
          :class="{ 'is-done': item.done }"
          @click="focusRequiredField(item.key)"
        >
          <span class="review-task__mark">{{ item.done ? '✓' : '○' }}</span>
          <span>{{ item.label }}</span>
          <span class="review-task__action">{{ item.done ? '查看' : '去填写' }}</span>
        </button>
        <div v-if="pendingReminders.some((item) => !item.handled)" class="review-workspace__aside-alert">
          <span>有 {{ pendingReminders.filter((item) => !item.handled).length }} 条行情或策略提醒</span>
          <el-button type="warning" link @click="openReminders">查看提醒</el-button>
        </div>
        <div v-if="pendingTaskCount" class="review-workspace__aside-alert">
          <span>还有 {{ pendingTaskCount }} 项交易风控问题需要处理</span>
          <el-button type="warning" link @click="openCurrentIssues">查看并定位</el-button>
        </div>
      </aside>
    </div>

    <div v-else class="empty-holdings">
      <el-empty description="暂无可见持股数据" />
    </div>
  </div>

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
import ReviewWorkspaceHeader from '../components/ReviewWorkspaceHeader.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import ReviewPlanDialog from '@/views/plans/ReviewPlanDialog.vue'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { useChatStore } from '@/stores/chat'
import { useLayoutStore } from '@/stores/layout'
import { usePersonalReview } from '@/composables/usePersonalReview'
import { usePortfolioRisk } from '@/composables/usePortfolioRisk'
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
import StopLossPickCard from '../components/StopLossPickCard.vue'
import StrategyV9Card from '../components/StrategyV9Card.vue'
import { providePersonalReview } from '../composables/usePersonalReviewContext'
import { useHoldingChangeChatPrompt } from '../composables/useHoldingChangeChatPrompt'
import { useHoldingReconcileCheck } from '../composables/useHoldingReconcileCheck'

/** 环节公共数据/导航经 store；个股域经 usePersonalReview composable */
const store = useReviewFlowStore()
const chatStore = useChatStore()
const layoutStore = useLayoutStore()
const ctx = usePersonalReview()
providePersonalReview(ctx)

/* 全仓风险状态：按本页持仓自动聚合，写进全局供顶栏展示（不再依赖手动主题色） */
const portfolioRisk = usePortfolioRisk(ctx.holdings, ctx.stockPoolDataMap)
watch(
  portfolioRisk,
  (val) => layoutStore.setPortfolioRisk(val),
  { immediate: true, deep: true },
)

const {
  submitting, holdings, currentIndex, stockPoolDataMap,
  showPlanDialog, planSubmitting, planDefaultContent, planStock,
  showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
  currentHolding, currentReviewDate, strategyForm, conditionActiveTypes,
  canPersonalReview, completedCount, uneditedHoldings, allDraft,
  handleAddPlan, handlePlanConfirm, handleMemoConfirm, handleReviewPlanConfirm,
  handleComplete, handleBack, handleTabClick, handlePrev, handleNext,
  // 保存草稿（跳过门禁直接落库、不切股、不改进度状态）
  staging, handleStage, validateBeforeSave,
  // 提交门禁问题清单（一次列全 + 逐条定位）
  reviewIssueDialogVisible, reviewIssueAction, reviewIssues,
  focusReviewIssue: focusReviewIssueInternal,
  // 保存状态条 + 未保存改动标记
  lastSavedAt, currentFillState, noteDirty, dirtyNoteHoldings,
  // 复盘提醒汇总弹窗（多类自动提醒合并展示 + 市场状态档位预览联动）
  pendingReminders, remindersDialogVisible, marketStatusTierTip,
  handleReminderAction, closeRemindersDialog,
  // 需更新止损价推荐卡片跳转
  focusConditionTradingByCode,
} = ctx

/** 未保存笔记的股票 id，供顶部页签打「未保存」标记 */
const dirtyIds = computed(() => dirtyNoteHoldings.value.map(h => h.id))

/** 添加计划默认日期：复盘日之后的下一个工作日（跳过周末与法定节假日） */
const defaultPlanDate = computed(() => getNextWorkingDay(currentReviewDate.value || undefined))

/* ===== 持股数量较上一交易日变动：聊天窗主动提示（多=正T / 少=反T） =====
 * 为什么不直接弹页面内弹窗：需求要求走全局 AI 聊天窗，确认卡与聊天登记同源；
 * 后端负责判方向与生成确认卡，本页只负责在合适时机触发一次。 */
const { tryPrompt: tryHoldingChangePrompt, invalidateForStock } = useHoldingChangeChatPrompt({
  stockCode: computed(() => String(currentHolding.value?.stockCode || '')),
  stockName: computed(() => String(currentHolding.value?.stockName || '')),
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
  // 面板打开时跟随当前股票；未打开只更新入口上下文，不主动创建空会话或弹窗
  void chatStore.setReviewStock({
    code,
    name: String(currentHolding.value?.stockName || ''),
  })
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
 * 原先切侧边栏或关页签，没点「保存草稿/完成本只」的笔记直接丢，用户毫无感知。
 * 检测范围是「本次复盘全部股票」而非仅当前股票：改完 A 股切到 B 股再离开同样要拦住，
 * 弹窗逐只列出「股票名（代码）」，让用户明确知道是哪只没保存。 */
onBeforeRouteLeave(async () => {
  // 11:30 强制退出是系统行为，不能弹「未保存」把人留在页面上
  if (!dirtyNoteHoldings.value.length || isForceLogoutInProgress()) return true
  const list = dirtyNoteHoldings.value
  const message = list.length === 1
    ? `股票「${list[0].stockName}（${list[0].stockCode}）」的复盘笔记有改动还没保存，离开后会丢失。`
    : `以下 ${list.length} 只股票的复盘笔记有改动还没保存，离开后会丢失：`
      + `<div style="margin-top:8px;">${list.map(h => `· ${h.stockName}（${h.stockCode}）`).join('<br>')}</div>`
  try {
    await ElMessageBox.confirm(
      message,
      '有未保存的改动',
      {
        confirmButtonText: '仍然离开',
        cancelButtonText: '留下继续编辑',
        type: 'warning',
        dangerouslyUseHTMLString: true,
      },
    )
    return true
  } catch {
    return false
  }
})

function handleBeforeUnload(e: BeforeUnloadEvent) {
  if (!dirtyNoteHoldings.value.length || isForceLogoutInProgress()) return
  e.preventDefault()
  e.returnValue = ''
}

let moduleObserver: IntersectionObserver | null = null
onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  moduleObserver = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
    const key = visible?.target.getAttribute('data-review-module')
    if (reviewModules.some((module) => module.key === key)) activeModule.value = key as ReviewModuleKey
  }, { rootMargin: '-120px 0px -60% 0px', threshold: 0 })
  document.querySelectorAll('[data-review-module]').forEach((element) => moduleObserver?.observe(element))
})
onUnmounted(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  moduleObserver?.disconnect()
  if (holdingPromptTimer !== null) window.clearTimeout(holdingPromptTimer)
  chatStore.clearReviewStock()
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

/** 主模块导航只负责页内定位，路由与股票状态仍由原逻辑驱动。 */
const reviewModules = [
  { key: 'overview', label: '复盘总览' },
  { key: 'plans', label: '计划与事件' },
  { key: 'risk', label: '交易与风控' },
  { key: 'notes', label: '指标与笔记' },
] as const

type ReviewModuleKey = typeof reviewModules[number]['key']
const activeModule = ref<ReviewModuleKey>('overview')

/** 待办数量用于顶部提醒，不参与提交门禁，避免改变原有校验规则。 */
const pendingTaskCount = computed(() => {
  const missingRequired = currentFillState.value.items.filter((item) => !item.done).length
  let riskCount = 0
  if (!(Number(strategyForm.stopLossPrice) > 0)) riskCount += 1
  if (conditionActiveTypes.value.includes('gridTrading') && !(Number(strategyForm.gridBasePrice) > 0)) riskCount += 1
  return missingRequired + riskCount + pendingReminders.value.filter((item) => !item.handled).length
})

function openReminders() {
  if (pendingReminders.value.length) remindersDialogVisible.value = true
}

function handleModuleSelect(key: ReviewModuleKey) {
  activeModule.value = key
  document.getElementById(`review-module-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function openCurrentIssues() {
  if (pendingReminders.value.some((item) => !item.handled)) {
    openReminders()
    return
  }
  void validateBeforeSave('完成本只并下一只')
}

/** 问题定位前同步激活所属模块，让用户知道当前正在处理哪一块。 */
function focusReviewIssue(issue: { anchor?: string; stockCode?: string; key?: string; reason?: string }) {
  const anchor = issue.anchor || ''
  if (['indicator', 'reviewNotes'].includes(anchor)) activeModule.value = 'notes'
  else if (['buyPlan', 'conditionTrading', 'strategyConfig'].includes(anchor)) activeModule.value = 'risk'
  else if (['planReview', 'eventTracking'].includes(anchor)) activeModule.value = 'plans'
  else activeModule.value = 'overview'
  void focusReviewIssueInternal(issue)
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
.review-module-nav {
  position: sticky;
  top: 64px;
  z-index: 20;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  padding: 6px;
  margin: 12px 0;
  border: 1px solid var(--border-light);
  border-radius: 8px;
  background: var(--bg-card, #fff);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}

.review-module-nav__item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  padding: 7px 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}

.review-module-nav__item:hover,
.review-module-nav__item.is-active {
  background: var(--el-color-primary-light-9, #ecf5ff);
  color: var(--el-color-primary, #409eff);
}

.review-module-nav__badge {
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--el-color-warning);
  color: #fff;
  font-size: 11px;
  line-height: 18px;
}

.review-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 12px;
  align-items: start;
}

.review-workspace__main {
  min-width: 0;
}

.review-workspace__aside {
  position: sticky;
  top: 132px;
  padding: 12px;
  border: 1px solid var(--border-light);
  border-radius: 8px;
  background: var(--bg-card, #fff);
}

.review-workspace__aside-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  color: var(--text-primary);
}

.review-workspace__aside-alert {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border-light);
  color: var(--warning);
  font-size: 12px;
  line-height: 1.6;
}

.review-module {
  margin-bottom: 14px;
  scroll-margin-top: 128px;
}

.review-module__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.review-module__heading h3 {
  margin: 0 0 3px;
  color: var(--text-primary);
  font-size: 16px;
}

.review-module__heading p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
}

/* 渠道商股票已被取消警示条：置于总览模块内、持仓信息面板之上 */
.channel-cancelled-alert {
  margin-bottom: 12px;
}

.review-task {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 8px 4px;
  border: 0;
  border-bottom: 1px solid var(--border-lighter);
  background: transparent;
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
}

.review-task:hover {
  color: var(--el-color-primary, #409eff);
}

.review-task.is-done {
  color: var(--success);
}

.review-task__mark {
  width: 16px;
  text-align: center;
}

.review-task__action {
  margin-left: auto;
  color: var(--text-tertiary);
  font-size: 12px;
}

.empty-holdings {
  text-align: center;
  padding: 40px 0;
}

.wizard-actions {
  /* 固定在内容区底部：卡片收起后列表变短、卡片很多时列表变长，
     操作按钮始终在视野内，不用为了点「完成本只」再滑到底 */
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

@media (max-width: 1100px) {
  .review-workspace {
    grid-template-columns: minmax(0, 1fr);
  }

  .review-workspace__aside {
    position: static;
    order: -1;
  }
}

@media (max-width: 760px) {
  .review-module-nav {
    top: 56px;
    grid-template-columns: repeat(4, minmax(72px, 1fr));
    overflow-x: auto;
  }

  .review-module-nav__item {
    padding: 7px 6px;
  }

  .wizard-actions {
    align-items: flex-end;
    gap: 8px;
  }

  .wizard-actions-right {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
}

/* 卡片锚点落点需避开吸顶导航再留空隙 */
[data-toc-key] {
  scroll-margin-top: 240px;
}
</style>
