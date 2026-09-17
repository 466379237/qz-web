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

        <!-- 环节进度条：展示 5 环节，已完成可点击回跳，未完成置灰不可前跳 -->
        <ReviewProgressStepper
          :current="activePhase"
          :reached="maxReachedPhase"
          :phases="REVIEW_PHASES"
          @select="setPhase"
        />

        <!-- 板块38评分面板：常驻挂载（v-show），打开复盘页即开始预加载分析，进入环节2时直接展示已算好的数据 -->
        <SectorMa38ScorePanel
          v-show="activePhase === 1"
          ref="sectorPanelRef"
          :holdings="holdings"
          :review-date="currentReviewDate"
        />

        <!-- 环节1：渠道商股票判断（新建复盘流程首先展示，确认后进入板块分析） -->
        <ChannelConfirmStep
          v-if="activePhase === 0"
          data-toc-key="channelConfirm"
          :check="channelHoldingCheck"
          :loading="channelHoldingCheckLoading"
          @confirm="exitChannelConfirmMode"
          @add-stock="handleAddChannelStock"
          @remove-stock="removeChannelStock"
        />

        <!-- 环节2：板块分析（渠道商确认后经 step=sector-ma38 进入，看完点「下一步」先落库再进入个股复盘） -->
        <div v-else-if="activePhase === 1" class="sector-ma38-step" data-toc-key="sectorMa38Step">
          <div class="wizard-actions">
            <el-button type="success" size="large" @click="handleSectorNext">
              下一步，进入个股复盘
            </el-button>
          </div>
        </div>

        <!-- 个人复盘向导（环节3/4/5）：须等 AI 总览完成后方可操作 -->
        <div v-else-if="!canPersonalReview" class="personal-review-locked">
          <el-empty description="AI 总览尚未完成，完成后即可开始个人复盘" :image-size="72">
            <el-button type="primary" :loading="aiRetryLoading" @click="retryAiAnalysis">
              重新生成 AI 分析
            </el-button>
          </el-empty>
        </div>
        <template v-else>
          <!-- 环节3：个股逐股复盘（个股进度与股票切换栏仅在本环节展示） -->
          <div v-if="activePhase === 2">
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

            <!-- 个股复盘：持仓信息 / 关联事件 / 关联计划 / 股票评估 / 策略配置 / K线图 / AI复盘 / 股票指标 / 条件交易 / 渠道商参考 / 复盘笔记 -->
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
              <ChannelRefCard />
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

          <!-- 环节4：关注股票检查（全部个股复盘完成后展示，须用户确认后才放行到环节5） -->
          <div v-else-if="activePhase === 3" class="watchlist-purchase-phase" data-toc-key="watchlistPurchase">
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

          <!-- 环节5：渠道商股票检查（关注股检查确认后展示，仅展示 AI 分析） -->
          <div v-else-if="activePhase === 4" class="watchlist-purchase-phase" data-toc-key="channelHoldingCheck">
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
import AiReviewCard from './components/AiReviewCard.vue'
import KlineChartCard from './components/KlineChartCard.vue'
import StockAssessmentCard from './components/StockAssessmentCard.vue'
import StrategyConfigCard from './components/StrategyConfigCard.vue'
import ConditionTradingCard from './components/ConditionTradingCard.vue'
import ChannelRefCard from './components/ChannelRefCard.vue'
import IndicatorCard from './components/IndicatorCard.vue'
import ReviewNotesCard from './components/ReviewNotesCard.vue'
import PlanReviewCard from './components/PlanReviewCard.vue'
import EventReviewCard from './components/EventReviewCard.vue'
import AdjustProfitDialog from './components/AdjustProfitDialog.vue'
import SectorMa38ScorePanel from '@/components/reviews/SectorMa38ScorePanel.vue'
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
  loading, submitting, aiRetryLoading, review, holdings, currentIndex,
  sectionCollapseMap, showPlanDialog, planSubmitting, planDefaultContent, planStock,
  showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
  strategyForm,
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
  confirmSectorMa38Step,
  // 环节进度条（5 环节导航）
  REVIEW_PHASES, activePhase, maxReachedPhase, setPhase,
  // 环节4（关注股票检查）人工确认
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
 * 悬浮目录项：key 对应页面锚点 data-toc-key，label 为目录显示名
 * 目录项严格跟随当前展示环节（activePhase），与页面实际渲染的内容保持同步：
 * 环节3（个股分析 index=2）展示逐股卡片；环节4（关注股检查 index=3）展示检查面板；
 * 环节5（渠道商股票检查 index=4）展示渠道商检查面板；其余环节返回空（目录隐藏）。
 * 渠道商参考仅渠道商来源展示
 */
const tocItems = computed(() => {
  // 环节4：关注股票检查（仅 WatchlistPurchaseCheck 该环节渲染）
  if (activePhase.value === 3) {
    return [
      { key: 'aiReview', label: 'AI 复盘总览' },
      { key: 'watchlistPurchase', label: '关注股购入检查' },
    ]
  }
  // 环节5：渠道商股票检查（仅 ChannelHoldingCheck 该环节渲染）
  if (activePhase.value === 4) {
    return [
      { key: 'aiReview', label: 'AI 复盘总览' },
      { key: 'channelHoldingCheck', label: '渠道商持仓检查' },
    ]
  }
  // 环节3：个股分析，逐股复盘卡片目录
  if (activePhase.value === 2) {
    const items = [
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
      { key: 'channelRef', label: '渠道商参考' },
      { key: 'reviewNotes', label: '复盘笔记' },
    ]
    return items.filter((i) => {
      if (i.key === 'channelRef') return isChannelStockSource(strategyForm.stockSource)
      return true
    })
  }
  // 环节0/1/2（渠道商确认/板块分析等）无对应目录，返回空由 showFloatingToc 兜底隐藏
  return []
})
const floatingTocRef = ref()
/** 板块38评分面板 ref：用于「下一步」时触发评分落库 */
const sectorPanelRef = ref()

/** 板块分析「下一步」：先落库板块评分（best-effort，不阻断），再进入个股复盘 */
async function handleSectorNext() {
  try {
    await sectorPanelRef.value?.saveScores?.()
  } catch {
    /* 落库失败静默处理（后端有兜底），不影响跳转 */
  }
  confirmSectorMa38Step()
}

/** 悬浮目录仅在实际渲染对应模块的环节显示：
 *  第3环节(个股分析) + 第4/5环节(关注股/渠道商检查, allDraft) 才渲染；
 *  第1/2环节(渠道商确认/板块分析)与个股分析未解锁(!canPersonalReview) 时隐藏，避免出现无锚点可跳的目录 */
const showFloatingToc = computed(() => activePhase.value >= 2 && canPersonalReview.value)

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

/* 板块38评分步骤：面板 + 下一步按钮 */
.sector-ma38-step {
  margin-top: 8px;
}

.sector-ma38-step .wizard-actions {
  justify-content: flex-end;
  margin-top: 6px;
}

.personal-review-locked {
  margin-top: 8px;
  padding: 12px 0;
  background: var(--el-fill-color-blank, #fff);
  border-radius: 8px;
}
</style>
