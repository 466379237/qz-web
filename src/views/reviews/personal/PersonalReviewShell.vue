<template>
  <div class="personal-review-page">

    <div v-if="store.loading" class="loading-state">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else-if="!store.review" class="empty-state">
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

        <!-- AI 复盘总览（各环节共用；使用壳级注入的上下文，个股卡片上下文由环节2 页就近覆盖） -->
        <AiReviewOverview />

        <!-- 环节进度条：展示 4 环节，已完成可点击回跳，未完成置灰不可前跳；
             clickable 用于「关注股检查已完成、待人工确认」时提前放开第4环节点击（点击即确认放行） -->
        <ReviewProgressStepper
          :current="activePhase"
          :reached="store.maxReachedPhase"
          :clickable="store.maxClickablePhase"
          :phases="REVIEW_PHASES"
          :hints="store.phaseHints"
          @select="store.setPhase"
        />

        <!-- 环节页（4 个子路由）：环节1 确认 / 环节2 个股复盘 / 环节3 关注股检查 / 环节4 渠道商检查 -->
        <router-view />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 个人复盘父壳（薄壳）—— /reviews/personal（路由 name: ReviewPersonal）
 * 个人复盘拆分多路由改造：4 个环节拆为无名子路由页面（tabs 按具名父路由合并为 1 个页签，
 * 切环节父壳不重建），父壳只负责：公共数据加载（store.initForReview）、AI 总览、环节进度条、
 * 环节页路由出口；环节页各自只加载本环节数据（个股数据仅在环节2 页加载，源头隔离提醒弹窗）。
 */
defineOptions({ name: 'ReviewPersonal' })

import { computed, reactive, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { useLayoutStore } from '@/stores/layout'
import { REVIEW_PHASES } from '@/constants/reviewPhases'
import AiReviewOverview from '../components/AiReviewOverview.vue'
import ReviewProgressStepper from '../components/ReviewProgressStepper.vue'
import { providePersonalReview } from '../composables/usePersonalReviewContext'

const route = useRoute()
const router = useRouter()
const store = useReviewFlowStore()
const layoutStore = useLayoutStore()

/** 当前环节序号（由子路由 path 派生：0=渠道商确认 1=个股复盘 2=关注股检查 3=渠道商检查 4=主动ETF） */
const activePhase = computed(() => {
  const p = route.path
  if (p.endsWith('/channel-confirm')) return 0
  if (p.endsWith('/watchlist')) return 2
  if (p.endsWith('/channel-check')) return 3
  if (p.endsWith('/active-etf')) return 4
  return 1
})

/** 复盘 ID：优先 uuid，其次数字 id（与原单页一致） */
const reviewIdFromRoute = computed<string | number>(() => {
  const uuid = route.query.uuid
  if (typeof uuid === 'string' && uuid) return uuid
  return Number(route.query.id)
})

// uuid 变化时加载/重载公共数据（列表点「继续个人复盘」等同路由换参场景；切环节不触发）
watch(
  reviewIdFromRoute,
  (id) => {
    if (!id) return
    store.initForReview(id, activePhase.value)
  },
  { immediate: true },
)

/* ===== 壳级上下文注入：AiReviewOverview 在父壳渲染（各环节共用），所需 AI 总览态经 store 组装 =====
   环节2 页会再次 providePersonalReview(完整 ctx) 就近覆盖，两套上下文互不干扰 */
const shellSectionCollapseMap = reactive<Record<string, boolean>>({ aiReview: true })

providePersonalReview({
  aiRetryLoading: computed(() => store.aiRetryLoading),
  sectionCollapseMap: shellSectionCollapseMap,
  aiReviewResult: computed(() => store.aiReviewResult),
  canPersonalReview: computed(() => store.canPersonalReview),
  aiProgressText: computed(() => store.aiProgressText),
  aiProgress: computed(() => store.aiProgress),
  aiFullyDone: computed(() => store.aiFullyDone),
  needAiRetry: computed(() => store.needAiRetry),
  isAiRunning: computed(() => store.isAiRunning),
  aiProgressPercent: computed(() => store.aiProgressPercent),
  reviewRelatedEvents: computed(() => store.reviewRelatedEvents),
  eventContext: computed(() => store.eventContext),
  eventView: computed(() => store.eventView),
  eventScreening: computed(() => store.eventScreening),
  switchEventView: store.switchEventView,
  screenEventContext: store.screenEventContext,
  retryAiAnalysis: store.retryAiAnalysis,
  toggleSection: (key: string) => {
    shellSectionCollapseMap[key] = !shellSectionCollapseMap[key]
  },
})

// 顶栏标题固定为「个人复盘」：股票名等信息由环节2 的吸顶持仓信息条持续展示
layoutStore.setPageTitle('个人复盘')

// 离开个人复盘页：清空动态标题 + 停止 store 轮询（AI 总览/检查项，store 无组件生命周期）
onUnmounted(() => {
  layoutStore.setPageTitle('')
  store.stopAllPolling()
})

/** 返回上一页（各环节页的返回按钮同款语义） */
function handleBack() {
  router.back()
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
</style>
