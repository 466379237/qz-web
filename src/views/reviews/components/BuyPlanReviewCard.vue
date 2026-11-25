<!--
 * BuyPlanReviewCard 买入计划 / 基数 / 违纪提醒卡片
 * 位置：环节2 个股复盘，紧跟「关联计划」卡片。
 * 口径：P0 只做检测 + 登记 + 提醒，不阻断复盘；「正T/倒T」文案复用 constants/doT.ts。
-->
<template>
  <div class="collapse-card buy-plan-card" data-toc-key="buyPlan">
    <div class="collapse-card__header" @click="expanded = !expanded">
      <span class="collapse-card__title">
        买入计划
        <el-badge v-if="pendingCount > 0" :value="pendingCount" type="danger" class="buy-plan-card__badge" />
      </span>
      <div class="collapse-card__actions">
        <el-button size="small" type="primary" @click.stop="dialogVisible = true">
          <el-icon><Plus /></el-icon> 添加计划
        </el-button>
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': expanded }">
          <ArrowDown />
        </el-icon>
      </div>
    </div>

    <el-collapse-transition>
      <div v-show="expanded" class="collapse-card__body">
        <div v-if="loading" class="buy-plan-card__loading">
          <el-skeleton :rows="2" animated />
        </div>

        <template v-else>
          <!-- 基数：首次成交即基数，可手动吸收合法加仓 -->
          <div class="buy-plan-card__baseline">
            <span class="buy-plan-card__label">当前基数</span>
            <template v-if="baseline">
              <span class="buy-plan-card__value">{{ baseline.baselineQty }} 股</span>
              <span class="buy-plan-card__meta">
                余额 {{ baseline.baselineShareBalance }} 股 ·
                {{ baselineSourceLabel }} · {{ normalizeDate(baseline.baselineTradeDate) }}
              </span>
            </template>
            <span v-else class="buy-plan-card__meta">尚未建立（首次成交或手动设置后生效）</span>
            <el-button size="small" text type="primary" @click="handleSetBaseline">设为当前持仓</el-button>
          </div>

          <!-- 计划列表 -->
          <div class="buy-plan-card__section-title">买入计划（{{ plans.length }}）</div>
          <el-empty v-if="plans.length === 0" description="该股票暂无买入计划" :image-size="48" />
          <div v-for="plan in plans" :key="plan.id" class="buy-plan-card__item">
            <div class="buy-plan-card__item-main">
              <el-tag size="small" :type="statusMeta(plan.conditionStatus).type" effect="light">
                {{ statusMeta(plan.conditionStatus).label }}
              </el-tag>
              <span class="buy-plan-card__item-text">
                {{ triggerLabel(plan.triggerType) }} {{ plan.triggerPrice }}
              </span>
              <span class="buy-plan-card__meta">
                {{ plan.planQty }} 股 · {{ normalizeDate(plan.validFrom) }} ~ {{ normalizeDate(plan.validUntil) }}
                · 已成交 {{ plan.executedQty }}
              </span>
            </div>
            <el-button
              v-if="canCancel(plan)"
              size="small"
              text
              type="danger"
              :loading="cancellingId === plan.id"
              @click="handleCancelPlan(plan)"
            >撤销</el-button>
          </div>

          <!-- 违纪提醒：只提醒，不阻断复盘 -->
          <div class="buy-plan-card__section-title">
            违纪提醒（{{ pendingCount }}）
          </div>
          <el-empty v-if="violations.length === 0" description="暂无违纪提醒" :image-size="48" />
          <div v-for="item in recentViolations" :key="item.id" class="buy-plan-card__item buy-plan-card__item--violation">
            <div class="buy-plan-card__item-main">
              <el-tag size="small" :type="severityMeta(item.severity).type" effect="dark">
                {{ severityMeta(item.severity).label }}
              </el-tag>
              <span class="buy-plan-card__item-text">{{ typeLabel(item.violationType) }}</span>
              <div class="buy-plan-card__detail">{{ item.operationDetail }}</div>
              <span class="buy-plan-card__meta">
                {{ normalizeDate(item.tradeDate) }} · 当日第 {{ item.occurrenceNo }} 条 · {{ statusLabel(item.status) }}
              </span>
            </div>
            <div v-if="item.status === 'PENDING'" class="buy-plan-card__actions">
              <el-button size="small" text @click="handleViolation(item, 'WAIVED')">豁免</el-button>
              <el-button size="small" text type="warning" @click="handleViolation(item, 'DISMISSED')">忽略</el-button>
              <el-button size="small" type="primary" plain @click="handleViolation(item, 'DISMISSED', true)">
                忽略并设为基数
              </el-button>
            </div>
          </div>
        </template>
      </div>
    </el-collapse-transition>

    <BuyPlanFormDialog
      v-model="dialogVisible"
      :stock-code="currentHolding?.stockCode || ''"
      :stock-name="currentHolding?.stockName || ''"
      :security-type="securityType"
      :plan-date="currentReviewDate || ''"
      :review-uuid="reviewUuid"
      :loading="planSubmitting"
      @confirm="handlePlanConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { getSecurityType } from '@/utils/securityType'
import { createBuyPlan, getBuyPlans, updateBuyPlan, getStockBaseline, resetStockBaseline } from '@/api/buyPlan'
import { getDisciplineList, updateDisciplineStatus } from '@/api/discipline'
import {
  BASELINE_SOURCE_LABEL,
  BUY_PLAN_STATUS_META,
  BUY_PLAN_TRIGGER_LABEL,
  DISCIPLINE_SEVERITY_META,
  DISCIPLINE_STATUS_LABEL,
  DISCIPLINE_TYPE_LABEL,
} from '@/constants/buyPlan'
import type {
  BuyPlan,
  CreateBuyPlanDto,
  DisciplineViolation,
  StockBaseline,
} from '@/types'
import BuyPlanFormDialog from './BuyPlanFormDialog.vue'

defineOptions({ name: 'BuyPlanReviewCard' })

const reviewStore = useReviewFlowStore()
/** 当前标的与复盘日直接取复盘 store（inject 上下文是 .js 模块，无类型声明） */
const currentHolding = computed(() => reviewStore.currentHolding)
const currentReviewDate = computed(() => reviewStore.currentReviewDate)

/** 卡片默认展开：买入计划是新能力，收起会让用户找不到 */
const expanded = ref(true)
const loading = ref(false)
const planSubmitting = ref(false)
const cancellingId = ref<number | null>(null)
const dialogVisible = ref(false)

const plans = ref<BuyPlan[]>([])
const baseline = ref<StockBaseline | null>(null)
const violations = ref<DisciplineViolation[]>([])

const stockCode = computed(() => String(currentHolding.value?.stockCode || ''))
const securityType = computed(() => getSecurityType(stockCode.value))
const pendingCount = computed(() => violations.value.filter((v) => v.status === 'PENDING').length)
/** 列表只展示最近 5 条，避免历史违纪把卡片撑长 */
const recentViolations = computed(() => violations.value.slice(0, 5))
const baselineSourceLabel = computed(() => (
  baseline.value ? BASELINE_SOURCE_LABEL[baseline.value.baselineSource] || baseline.value.baselineSource : ''
))
/** 复盘 id：store.reviewId 既可能是 uuid 也可能是数字 id，统一转字符串交给后端解析 */
const reviewUuid = computed(() => String(reviewStore.reviewId || ''))

const statusMeta = (status: string) => BUY_PLAN_STATUS_META[status as BuyPlan['conditionStatus']] || { label: status, type: 'info' }
const triggerLabel = (type: string) => BUY_PLAN_TRIGGER_LABEL[type as BuyPlan['triggerType']] || type
const severityMeta = (severity: string) => DISCIPLINE_SEVERITY_META[severity as DisciplineViolation['severity']] || { label: severity, type: 'info' }
const typeLabel = (type: string) => DISCIPLINE_TYPE_LABEL[type as DisciplineViolation['violationType']] || type
const statusLabel = (status: string) => DISCIPLINE_STATUS_LABEL[status as DisciplineViolation['status']] || status
const canCancel = (plan: BuyPlan) => plan.conditionStatus === 'PENDING' || plan.conditionStatus === 'PARTIAL_FILLED'

/** 后端 DATE 列可能返回 ISO 时间串，这里统一截成 YYYY-MM-DD */
function normalizeDate(value?: string | null): string {
  return String(value || '').slice(0, 10)
}

async function load() {
  const code = stockCode.value
  if (!code) {
    plans.value = []
    baseline.value = null
    violations.value = []
    return
  }
  loading.value = true
  try {
    const [planRes, baseRes, violationRes] = await Promise.all([
      getBuyPlans({ stockCode: code }),
      getStockBaseline(code),
      getDisciplineList({ stockCode: code }),
    ])
    plans.value = planRes.data || []
    baseline.value = baseRes.data || null
    violations.value = violationRes.data || []
  } catch {
    // 提醒卡片失败不影响复盘主流程，静默降级
  } finally {
    loading.value = false
  }
}

watch(stockCode, load, { immediate: true })

async function handlePlanConfirm(data: CreateBuyPlanDto) {
  planSubmitting.value = true
  try {
    await createBuyPlan(data)
    ElMessage.success('买入计划已创建')
    await load()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || error?.message || '创建失败')
  } finally {
    planSubmitting.value = false
  }
}

async function handleCancelPlan(plan: BuyPlan) {
  try {
    await ElMessageBox.confirm(`确认撤销 ${plan.stockName} ${plan.stockCode} 的买入计划？`, '撤销计划', { type: 'warning' })
  } catch {
    return
  }
  cancellingId.value = plan.id
  try {
    await updateBuyPlan(plan.id, { conditionStatus: 'CANCELLED' })
    ElMessage.success('已撤销')
    await load()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || error?.message || '撤销失败')
  } finally {
    cancellingId.value = null
  }
}

async function handleSetBaseline() {
  const holding = currentHolding.value
  const qty = Number(holding?.quantity) || 0
  if (!holding?.stockCode) return
  if (qty <= 0) {
    ElMessage.warning('当前持股数量为 0，无法设为基数')
    return
  }
  try {
    await ElMessageBox.confirm(
      `将 ${holding.stockName}(${holding.stockCode}) 当前持股 ${qty} 股设为基数？后续检测以该数量为基准。`,
      '设为基数',
      { type: 'warning' },
    )
  } catch {
    return
  }
  try {
    await resetStockBaseline({
      stockCode: holding.stockCode,
      stockName: holding.stockName,
      baselineQty: qty,
      baselineShareBalance: qty,
      note: '复盘页手动设为基数',
    })
    ElMessage.success('已设为基数')
    await load()
    // 通知指标网格重载基数/做T数（同页即时生效，无需切股）
    reviewStore.bumpShareQtyRefresh()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || error?.message || '设置失败')
  }
}

async function handleViolation(item: DisciplineViolation, status: 'ACKNOWLEDGED' | 'DISMISSED' | 'WAIVED', adoptBaseline = false) {
  try {
    await updateDisciplineStatus(item.id, { status, adoptBaseline })
    ElMessage.success(adoptBaseline ? '已忽略并把当前持仓设为基数' : '已更新')
    await load()
    // 仅「忽略并设为基数」会改变基数，此时同步刷新指标网格
    if (adoptBaseline) reviewStore.bumpShareQtyRefresh()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || error?.message || '操作失败')
  }
}
</script>

<style scoped>
@import './collapseCard.css';

.buy-plan-card {
  margin-bottom: 6px;
}

.buy-plan-card__badge {
  margin-left: 8px;
}

.buy-plan-card__loading {
  padding: 8px;
}

.buy-plan-card__baseline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px;
  margin-bottom: 8px;
  background: var(--fill-color-light, #f5f7fa);
  border-radius: 4px;
}

.buy-plan-card__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.buy-plan-card__value {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary, #409eff);
}

.buy-plan-card__meta {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.buy-plan-card__section-title {
  margin: 8px 0 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.buy-plan-card__item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  margin-bottom: 6px;
  background: var(--fill-color-lighter, #fafafa);
  border: 1px solid var(--border-lighter, #ebeef5);
  border-radius: 4px;
}

.buy-plan-card__item--violation {
  border-left: 3px solid var(--el-color-danger, #f56c6c);
}

.buy-plan-card__item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.buy-plan-card__item-text {
  font-size: 13px;
  color: var(--text-primary, #303133);
}

.buy-plan-card__detail {
  width: 100%;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-regular, #606266);
}

.buy-plan-card__actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}
</style>
