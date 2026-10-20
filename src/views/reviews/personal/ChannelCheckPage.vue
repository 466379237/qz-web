<template>
  <!-- 环节4：渠道商股票检查（关注股检查确认后展示，仅展示 AI 分析）
       AI 未完成时锁定（与原单页行为一致） -->
  <div v-if="!store.canPersonalReview" class="personal-review-locked">
    <el-empty description="AI 总览尚未完成，完成后即可开始个人复盘" :image-size="72">
      <el-button type="primary" :loading="store.aiRetryLoading" @click="store.retryAiAnalysis">
        重新生成 AI 分析
      </el-button>
    </el-empty>
  </div>

  <div v-else class="channel-check-phase" data-toc-key="channelHoldingCheck">
    <ChannelHoldingCheck
      :check="store.channelHoldingCheck"
      :loading="store.channelHoldingCheckLoading"
      :ai-loading="store.channelHoldingCheckAiLoading"
      @run-ai="store.runChannelHoldingCheckAiMethod"
      @add-plan="handleAddPlanForStock"
    />
    <div class="wizard-actions">
      <el-button @click="goBack">
        <el-icon><ArrowLeft /></el-icon>
        返回
      </el-button>
      <div class="wizard-actions-right">
        <el-button
          type="success"
          :loading="completing"
          @click="goComplete"
          v-track="{ target: 'review_finish' }"
        >
          <el-icon><Check /></el-icon>
          完成个人复盘
        </el-button>
      </div>
    </div>
  </div>

  <!-- 右侧悬浮目录：渠道商检查模块项下挂「股票名称 + AI 状态」子项 -->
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
 * 环节4（渠道商股票检查）页面 —— /reviews/personal/channel-check?uuid=xxx
 * 个人复盘拆分多路由改造：只读渠道商检查数据（store 检查域，AI 轮询由 store 跨页持有），
 * 零个股数据；「完成个人复盘」跳回环节2 页触发完整完成流程（autoComplete=1）。
 */
defineOptions({ name: 'ChannelCheckPage' })

import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Check } from '@element-plus/icons-vue'
import ChannelHoldingCheck from '@/components/reviews/ChannelHoldingCheck.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import { useReviewFlowStore } from '@/stores/reviewFlow'
// @ts-ignore - useReviewPlans.js 无类型声明
import { useReviewPlans } from '@/composables/personalReview/useReviewPlans'
// @ts-ignore - holidays.js 无类型声明
import { getNextWorkingDay } from '@/utils/holidays'
import { groupChannelHoldingItems, CHANNEL_SUGGEST_TAG } from '@/utils/reviewCheckGroup'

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

/** 完成复盘跳转中标记（防重复点击） */
const completing = ref(false)

/** 完成个人复盘：跳回环节2 页并触发现有 handleComplete 完整流程（autoComplete=1） */
function goComplete() {
  completing.value = true
  const uuid = String(route.query.uuid || store.reviewId || '')
  router.push({ path: '/reviews/personal/individual', query: { uuid, autoComplete: '1' } })
}

/* ===== 悬浮目录：渠道商股票子项（顺序复用面板同一分组实现，与页面逐条对齐） ===== */

const tocItems = computed(() => [
  { key: 'aiReview', label: 'AI 复盘总览' },
  {
    key: 'channelHoldingCheck',
    label: '渠道商持仓检查',
    children: groupChannelHoldingItems(store.channelHoldingCheck?.items || []).flatMap((g: any) =>
      g.items.map((it: any) => ({
        key: `chc-stock-${it.stockId}`,
        label: it.stockName || it.stockCode,
        tag: it.aiSuggest
          ? { text: it.aiSuggest, type: CHANNEL_SUGGEST_TAG[it.aiSuggest] || 'info' }
          : { text: '待分析', type: 'info' },
      })),
    ),
  },
])

// 兜底加载检查数据（父壳预载 + setPhase(3) 幂等加载，此处幂等）
onMounted(() => {
  if (!store.channelHoldingCheckLoaded) {
    store.loadChannelHoldingCheck()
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
