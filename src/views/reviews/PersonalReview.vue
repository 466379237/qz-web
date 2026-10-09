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

        <!-- 环节进度条：展示 4 环节，已完成可点击回跳，未完成置灰不可前跳；
             clickable 用于「关注股检查已完成、待人工确认」时提前放开第4环节点击（点击即确认放行） -->
        <ReviewProgressStepper
          :current="activePhase"
          :reached="maxReachedPhase"
          :clickable="maxClickablePhase"
          :phases="REVIEW_PHASES"
          @select="setPhase"
        />

        <!-- 环节1：渠道商股票判断（新建复盘流程首先展示，确认后直接进入个股分析） -->
        <ChannelConfirmStep
          v-if="activePhase === 0"
          data-toc-key="channelConfirm"
          :check="channelHoldingCheck"
          :loading="channelHoldingCheckLoading"
          @confirm="exitChannelConfirmMode"
          @add-stock="handleAddChannelStock"
          @remove-stock="removeChannelStock"
        />

        <!-- 个人复盘向导（环节2/3/4）：须等 AI 总览完成后方可操作 -->
        <div v-else-if="!canPersonalReview" class="personal-review-locked">
          <el-empty description="AI 总览尚未完成，完成后即可开始个人复盘" :image-size="72">
            <el-button type="primary" :loading="aiRetryLoading" @click="retryAiAnalysis">
              重新生成 AI 分析
            </el-button>
          </el-empty>
        </div>
        <template v-else>
          <!-- 环节2：个股逐股复盘（个股进度与股票切换栏仅在本环节展示） -->
          <div v-if="activePhase === 1">
            <el-progress
              :percentage="progress"
              :stroke-width="8"
              :format="() => `${completedCount}/${holdings.length}`"
              class="wizard-progress"
            />
            <!-- 需更新止损价推荐卡片：加权随机抽 3 只重点股票，点击跳转该股条件交易 -->
            <StopLossPickCard
              :holdings="holdings"
              :stock-pool-data-map="stockPoolDataMap"
              @pick="handleStopLossPick"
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

            <!-- 个股复盘：持仓信息 / 关联事件 / 关联计划 / 股票评估 / 策略配置 / K线图 / AI复盘 / 股票指标 / 条件交易 / 复盘笔记 -->
            <div v-else-if="currentHolding" class="holding-card">
              <HoldingInfoPanel @adjust-profit="openAdjustHighestProfitDialog" />
              <EventReviewCard />
              <PlanReviewCard />
              <StockAssessmentCard />
              <StrategyConfigCard />
              <KlineChartCard />
              <AiReviewCard />
              <IndicatorCard />
              <ConditionTradingCard />
              <ReviewNotesCard />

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

          <!-- 环节3：关注股票检查（全部个股复盘完成后展示，须用户确认后才放行到环节4） -->
          <div v-else-if="activePhase === 2" class="watchlist-purchase-phase" data-toc-key="watchlistPurchase">
            <WatchlistPurchaseCheck
              :check="watchlistPurchaseCheck"
              :loading="purchaseCheckLoading"
              :ai-loading="purchaseCheckAiLoading"
              @run-ai="runWatchlistPurchaseAi"
              @add-plan="handleAddPlanForStock"
            />
            <div class="wizard-actions">
              <el-button @click="handleBack">
                <el-icon><ArrowLeft /></el-icon>
                返回
              </el-button>
              <div class="wizard-actions-right">
                <el-button type="primary" @click="confirmWatchlistCheckStep">
                  确认，进入渠道商股票检查
                </el-button>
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

          <!-- 环节4：渠道商股票检查（关注股检查确认后展示，仅展示 AI 分析） -->
          <div v-else-if="activePhase === 3" class="watchlist-purchase-phase" data-toc-key="channelHoldingCheck">
            <ChannelHoldingCheck
              :check="channelHoldingCheck"
              :loading="channelHoldingCheckLoading"
              :ai-loading="channelHoldingCheckAiLoading"
              @run-ai="runChannelHoldingCheckAiMethod"
              @add-plan="handleAddPlanForStock"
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
        </template>
      </div>

      <!-- 右侧悬浮目录：仅在实际渲染对应模块的环节显示，点击跳转各复盘模块，滚动自动高亮当前模块 -->
      <FloatingToc
        v-if="showFloatingToc"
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

  <!-- 渠道商新增股票弹窗：标题携带渠道商名称，明确操作对象 -->
  <ChannelStockDialog
    v-model="addStockDialogVisible"
    :channel-name="addStockChannelName"
    :loading="addStockSaving"
    @confirm="handleAddStockConfirm"
  />

  <!-- 调整最高盈利弹窗（子组件，内部实时预览与提交） -->
  <AdjustProfitDialog v-model="adjustDialogVisible" />

  <!-- 市场状态确认弹窗：切股时 AI 推断状态与上次保存不一致（或首次）弹出，
       确认后立即保存状态，并按「推荐档位×状态系数」自动改写网格涨/跌档位 -->
  <MarketStatusDialog
    v-model="marketStatusDialogVisible"
    v-model:selected="marketStatusDialogState.selected"
    :stock-code="marketStatusDialogState.stockCode"
    :stock-name="marketStatusDialogState.stockName"
    :ai-status="marketStatusDialogState.aiStatus"
    :saved-status="marketStatusDialogState.savedStatus"
    :tier-tip="marketStatusTierTip"
    @skip="handleMarketStatusSkip"
    @confirm="handleMarketStatusConfirm"
  />

  <!-- 盈利模式止损价低于成本价门禁弹窗（当前股票，去上调止损价引导） -->
  <el-dialog
    v-model="showStopLossBelowCostRequired"
    title="盈利止损价低于成本价"
    width="420px"
    :close-on-click-modal="false"
  >
    <el-alert
      type="error"
      :closable="false"
      show-icon
      :title="`股票「${stopLossBelowCostMeta.stockName}（${stopLossBelowCostMeta.stockCode}）」当前盈利，止损价（${stopLossBelowCostMeta.stopText}）低于成本价（${stopLossBelowCostMeta.costText}）`"
      description="盈利持仓的止损价应随盈利上移、高于成本价。请先在「条件交易」的「止盈止损」页签中将止损价上调至成本价上方，再继续。"
    />
    <template #footer>
      <el-button @click="showStopLossBelowCostRequired = false">稍后处理</el-button>
      <el-button
        type="primary"
        @click="
          showStopLossBelowCostRequired = false;
          focusConditionTradingByCode(stopLossBelowCostMeta.stockCode)
        "
      >去上调止损价</el-button>
    </template>
  </el-dialog>

  <!-- 盈利模式止损价低于成本价门禁弹窗（完成个人复盘批量拦截） -->
  <el-dialog
    v-model="showStopLossBelowCostBatch"
    title="部分盈利股票止损价低于成本价"
    width="440px"
    :close-on-click-modal="false"
  >
    <el-alert
      type="error"
      :closable="false"
      show-icon
      title="以下盈利股票止损价低于成本价，暂无法完成复盘"
      :description="`请先逐只将「止损价」上调至成本价上方后再提交：${stopLossBelowCostBatchNames}`"
    />
    <template #footer>
      <el-button type="primary" @click="showStopLossBelowCostBatch = false">知道了</el-button>
    </template>
  </el-dialog>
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
import { groupChannelHoldingItems, CHANNEL_SUGGEST_TAG, WATCHLIST_SUGGEST_TAG } from '@/utils/reviewCheckGroup'
import { addChannelStock } from '@/api/channel'
import { usePersonalReview } from '@/composables/usePersonalReview'
// @ts-ignore - holidays.js 无类型声明
import { getNextWorkingDay } from '@/utils/holidays'
// 页面拆分子组件（拆分计划步骤 6）
import AiReviewOverview from './components/AiReviewOverview.vue'
import HoldingInfoPanel from './components/HoldingInfoPanel.vue'
import AiReviewCard from './components/AiReviewCard.vue'
import KlineChartCard from './components/KlineChartCard.vue'
import StockAssessmentCard from './components/StockAssessmentCard.vue'
import StrategyConfigCard from './components/StrategyConfigCard.vue'
import ConditionTradingCard from './components/ConditionTradingCard.vue'
import IndicatorCard from './components/IndicatorCard.vue'
import ReviewNotesCard from './components/ReviewNotesCard.vue'
import PlanReviewCard from './components/PlanReviewCard.vue'
import EventReviewCard from './components/EventReviewCard.vue'
import AdjustProfitDialog from './components/AdjustProfitDialog.vue'
import MarketStatusDialog from './components/MarketStatusDialog.vue'
import StopLossPickCard from './components/StopLossPickCard.vue'
import ReviewProgressStepper from './components/ReviewProgressStepper.vue'
import { providePersonalReview } from './composables/usePersonalReviewContext'

/**
 * core composable 组装结果：
 * 1) provide 给页面私有子组件（usePersonalReviewContext 取用，避免 props 爆炸）
 * 2) 页面自身模板仍直接解构使用（检查项/弹窗/导航等编排职责留在页面）
 */
const ctx = usePersonalReview()
providePersonalReview(ctx)

const {
  loading, submitting, aiRetryLoading, review, holdings, currentIndex, stockPoolDataMap,
  sectionCollapseMap, showPlanDialog, planSubmitting, planDefaultContent, planStock,
  showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
  currentHolding, currentReviewDate,
  canPersonalReview, completedCount, uneditedHoldings, allDraft, progress,
  watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading,
  channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading,
  runWatchlistPurchaseAi,
  runChannelHoldingCheckAiMethod, refreshChannelHoldingCheck,
  exitChannelConfirmMode, removeChannelStock,
  retryAiAnalysis,
  handleAddPlan, handlePlanConfirm, handleMemoConfirm, handleReviewPlanConfirm,
  handleComplete, handleBack, handleTabClick, handlePrev, handleNext,
  // 盈利模式止损价 ≥ 成本价门禁（dialog 状态 + 去上调滚动）
  showStopLossBelowCostRequired, stopLossBelowCostMeta, stopLossBelowCostRequired,
  showStopLossBelowCostBatch, stopLossBelowCostBatchNames,
  scrollToConditionTrading,
  // 市场状态确认弹窗（AI 推断与保存状态不一致时弹出，确认后保存 + 联动网格档位）
  marketStatusDialogVisible, marketStatusDialogState, marketStatusTierTip,
  handleMarketStatusSkip, handleMarketStatusConfirm,
  // 需更新止损价推荐卡片跳转
  focusConditionTradingByCode,
  // 环节进度条（4 环节导航）
  REVIEW_PHASES, activePhase, maxReachedPhase, maxClickablePhase, setPhase,
  // 环节3（关注股票检查）人工确认
  confirmWatchlistCheckStep,
} = ctx

/** 添加计划默认日期：复盘日之后的下一个工作日（跳过周末与法定节假日） */
const defaultPlanDate = computed(() => getNextWorkingDay(currentReviewDate.value || undefined))

/**
 * 检查面板内「添加计划」：以选中股票打开计划弹窗（目标股票写入 planStock，弹窗回填该股票）
 * @param {{ stockCode: string, stockName?: string }} stock 选中股票
 */
function handleAddPlanForStock(stock: { stockCode: string; stockName?: string }) {
  handleAddPlan(stock)
}

/**
 * 需更新止损价推荐卡片点击：跳转到该股票的条件交易页签（切换 + 展开 + 滚动）
 */
function handleStopLossPick(payload: { code: string }) {
  showStopLossBelowCostRequired.value = false
  focusConditionTradingByCode(payload.code)
}

/**
 * 关注股目录子项：股票名称 + AI 建议标签（未分析显示灰色「待分析」）
 * key 与 WatchlistPurchaseCheck 内股票卡片的 data-toc-key 一一对应
 */
function buildWatchlistTocChildren() {
  // usePersonalReview 为 JS 模块（无类型声明），此处显式标注避免隐式 any 报错
  return (watchlistPurchaseCheck.value?.items || []).map((it: any) => ({
    key: `wpc-stock-${it.watchlistId}`,
    label: it.stockName || it.stockCode,
    tag: it.aiSuggest
      ? { text: it.aiSuggest, type: WATCHLIST_SUGGEST_TAG[it.aiSuggest] || 'info' }
      : { text: '待分析', type: 'info' },
  }))
}

/**
 * 渠道商目录子项：股票名称 + AI 建议标签
 * 顺序复用面板同一分组实现（渠道商分组 + 组内建议优先级），保证目录与页面逐条对齐
 */
function buildChannelTocChildren() {
  return groupChannelHoldingItems(channelHoldingCheck.value?.items || []).flatMap((g) =>
    g.items.map((it) => ({
      key: `chc-stock-${it.stockId}`,
      label: it.stockName || it.stockCode,
      tag: it.aiSuggest
        ? { text: it.aiSuggest, type: CHANNEL_SUGGEST_TAG[it.aiSuggest] || 'info' }
        : { text: '待分析', type: 'info' },
    })),
  )
}

/**
 * 悬浮目录项：key 对应页面锚点 data-toc-key，label 为目录显示名
 * 目录项严格跟随当前展示环节（activePhase），与页面实际渲染的内容保持同步：
 * 环节2（个股分析 index=1）展示逐股卡片；环节3（关注股检查 index=2）展示检查面板；
 * 环节4（渠道商股票检查 index=3）展示渠道商检查面板；其余环节返回空（目录隐藏）。
 * 环节3/4 在模块项下挂「股票名称 + AI 状态」子项，便于长列表中直接定位到某只股票
 */
const tocItems = computed(() => {
  // 环节3：关注股票检查（模块项下挂股票子项，便于直接定位到某只关注股）
  if (activePhase.value === 2) {
    return [
      { key: 'aiReview', label: 'AI 复盘总览' },
      { key: 'watchlistPurchase', label: '关注股购入检查', children: buildWatchlistTocChildren() },
    ]
  }
  // 环节4：渠道商股票检查（模块项下挂股票子项）
  if (activePhase.value === 3) {
    return [
      { key: 'aiReview', label: 'AI 复盘总览' },
      { key: 'channelHoldingCheck', label: '渠道商持仓检查', children: buildChannelTocChildren() },
    ]
  }
  // 环节2：个股分析，逐股复盘卡片目录
  if (activePhase.value === 1) {
    return [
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
      { key: 'reviewNotes', label: '复盘笔记' },
    ]
  }
  // 环节0（渠道商确认）无对应目录，返回空由 showFloatingToc 兜底隐藏
  return []
})
const floatingTocRef = ref()

/** 悬浮目录仅在实际渲染对应模块的环节显示：
 *  环节2(个股分析) + 环节3/4(关注股/渠道商检查, allDraft) 才渲染；
 *  环节1(渠道商确认)与个股分析未解锁(!canPersonalReview) 时隐藏，避免出现无锚点可跳的目录 */
const showFloatingToc = computed(() => activePhase.value >= 1 && canPersonalReview.value)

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

/* 悬浮目录跳转的模块锚点：落点需避开吸顶条（名称行+盈亏+AI 主力分析/操作建议两块，
   总高约 200~230px）再留 16px 空隙；未吸顶时跳转只是多留白、无副作用
   （子组件内部的锚点由各组件 @import collapseCard.css 覆盖） */
[data-toc-key] {
  scroll-margin-top: 240px;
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
