<template>
  <!-- 环节3：关注股票购入检查（全部个股复盘完成后展示，须用户确认后才放行环节4）
       AI 未完成时锁定（与原单页行为一致） -->
  <div v-if="!store.canPersonalReview" class="personal-review-locked">
    <el-empty description="AI 总览尚未完成，完成后即可开始个人复盘" :image-size="72">
      <el-button type="primary" :loading="store.aiRetryLoading" @click="store.retryAiAnalysis">
        重新生成 AI 分析
      </el-button>
    </el-empty>
  </div>

  <div v-else class="watchlist-purchase-phase">
    <!-- 止损破位 · 38战法跟踪：复盘创建时自动转入关注并打标的股票，每次复盘做38战法复盘 -->
    <StopLossWatchPanel
      :review-id="store.reviewId || String(route.query.uuid || '')"
    />
    <div data-toc-key="watchlistPurchase">
      <WatchlistPurchaseCheck
        :check="store.watchlistPurchaseCheck"
        :loading="store.purchaseCheckLoading"
        :ai-loading="store.purchaseCheckAiLoading"
        @run-ai="store.runWatchlistPurchaseAi"
        @add-plan="handleAddPlanForStock"
      />
    </div>
    <div class="wizard-actions">
      <el-button @click="goBack">
        <el-icon><ArrowLeft /></el-icon>
        返回
      </el-button>
      <div class="wizard-actions-right">
        <el-button type="primary" @click="confirmAndGoChannelCheck">
          确认，进入渠道商股票检查
        </el-button>
      </div>
    </div>
  </div>

  <!-- 右侧悬浮目录：关注股购入检查模块项下挂「股票名称 + AI 状态」子项，便于长列表定位 -->
  <FloatingToc
    v-if="store.canPersonalReview"
    :items="tocItems"
    :scroll-delay="300"
  />

  <!-- 添加计划弹框（以选中股票打开） -->
  <PlanFormDialog
    v-model="showPlanDialog"
    :stock-code="planStock?.stockCode || ''"
    :stock-name="planStock?.stockName || ''"
    :default-date="defaultPlanDate"
    :default-content="planDefaultContent"
    :loading="planSubmitting"
    @confirm="handlePlanConfirm"
    @memo="handleMemoConfirm"
  />
</template>

<script setup lang="ts">
/**
 * 环节3（关注股票购入检查）页面 —— /reviews/personal/watchlist?uuid=xxx
 * 个人复盘拆分多路由改造：只读关注股检查数据（store 检查域），零个股数据；
 * 人工确认后经 store.setPhase(3) 放行环节4；「完成个人复盘」跳回环节2 页
 * 触发完整完成流程（autoComplete=1，与渠道商持仓检查独立页同一模式）。
 */
defineOptions({ name: 'WatchlistCheckPage' })

import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Check } from '@element-plus/icons-vue'
import WatchlistPurchaseCheck from '@/components/reviews/WatchlistPurchaseCheck.vue'
import StopLossWatchPanel from '@/components/reviews/StopLossWatchPanel.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import { useReviewFlowStore } from '@/stores/reviewFlow'
// @ts-ignore - useReviewPlans.js 无类型声明
import { useReviewPlans } from '@/composables/personalReview/useReviewPlans'
// @ts-ignore - holidays.js 无类型声明
import { getNextWorkingDay } from '@/utils/holidays'
import { WATCHLIST_SUGGEST_TAG } from '@/utils/reviewCheckGroup'

const route = useRoute()
const router = useRouter()
const store = useReviewFlowStore()

/* ===== 添加计划弹窗（以选中股票打开，复用关联计划域） ===== */

const {
  showPlanDialog, planSubmitting, planDefaultContent, planStock,
  handleAddPlan, handlePlanConfirm, handleMemoConfirm,
} = useReviewPlans({ currentHolding: null, currentNote: null })

/** 检查面板内「添加计划」：以选中股票打开计划弹窗 */
function handleAddPlanForStock(stock: { stockCode: string; stockName?: string }) {
  handleAddPlan(stock)
}

/** 添加计划默认日期：复盘日之后的下一个工作日（跳过周末与法定节假日） */
const defaultPlanDate = computed(() => getNextWorkingDay(store.currentReviewDate || undefined))

/* ===== 环节流转 ===== */

/** 返回上一页（与原单页「返回」按钮一致） */
function goBack() {
  router.back()
}

/** 人工确认放行环节4：检查就绪后置标记并跳转（未就绪由 store 内提示拦截） */
function confirmAndGoChannelCheck() {
  if (store.confirmWatchlistCheckStep()) {
    store.setPhase(3)
  }
}

/** 完成复盘跳转中标记（防重复点击） */
const completing = ref(false)

/** 完成个人复盘：跳回环节2 页并触发现有 handleComplete 完整流程（autoComplete=1） */
function goComplete() {
  completing.value = true
  const uuid = String(route.query.uuid || store.reviewId || '')
  router.push({ path: '/reviews/personal/individual', query: { uuid, autoComplete: '1' } })
}

/* ===== 悬浮目录：关注股股票子项（key 与面板内股票卡片锚点一一对应） ===== */

const tocItems = computed(() => [
  { key: 'aiReview', label: 'AI 复盘总览' },
  { key: 'stopLossWatch', label: '止损破位 · 38战法' },
  {
    key: 'watchlistPurchase',
    label: '关注股购入检查',
    children: (store.watchlistPurchaseCheck?.items || []).map((it: any) => ({
      key: `wpc-stock-${it.watchlistId}`,
      label: it.stockName || it.stockCode,
      tag: it.aiSuggest
        ? { text: it.aiSuggest, type: WATCHLIST_SUGGEST_TAG[it.aiSuggest] || 'info' }
        : { text: '待分析', type: 'info' },
    })),
  },
])

// 兜底加载检查数据（store 已按 allDraft 自动加载 + 父壳预载，此处幂等）
onMounted(() => {
  if (!store.purchaseCheckLoaded) {
    store.loadWatchlistPurchaseCheck()
  }
})
</script>

<style scoped>
.personal-review-locked {
  margin-top: 8px;
  padding: 12px 0;
  background: var(--el-fill-color-blank, #fff);
  border-radius: 8px;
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

[data-toc-key] {
  scroll-margin-top: 240px;
}
</style>
