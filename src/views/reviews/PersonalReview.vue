<template>
  <div class="personal-review-page">
  

    <div v-if="loading" class="loading-state">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else-if="!review" class="empty-state">
      <el-empty description="复盘记录不存在" />
    </div>

    <div v-else class="wizard-container">
      <div class="header-left">
        <el-button link @click="handleBack">
          <el-icon><ArrowLeft /></el-icon>
          返回列表
        </el-button>
        <h2 class="page-title">个人复盘 - {{ review?.title }}</h2>
      </div>
      <el-progress
        :percentage="progress"
        :stroke-width="8"
        :format="() => `${completedCount}/${holdings.length}`"
        class="wizard-progress"
      />

      <!-- 股票切换卡片栏 -->
      <div class="stock-tab-bar">
        <div
          v-for="(holding, index) in holdings"
          :key="holding.id || index"
          class="stock-tab-item"
          :class="{ 'is-active': index === currentIndex, 'is-draft': holding.personalReviewStatus === 'DRAFT', 'is-completed': holding.personalReviewStatus === 'COMPLETED' }"
          @click="handleTabClick(index)"
        >
          <span class="tab-stock-name">{{ holding.stockName }}</span>
          <span class="tab-stock-code">{{ holding.stockCode }}</span>
          <span v-if="holding.personalReviewStatus === 'DRAFT'" class="tab-status-dot draft" />
          <span v-else-if="holding.personalReviewStatus === 'COMPLETED'" class="tab-status-dot completed" />
          <span v-else class="tab-status-dot unedited" />
        </div>
      </div>

      <div v-if="holdings.length === 0" class="empty-holdings">
        <el-empty description="该复盘没有持股数据，请返回重新创建" />
        <el-button type="primary" @click="handleBack">返回复盘列表</el-button>
      </div>

      <div v-else-if="uneditedHoldings.length === 0 && currentIndex === 0" class="empty-holdings">
        <el-empty description="所有股票已复盘完成，请点击「完成个人复盘」提交" />
      </div>

      <div v-else-if="currentHolding" class="holding-card">
        <div class="stock-info">
          <div class="stock-name-row">
            <span class="stock-name">{{ currentHolding.stockName }}</span>
            <el-tag size="small" type="info">{{ currentHolding.stockCode }}</el-tag>
            <el-tag v-if="currentHolding.personalReviewStatus === 'DRAFT'" size="small" type="warning">草稿</el-tag>
            <el-tag v-else-if="currentHolding.personalReviewStatus === 'COMPLETED'" size="small" type="success">已完成</el-tag>
            <el-tag v-else size="small" type="info">未编辑</el-tag>
            <el-tag v-if="currentRiskStatus?.dangerLevel === 'danger'" type="danger" size="small" effect="dark" style="margin-left: 4px;">
              危险
            </el-tag>
            <el-tag v-else-if="currentRiskStatus?.dangerLevel === 'warning'" type="warning" size="small" style="margin-left: 4px;">
              注意
            </el-tag>
          </div>
          <div v-if="pnlInfo" class="stock-pnl" :class="{ 'profit': pnlInfo.isProfit, 'loss': !pnlInfo.isProfit }">
            {{ pnlInfo.text }}
          </div>
        </div>

        <div class="holding-metrics">
          <div class="metric-item">
            <span class="metric-label">持仓数量</span>
            <span class="metric-value">{{ currentHolding.quantity || '-' }}</span>
          </div>
          <div class="metric-item">
            <span class="metric-label">成本价</span>
            <span class="metric-value">{{ currentHolding.costPrice || '-' }}</span>
          </div>
          <div class="metric-item">
            <span class="metric-label">现价</span>
            <span class="metric-value">{{ currentHolding.latestPrice || '-' }}</span>
          </div>
          <div class="metric-item">
            <span class="metric-label">市值</span>
            <span class="metric-value">{{ currentHolding.marketValue || '-' }}</span>
          </div>
        </div>

        <el-divider />

        <!-- 股票评估穿梭框 -->
        <StockAssessment
          ref="assessmentRef"
          v-if="currentHolding?.stockCode"
          :stock-code="currentHolding.stockCode"
          style="margin-bottom: 16px;"
        />

        <!-- 策略配置（可折叠） -->
        <el-collapse v-model="activeStrategyPanel" style="margin-bottom: 16px;">
          <el-collapse-item title="策略配置" name="strategy">
            <div class="strategy-form">
              <div class="form-row">
                <div class="form-item">
                  <span class="form-label">交易策略</span>
                  <DictSelect
                    dict-key="trading_strategy"
                    :model-value="currentStrategyForm.tradingStrategy"
                    @update:model-value="updateStrategyField('tradingStrategy', $event)"
                    placeholder="选择交易策略"
                    size="small"
                  />
                </div>
                <div class="form-item">
                  <span class="form-label">网格交易</span>
                  <DictSelect
                    dict-key="grid_trading"
                    :model-value="currentStrategyForm.gridTrading"
                    @update:model-value="updateStrategyField('gridTrading', $event)"
                    placeholder="选择网格交易"
                    size="small"
                  />
                </div>
              </div>
              <div class="form-row">
                <div class="form-item">
                  <span class="form-label">股票锁定</span>
                  <el-input-number
                    :model-value="currentStrategyForm.stockLock"
                    @update:model-value="handleStrategyLockChange('stockLock', $event)"
                    :min="0"
                    size="small"
                    style="width: 160px;"
                  />
                </div>
                <div class="form-item">
                  <span class="form-label">金额锁定</span>
                  <el-input-number
                    :model-value="currentStrategyForm.amountLock"
                    @update:model-value="handleStrategyLockChange('amountLock', $event)"
                    :min="0"
                    :precision="2"
                    :step="100"
                    size="small"
                    style="width: 160px;"
                  />
                </div>
              </div>
            </div>
          </el-collapse-item>
        </el-collapse>

        <el-divider />

        <div class="review-input-section">
          <h4 class="section-title">个人复盘笔记</h4>
          <el-input
            v-model="currentNote"
            type="textarea"
            :rows="8"
            placeholder="请记录对这只股票的复盘思考：&#10;- 买入逻辑是否成立？&#10;- 当前走势是否符合预期？&#10;- 后续操作计划是什么？&#10;- 有什么经验教训？"
            class="review-textarea"
          />
        </div>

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
            <el-button type="success" @click="handleComplete" v-if="allDraft" :loading="submitting">
              <el-icon><Check /></el-icon>
              完成个人复盘
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 添加计划弹框 -->
  <PlanFormDialog
    v-model="showPlanDialog"
    :stock-code="currentHolding?.stockCode || ''"
    :stock-name="currentHolding?.stockName || ''"
    :loading="planSubmitting"
    @confirm="handlePlanConfirm"
  />
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, ArrowRight, Check, Plus } from '@element-plus/icons-vue'
import { getReviewDetail, completePersonalReview, saveHoldingReview, batchCompleteHoldings } from '@/api/review'
import { getStockPoolByCode, updateStockPool } from '@/api/stockPool'
import { createWeeklyPlan } from '@/api/weeklyPlan'
import StockAssessment from '@/components/stock/StockAssessment.vue'
import DictSelect from '@/components/base/DictSelect.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import type { ReviewRecord, ReviewHolding } from '@/types'
import type { WeeklyPlanDto } from '@/types'

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const submitting = ref(false)
const review = ref<ReviewRecord | null>(null)
const holdings = ref<ReviewHolding[]>([])
const currentIndex = ref(0)
const notesMap = ref<Record<number, string>>({})

/** 每只股票的股池数据缓存，key 为 stockCode（含风险状态 + 策略表单） */
const stockPoolDataMap = ref<Record<string, {
  dangerLevel: string
  stockStatus: string
  tradingStrategy: string
  gridTrading: string
  stockLock: number | undefined
  amountLock: number | undefined
  stockPoolId: number | undefined
}>>({})

/** 策略表单加载状态 */
const stockPoolLoading = ref(false)

/** 策略配置折叠面板状态 */
const activeStrategyPanel = ref(['strategy'])

/** StockAssessment 组件 ref */
const assessmentRef = ref()

/** 添加计划弹框显隐 */
const showPlanDialog = ref(false)
/** 添加计划提交中状态 */
const planSubmitting = ref(false)

const reviewId = computed(() => Number(route.query.id))

const currentHolding = computed(() => {
  return holdings.value[currentIndex.value] || null
})

const currentNote = computed({
  get: () => {
    if (!currentHolding.value?.id) return ''
    return notesMap.value[currentHolding.value.id] || ''
  },
  set: (val: string) => {
    if (currentHolding.value?.id) {
      notesMap.value[currentHolding.value.id] = val
    }
  }
})

const isLast = computed(() => currentIndex.value === holdings.value.length - 1)

const completedCount = computed(() => {
  // 使用 personalReviewStatus 判断已完成数量
  return holdings.value.filter(h => h.personalReviewStatus === 'COMPLETED' || h.personalReviewStatus === 'DRAFT').length
})

/** 未编辑的持股（personalReviewStatus 为 NULL） */
const uneditedHoldings = computed(() => {
  return holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
})

/** 是否所有持股都已编辑（没有 NULL/未编辑的） */
const allDraft = computed(() => {
  return holdings.value.length > 0 && holdings.value.every(
    h => h.personalReviewStatus !== null && h.personalReviewStatus !== undefined
  )
})

const progress = computed(() => {
  if (holdings.value.length === 0) return 0
  return Math.round((completedCount.value / holdings.value.length) * 100)
})

const pnlInfo = computed(() => {
  const h = currentHolding.value
  if (!h) return null
  const pnlRatio = Number(h.pnlRatio)
  if (isNaN(pnlRatio)) return null
  const isProfit = pnlRatio >= 0
  return {
    isProfit,
    text: `${isProfit ? '+' : ''}${pnlRatio.toFixed(2)}% (${h.unrealizedPnl || 0})`
  }
})

/** 当前股票的风险状态 */
const currentRiskStatus = computed(() => {
  if (!currentHolding.value?.stockCode) return null
  return stockPoolDataMap.value[currentHolding.value.stockCode] || null
})

/** 当前股票的策略表单数据（双向绑定） */
const currentStrategyForm = computed({
  get: () => {
    const code = currentHolding.value?.stockCode
    if (!code) return { tradingStrategy: '', gridTrading: '', stockLock: undefined, amountLock: undefined }
    const data = stockPoolDataMap.value[code]
    return {
      tradingStrategy: data?.tradingStrategy || '',
      gridTrading: data?.gridTrading || '',
      stockLock: data?.stockLock,
      amountLock: data?.amountLock,
    }
  },
  set: (val) => {
    const code = currentHolding.value?.stockCode
    if (!code) return
    if (!stockPoolDataMap.value[code]) {
      stockPoolDataMap.value[code] = { dangerLevel: '', stockStatus: '', tradingStrategy: '', gridTrading: '', stockLock: undefined, amountLock: undefined, stockPoolId: undefined }
    }
    Object.assign(stockPoolDataMap.value[code], val)
  }
})

const loadReview = async () => {
  try {
    loading.value = true
    const res = await getReviewDetail(reviewId.value)
    if (res.code === 0) {
      review.value = res.data
      // 排序：未编辑（NULL）排前面，草稿（DRAFT）次之，已完成（COMPLETED）最后
      const rawHoldings = res.data.holdings || []
      rawHoldings.sort((a, b) => {
        const order = { 'COMPLETED': 2, 'DRAFT': 1 }
        const aOrder = a.personalReviewStatus ? (order[a.personalReviewStatus as keyof typeof order] ?? 0) : 0
        const bOrder = b.personalReviewStatus ? (order[b.personalReviewStatus as keyof typeof order] ?? 0) : 0
        return aOrder - bOrder
      })
      holdings.value = rawHoldings

      // 初始化已有笔记
      holdings.value.forEach(h => {
        if (h.id && h.personalNote) {
          notesMap.value[h.id] = h.personalNote
        }
      })

      // 加载股池数据（风险状态 + 策略表单）
      await loadStockPoolData()
    } else {
      ElMessage.error(res.message || '加载复盘详情失败')
    }
  } catch (error) {
    console.error('加载复盘详情失败:', error)
    ElMessage.error('加载复盘详情失败')
  } finally {
    loading.value = false
  }
}

/** 加载所有持股的股池数据（风险状态 + 策略表单） */
async function loadStockPoolData() {
  const codeList = holdings.value.map(h => h.stockCode)
  if (codeList.length === 0) return
  stockPoolLoading.value = true
  const results = await Promise.allSettled(
    codeList.map(code => getStockPoolByCode(code))
  )
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      const data = result.value.data
      stockPoolDataMap.value[codeList[i]] = {
        dangerLevel: data.dangerLevel || '',
        stockStatus: data.stockStatus || '',
        tradingStrategy: data.tradingStrategy || '',
        gridTrading: data.gridTrading || '',
        stockLock: data.stockLock,
        amountLock: data.amountLock,
        stockPoolId: data.id,
      }
    }
  })
  stockPoolLoading.value = false
}

/** 保存当前股票的策略到 stock_pool */
async function saveCurrentStrategy() {
  const code = currentHolding.value?.stockCode
  if (!code) return
  const data = stockPoolDataMap.value[code]
  if (!data?.stockPoolId) return
  await updateStockPool(data.stockPoolId, {
    tradingStrategy: data.tradingStrategy || undefined,
    gridTrading: data.gridTrading || undefined,
    stockLock: data.stockLock,
    amountLock: data.amountLock,
  })
}

/** 保存当前持股的个人复盘笔记到 review_holdings，标记为 DRAFT */
async function saveCurrentHoldingReview() {
  const holding = currentHolding.value
  if (!holding?.id) return
  const note = currentNote.value?.trim() || ''
  await saveHoldingReview(holding.id, { personalNote: note })
}

/** 保存当前股票的评估条件（调用 StockAssessment 组件暴露的方法） */
async function saveCurrentAssessment() {
  if (assessmentRef.value?.saveAssessment) {
    await assessmentRef.value.saveAssessment()
  }
}

/** 更新策略表单字段 */
function updateStrategyField(field: string, val: any) {
  const code = currentHolding.value?.stockCode
  if (!code) return
  if (!stockPoolDataMap.value[code]) {
    stockPoolDataMap.value[code] = { dangerLevel: '', stockStatus: '', tradingStrategy: '', gridTrading: '', stockLock: undefined, amountLock: undefined, stockPoolId: undefined }
  }
  ;(stockPoolDataMap.value[code] as any)[field] = val
}

/** 股票锁定/金额锁定互斥 */
function handleStrategyLockChange(field: 'stockLock' | 'amountLock', val: number | undefined) {
  const code = currentHolding.value?.stockCode
  if (!code) return
  if (!stockPoolDataMap.value[code]) {
    stockPoolDataMap.value[code] = { dangerLevel: '', stockStatus: '', tradingStrategy: '', gridTrading: '', stockLock: undefined, amountLock: undefined, stockPoolId: undefined }
  }
  if (field === 'stockLock' && val && val > 0) {
    stockPoolDataMap.value[code].amountLock = undefined
  }
  if (field === 'amountLock' && val && val > 0) {
    stockPoolDataMap.value[code].stockLock = undefined
  }
  stockPoolDataMap.value[code][field] = val
}

const handlePrev = () => {
  if (currentIndex.value > 0) {
    currentIndex.value--
  }
}

const handleNext = async () => {
  // 如果没有未编辑的持股，不执行
  if (!holdings.value.some(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)) return

  // 并行保存：策略 + 笔记 + 评估条件，任一失败不阻塞切换
  await Promise.all([
    saveCurrentStrategy().catch(() => {}),
    saveCurrentHoldingReview().catch(() => {}),
    saveCurrentAssessment().catch(() => {}),
  ])
  ElMessage.success('已保存')

  // 检查当前股票是否有风险，有则弹出确认
  if (currentRiskStatus.value) {
    const { dangerLevel, stockStatus } = currentRiskStatus.value
    const isDanger = dangerLevel === 'danger' || stockStatus === '撤离'

    if (isDanger) {
      try {
        await ElMessageBox.confirm(
          `当前股票「${currentHolding.value?.stockName}」(${currentHolding.value?.stockCode}) 状态为「${dangerLevel === 'danger' ? '危险' : stockStatus}」，存在风险。\n请确认是否已充分评估风险，继续下一步？`,
          '风险提示',
          {
            confirmButtonText: '已知晓风险，继续',
            cancelButtonText: '返回检查',
            type: 'warning',
            distinguishCancelAndClose: true,
          }
        )
      } catch {
        // 用户取消，不跳转
        return
      }
    }
  }

  // 更新当前持股的本地状态为 DRAFT
  if (holdings.value[currentIndex.value]) {
    holdings.value[currentIndex.value].personalReviewStatus = 'DRAFT'
  }

  // 查找下一个未编辑的持股：先往后找，找不到则从头开始找
  let nextIndex = holdings.value.findIndex(
    (h, i) => i > currentIndex.value && (h.personalReviewStatus === null || h.personalReviewStatus === undefined)
  )
  if (nextIndex === -1) {
    nextIndex = holdings.value.findIndex(
      (h, i) => i < currentIndex.value && (h.personalReviewStatus === null || h.personalReviewStatus === undefined)
    )
  }
  if (nextIndex !== -1) {
    currentIndex.value = nextIndex
  }
}

/** 打开添加计划弹框 */
const handleAddPlan = () => {
  showPlanDialog.value = true
}

/** 计划表单确认提交 */
const handlePlanConfirm = async (data: WeeklyPlanDto) => {
  planSubmitting.value = true
  try {
    await createWeeklyPlan(data)
    showPlanDialog.value = false
    ElMessage.success('计划已创建')
  } catch {
    ElMessage.error('创建计划失败')
  } finally {
    planSubmitting.value = false
  }
}

const handleComplete = async () => {
  if (holdings.value.length === 0) {
    ElMessage.warning('没有需要复盘的股票')
    return
  }

  // 检查是否有仍未编辑的持股（personalReviewStatus 为 NULL）
  const unedited = holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
  if (unedited.length > 0) {
    const names = unedited.map(h => `${h.stockName}(${h.stockCode})`).join('、')
    ElMessage.warning(`还有 ${unedited.length} 只股票未完成个人复盘，请先逐只完成后提交：${names}`)
    return
  }

  // 弹窗确认是否完成所有复盘
  try {
    await ElMessageBox.confirm(
      '确定要完成所有股票的本次复查吗？提交后将批量标记为"已完成"，不可再编辑。',
      '确认完成',
      {
        confirmButtonText: '确认完成',
        cancelButtonText: '返回检查',
        type: 'info',
      }
    )
  } catch {
    return
  }

  submitting.value = true
  try {
    // 先保存所有股票的策略到 stock_pool
    const savePromises = Object.entries(stockPoolDataMap.value)
      .filter(([_, data]) => data.stockPoolId)
      .map(([code, data]) =>
        updateStockPool(data.stockPoolId!, {
          tradingStrategy: data.tradingStrategy || undefined,
          gridTrading: data.gridTrading || undefined,
          stockLock: data.stockLock,
          amountLock: data.amountLock,
        })
      )
    await Promise.allSettled(savePromises)

    // 批量完成所有持股复盘（DRAFT → COMPLETED）
    const res = await batchCompleteHoldings(reviewId.value)
    if (res.code === 0) {
      ElMessage.success('所有持股复盘已完成！')
      router.push({ path: '/reviews/detail', query: { id: reviewId.value } })
    } else {
      ElMessage.error(res.message || '保存失败，请重试')
    }
  } catch (error: any) {
    console.error('保存失败:', error)
    ElMessage.error(error?.message || '保存失败，请重试')
  } finally {
    submitting.value = false
  }
}

const handleBack = () => {
  router.back()
}

/** 跳转到复盘详情页查看已完成复盘 */
const handleViewHistory = () => {
  router.push({ path: '/reviews/detail', query: { id: reviewId.value } })
}

/** 点击卡片栏切换股票 */
function handleTabClick(index: number) {
  if (index === currentIndex.value) return
  currentIndex.value = index
}

onMounted(() => {
  loadReview()
})
</script>

<style scoped>
.personal-review-page {
  padding: 20px;
  max-width: 900px;
  margin: 0 auto;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  margin: 0;
}

.progress-text {
  font-size: 14px;
  color: var(--text-secondary, #909399);
}

.loading-state,
.empty-state {
  margin-top: 40px;
}

.wizard-container {
  background: var(--bg-card, #fff);
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

.wizard-progress {
  margin-bottom: 24px;
}

.empty-holdings {
  text-align: center;
  padding: 40px 0;
}

.holding-card {
  margin-top: 16px;
}

.stock-info {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
}

.stock-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stock-name {
  font-size: 24px;
  font-weight: 600;
}

.stock-pnl {
  font-size: 18px;
  font-weight: 600;
}

.stock-pnl.profit {
  color: #f56c6c;
}

.stock-pnl.loss {
  color: #67c23a;
}

.holding-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}

.metric-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  background: var(--bg-light, #f5f7fa);
  border-radius: 6px;
}

.metric-label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.metric-value {
  font-size: 16px;
  font-weight: 500;
}

.review-input-section {
  margin-bottom: 24px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 12px 0;
}

.review-textarea {
  width: 100%;
}

.wizard-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 16px;
  border-top: 1px solid var(--border, #ebeef5);
}

.wizard-actions-right {
  display: flex;
  gap: 8px;
}

.strategy-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.form-label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  font-weight: 500;
}

/* ===== 股票切换卡片栏 ===== */
.stock-tab-bar {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 12px 0;
  margin-bottom: 8px;
  scrollbar-width: thin;
  -webkit-overflow-scrolling: touch;
}

.stock-tab-bar::-webkit-scrollbar {
  height: 4px;
}

.stock-tab-bar::-webkit-scrollbar-thumb {
  background: #dcdfe6;
  border-radius: 2px;
}

.stock-tab-item {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  background: #fff;
  user-select: none;
}

.stock-tab-item:hover {
  border-color: #409eff;
  background: #ecf5ff;
}

.stock-tab-item.is-active {
  border-color: #409eff;
  background: #ecf5ff;
  box-shadow: 0 0 0 1px #409eff;
}

.stock-tab-item.is-draft {
  border-left: 3px solid #e6a23c;
}

.stock-tab-item.is-completed {
  border-left: 3px solid #67c23a;
}

.tab-stock-name {
  font-size: 13px;
  font-weight: 500;
  color: #303133;
}

.tab-stock-code {
  font-size: 11px;
  color: #909399;
}

.tab-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.tab-status-dot.unedited {
  background: #c0c4cc;
}

.tab-status-dot.draft {
  background: #e6a23c;
}

.tab-status-dot.completed {
  background: #67c23a;
}
</style>
