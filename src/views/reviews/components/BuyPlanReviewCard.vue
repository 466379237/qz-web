<!--
 * BuyPlanReviewCard 交易记录 / 基数卡片
 * 位置：环节2 个股复盘，紧跟「关联计划」卡片。
 * 列表口径：只展示带 triggerMode 的条件单（4 类在库类型 + 历史上涨卖出灰显），
 * 普通做T 记录不在本卡片范围。派生逻辑集中在 useConditionOrders，避免单文件臃肿。
 * 违纪记录不在本卡片展示，改由股票名称行「违纪 N」标签触发只读弹窗。
-->
<template>
  <div class="collapse-card buy-plan-card" data-toc-key="buyPlan">
    <div class="collapse-card__header" @click="expanded = !expanded">
      <span class="collapse-card__title">
        交易记录
      </span>
      <div class="collapse-card__actions">
        <el-button size="small" type="primary" @click.stop="dialogVisible = true">
          <el-icon><Plus /></el-icon> 添加记录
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

          <!-- 汇总 KPI：状态分布 / 数量汇总 / 触发价区间 / 临期提醒 -->
          <ConditionOrderSummary
            v-if="orders.length > 0"
            :summary="summary"
            :active-bucket="activeBucket"
            :highlight-expiring="highlightExpiring"
            @toggle-bucket="toggleBucket"
            @toggle-expiring="toggleExpiringHighlight"
          />

          <!-- 列表头：条件单计数 + 清除筛选 + 统一排序（组内重排，组顺序固定） -->
          <div v-if="orders.length > 0" class="co-listhead">
            <span class="co-listhead__title">条件单（{{ orders.length }}）</span>
            <div class="co-listhead__right">
              <el-button v-if="activeBucket || highlightExpiring" size="small" text @click="clearFilters">
                清除筛选
              </el-button>
              <el-select :model-value="sortKey" size="small" style="width: 150px" @update:model-value="setSort">
                <el-option v-for="opt in sortOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </div>
          </div>

          <el-empty
            v-if="orders.length === 0"
            description="该股票暂无条件单记录，点击「添加记录」创建"
            :image-size="48"
          />

          <div v-else class="co-groups">
            <div
              v-for="group in groups"
              :key="group.bucket"
              v-show="group.items.length > 0"
              class="co-group"
            >
              <div class="co-group__header" @click="toggleGroupExpand(group.bucket)">
                <el-icon class="co-group__arrow" :class="{ 'is-expanded': isGroupExpanded(group.bucket) }">
                  <ArrowDown />
                </el-icon>
                <el-tag size="small" :type="bucketMeta(group.bucket).tagType" effect="light">
                  {{ bucketMeta(group.bucket).label }}
                </el-tag>
                <span class="co-group__count">{{ group.items.length }} 条</span>
                <span class="co-group__plan">计划 {{ groupPlanQty(group) }} 股</span>
              </div>
              <el-collapse-transition>
                <div v-show="isGroupExpanded(group.bucket)" class="co-group__body">
                  <ConditionOrderRow
                    v-for="vm in group.items"
                    :key="vm.record.id"
                    :vm="vm"
                    :deleting="deletingId === vm.record.id"
                    @delete="handleDeleteById"
                  />
                </div>
              </el-collapse-transition>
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
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { getSecurityType } from '@/utils/securityType'
import { getStockBaseline, resetStockBaseline } from '@/api/buyPlan'
import { createDoTRecord, deleteDoTRecord, getDoTRecords } from '@/api/doT'
import { doTErrorMessage } from '@/utils/doT'
import type {
  DoTRecord,
  DoTSecurityType,
  DoTTargetMode,
  DoTTriggerMode,
  StockBaseline,
} from '@/types'
import { BASELINE_SOURCE_LABEL } from '@/constants/buyPlan'
import {
  CONDITION_BUCKET_META,
  CONDITION_SORT_OPTIONS,
  useConditionOrders,
  type ConditionBucket,
  type ConditionGroup,
  type ConditionOrderDraft,
} from '../composables/useConditionOrders'
import { Plus, ArrowDown } from '@element-plus/icons-vue'
import ConditionOrderSummary from './ConditionOrderSummary.vue'
import ConditionOrderRow from './ConditionOrderRow.vue'
import BuyPlanFormDialog from './BuyPlanFormDialog.vue'

defineOptions({ name: 'BuyPlanReviewCard' })

const reviewStore = useReviewFlowStore()
/** 当前标的与复盘日直接取复盘 store */
const currentHolding = computed(() => reviewStore.currentHolding)
const currentReviewDate = computed(() => reviewStore.currentReviewDate)

/** 卡片默认展开：交易记录是新能力，收起会让用户找不到 */
const expanded = ref(true)
const loading = ref(false)
const planSubmitting = ref(false)
const deletingId = ref<number | null>(null)
const dialogVisible = ref(false)

const records = ref<DoTRecord[]>([])
const baseline = ref<StockBaseline | null>(null)

const stockCode = computed(() => String(currentHolding.value?.stockCode || ''))
const securityType = computed(() => getSecurityType(stockCode.value))
const baselineSourceLabel = computed(() => (
  baseline.value ? BASELINE_SOURCE_LABEL[baseline.value.baselineSource] || baseline.value.baselineSource : ''
))
/** 复盘 id：store.reviewId 既可能是 uuid 也可能是数字 id，统一转字符串交给后端解析 */
const reviewUuid = computed(() => String(reviewStore.reviewId || ''))

/** 条件单派生视图模型（过滤 / 分组 / 排序 / KPI / 临期） */
const {
  orders,
  groups,
  summary,
  sortKey,
  activeBucket,
  highlightExpiring,
  setSort,
  toggleBucket,
  toggleExpiringHighlight,
  clearFilters,
} = useConditionOrders(records)

const sortOptions = CONDITION_SORT_OPTIONS
function bucketMeta(bucket: ConditionBucket) {
  return CONDITION_BUCKET_META[bucket]
}

/** 分组折叠状态：默认仅展开「待成交」；筛选激活时强制展开命中组 */
const expandedGroups = reactive<Record<ConditionBucket, boolean>>({
  pending: true,
  partial: false,
  filled: false,
  cancelled: false,
})
function isGroupExpanded(bucket: ConditionBucket): boolean {
  return expandedGroups[bucket] || !!activeBucket.value || highlightExpiring.value
}
function toggleGroupExpand(bucket: ConditionBucket) {
  expandedGroups[bucket] = !expandedGroups[bucket]
}
function groupPlanQty(group: ConditionGroup): number {
  return group.items.reduce((sum, item) => sum + item.planQty, 0)
}

/** 后端 DATE 列可能返回 ISO 时间串，这里统一截成 YYYY-MM-DD */
function normalizeDate(value?: string | null): string {
  return String(value || '').slice(0, 10)
}

async function load() {
  const code = stockCode.value
  if (!code) {
    records.value = []
    baseline.value = null
    return
  }
  loading.value = true
  try {
    // 条件单取最近 100 条（后端上限），按创建时间倒序；组内排序由 useConditionOrders 负责
    const [recordRes, baseRes] = await Promise.all([
      getDoTRecords({ stockCode: code, page: 1, pageSize: 100, sortField: 'createdAt', sortOrder: 'desc' }),
      getStockBaseline(code),
    ])
    records.value = recordRes.data?.list || []
    baseline.value = baseRes.data || null
  } catch {
    // 提醒卡片失败不影响复盘主流程，静默降级
  } finally {
    loading.value = false
  }
}

watch(stockCode, load, { immediate: true })

/**
 * 条件单弹窗确认 → 落库为 DoT 条件单记录。
 * 方向/触发价/数量/参数全部由 ConditionOrderTypeForm 校验后给出，这里只补齐股票上下文与登记日。
 */
async function handlePlanConfirm(draft: ConditionOrderDraft) {
  planSubmitting.value = true
  try {
    const res = await createDoTRecord({
      direction: draft.direction,
      stockCode: stockCode.value,
      stockName: currentHolding.value?.stockName || '',
      securityType: securityType.value as DoTSecurityType,
      openPrice: draft.openPrice,
      openQty: draft.openQty,
      // 登记日默认复盘日；后端 applyHiddenDefaults 兜底最近交易日
      openTime: currentReviewDate.value || undefined,
      triggerMode: draft.triggerMode as DoTTriggerMode,
      // targetMode 为前端类型必填项，显式传 RATE；targetRate / availableCash 由后端 applyHiddenDefaults 补齐
      targetMode: 'RATE' as DoTTargetMode,
      triggerParams: draft.triggerParams,
      note: draft.note,
      source: 'FORM',
    })
    if (res.code !== 0) {
      ElMessage.error(doTErrorMessage(res.code, res.message))
      return
    }
    ElMessage.success('条件单已创建')
    await load()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || error?.message || '创建失败')
  } finally {
    planSubmitting.value = false
  }
}

function handleDeleteById(id: number) {
  const record = records.value.find((item) => item.id === id)
  if (record) handleDeleteRecord(record)
}

async function handleDeleteRecord(record: DoTRecord) {
  try {
    await ElMessageBox.confirm(`确认删除 ${record.stockName} ${record.stockCode} 的这条交易记录？`, '删除记录', { type: 'warning' })
  } catch {
    return
  }
  deletingId.value = record.id
  try {
    await deleteDoTRecord(record.id)
    ElMessage.success('已删除')
    await load()
  } catch (error: any) {
    ElMessage.error(doTErrorMessage(error?.response?.data?.code, error?.response?.data?.message) || error?.message || '删除失败')
  } finally {
    deletingId.value = null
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
</script>

<style scoped>
@import './collapseCard.css';

.buy-plan-card {
  margin-bottom: 6px;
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

.co-listhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0 6px;
}
.co-listhead__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
}
.co-listhead__right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.co-groups {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.co-group {
  border: 1px solid var(--border-lighter, #ebeef5);
  border-radius: 4px;
  overflow: hidden;
}
.co-group__header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  background: var(--fill-color-lighter, #fafafa);
  cursor: pointer;
  user-select: none;
}
.co-group__header:hover {
  background: var(--fill-color-light, #f5f7fa);
}
.co-group__arrow {
  transition: transform 0.2s ease;
  color: var(--text-secondary, #909399);
}
.co-group__arrow.is-expanded {
  transform: rotate(90deg);
}
.co-group__count {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.co-group__plan {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.co-group__body {
  padding: 6px;
  background: #fff;
}
</style>
