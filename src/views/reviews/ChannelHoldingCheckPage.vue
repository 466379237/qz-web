<script setup lang="ts">
/**
 * 渠道商持仓检查独立页
 * 个人复盘「关注股购入检查」确认成功后自动跳转至此，完整展示渠道商股票 AI 持仓建议
 * （继续持有/减仓/卖出 + 三维度分析），并支持每只股票行内「添加计划」。
 */
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, Check } from '@element-plus/icons-vue'
import ChannelHoldingCheck from '@/components/reviews/ChannelHoldingCheck.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import { getReviewDetail, getChannelHoldingCheck, runChannelHoldingCheckAi } from '@/api/review'
import type { ChannelHoldingCheck as ChannelHoldingCheckType } from '@/types'
// @ts-ignore - useReviewPlans.js 无类型声明
import { useReviewPlans } from '@/composables/personalReview/useReviewPlans'
// @ts-ignore - holidays.js 无类型声明
import { getNextWorkingDay } from '@/utils/holidays'

defineOptions({ name: 'ChannelHoldingCheckPage' })

const route = useRoute()
const router = useRouter()

/** 复盘 ID：优先使用 uuid，其次数字 id（与个人复盘页一致） */
const reviewId = computed<string | number>(() => {
  const uuid = route.query.uuid
  // uuid 可能为字符串数组/空值，仅取合法字符串
  if (typeof uuid === 'string' && uuid) return uuid
  return Number(route.query.id)
})

/* ===== 渠道商持仓检查数据 + AI 运行 ===== */

const channelHoldingCheck = ref<ChannelHoldingCheckType | null>(null)
const loading = ref(false)
const aiLoading = ref(false)

/** 加载渠道商持仓检查（silent 用于轮询静默刷新，避免面板闪烁） */
async function loadData(silent = false) {
  if (!reviewId.value) return
  if (!silent) loading.value = true
  try {
    const res = await getChannelHoldingCheck(reviewId.value)
    if (res.code === 0) {
      channelHoldingCheck.value = res.data
    } else if (!silent) {
      ElMessage.error(res.message || '加载渠道商持仓检查失败')
    }
  } catch (e: any) {
    console.error('加载渠道商持仓检查失败:', e)
    if (!silent) ElMessage.error(e?.message || '加载渠道商持仓检查失败')
  } finally {
    if (!silent) loading.value = false
  }
}

/** 手动触发渠道商 AI 分析（异步启动器，进度通过轮询刷新） */
async function runAi() {
  if (!reviewId.value) return
  aiLoading.value = true
  try {
    const res = await runChannelHoldingCheckAi(reviewId.value)
    if (res.code === 0) {
      channelHoldingCheck.value = res.data
    } else {
      ElMessage.error(res.message || '渠道商 AI 启动失败')
    }
  } catch (e: any) {
    console.error('渠道商持仓检查 AI 失败:', e)
    ElMessage.error(e?.message || '渠道商持仓检查 AI 失败')
    await loadData().catch(() => {})
  } finally {
    aiLoading.value = false
  }
}

/* ---- AI 运行轮询（5s 间隔，AI_DONE/CONFIRMED 后停止） ---- */
const CHECK_POLL_INTERVAL = 5000
let pollTimer: ReturnType<typeof setInterval> | null = null

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

watch(() => channelHoldingCheck.value?.status, (status) => {
  if (status === 'AI_RUNNING') {
    if (pollTimer) return
    pollTimer = setInterval(() => {
      loadData(true)
    }, CHECK_POLL_INTERVAL)
  } else if (status === 'AI_DONE' || status === 'CONFIRMED') {
    stopPolling()
  }
})

onUnmounted(stopPolling)

/* ===== 复盘日期（用于计划默认日期） ===== */

/** 复盘日期 YYYY-MM-DD（从复盘详情 reviewTime 提取） */
const reviewDate = ref('')

async function loadReviewDate() {
  if (!reviewId.value) return
  try {
    const res = await getReviewDetail(reviewId.value)
    if (res.code === 0) {
      const time = res.data?.reviewTime
      if (time) reviewDate.value = String(time).slice(0, 10)
    }
  } catch { /* 加载失败使用默认当天日期 */ }
}

/** 添加计划默认日期：复盘日之后的下一个工作日（跳过周末与法定节假日） */
const defaultPlanDate = computed(() => getNextWorkingDay(reviewDate.value || undefined))

/* ===== 添加计划弹窗（按选中股票打开） ===== */

const {
  showPlanDialog, planSubmitting, planDefaultContent, planStock,
  handleAddPlan, handlePlanConfirm, handleMemoConfirm,
} = useReviewPlans({ currentHolding: null, currentNote: null })

/** 每只股票行内「添加计划」：以选中股票打开计划弹窗 */
function handleAddPlanForStock(stock: { stockCode: string; stockName?: string }) {
  handleAddPlan(stock)
}

/** 返回个人复盘页（skipRedirect=1 防止个人页自动跳转造成循环） */
function goBack() {
  router.push({ path: '/reviews/personal', query: { uuid: String(reviewId.value || ''), skipRedirect: '1' } })
}

/** 完成个人复盘：跳回个人页并触发现有 handleComplete 完整流程（autoComplete=1） */
function goComplete() {
  router.push({ path: '/reviews/personal', query: { uuid: String(reviewId.value || ''), autoComplete: '1' } })
}

/* ===== 初始化 + 路由参数变化重载 ===== */

onMounted(() => {
  loadData()
  loadReviewDate()
})

watch(reviewId, (id, prevId) => {
  if (!id) return
  if (prevId !== undefined && id !== prevId) {
    channelHoldingCheck.value = null
    reviewDate.value = ''
    stopPolling()
    loadData()
    loadReviewDate()
  }
})
</script>

<template>
  <div class="channel-holding-check-page">
    <div class="chc-page-header">
      <el-button link @click="goBack">
        <el-icon><ArrowLeft /></el-icon>
        返回个人复盘
      </el-button>
      <div class="chc-page-header-right">
        <el-button type="success" @click="goComplete">
          <el-icon><Check /></el-icon>
          完成个人复盘
        </el-button>
      </div>
    </div>

    <!-- 复用渠道商持仓检查面板（AI 建议 + 三维度分析 + 每只股票行内「添加计划」） -->
    <ChannelHoldingCheck
      :check="channelHoldingCheck"
      :loading="loading"
      :ai-loading="aiLoading"
      @run-ai="runAi"
      @add-plan="handleAddPlanForStock"
    />
  </div>

  <!-- 添加计划弹框 -->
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

<style scoped>
.channel-holding-check-page {
  padding: 10px;
  margin: 0 auto;
}

.chc-page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 4px;
}

.chc-page-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
