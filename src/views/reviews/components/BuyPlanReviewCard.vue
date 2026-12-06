<!--
 * BuyPlanReviewCard 条件单 / 基数卡片
 * 位置：环节2 个股复盘，紧跟「关联计划」卡片。
 * 列表口径：只展示带 triggerMode 的条件单（4 类在库类型 + 历史上涨卖出灰显），
 * 本卡片同时承载「条件交易配置」（止盈止损/网格/锁定，原来单独一张卡，现已并入）；
 * 普通做T 记录不在本卡片范围。派生逻辑集中在 useConditionOrders，避免单文件臃肿。
 * 违纪记录不在本卡片展示，改由股票名称行「违纪 N」标签触发只读弹窗。
-->
<template>
  <div class="collapse-card buy-plan-card" data-toc-key="buyPlan">
    <div class="collapse-card__header" @click="expanded = !expanded">
      <span class="collapse-card__title">交易与风控</span>
      <div class="collapse-card__actions">
        <el-tag
          v-if="!hasStopLossPrice"
          size="small"
          type="danger"
          effect="dark"
          :title="`未配置止损价，无法进入下一只/完成复盘`"
          @click.stop="handleOpenConfig"
        >未配止损</el-tag>
        <el-button v-if="activeTab === 'records'" size="small" type="primary" @click.stop="dialogVisible = true">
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
          <!-- 基数信息属于交易口径，常驻展示；历史配置回显降到配置页签底部 -->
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
            <span class="buy-plan-card__meta">做T数 {{ currentDotQty }} 股 · 实际持仓 {{ currentHoldingQty }} 股</span>
            <el-button size="small" text type="primary" @click="settingVisible = true">设置</el-button>
          </div>

          <el-tabs v-model="activeTab" class="buy-plan-card__tabs">
            <el-tab-pane label="条件单记录" name="records">
              <ConditionOrderSummary v-if="orders.length > 0" :summary="summary" />

              <div v-if="orders.length > 0" class="co-toolbar">
                <el-select :model-value="activeBucket" clearable placeholder="全部状态" size="small" style="width: 130px" @update:model-value="setBucketFilter">
                  <el-option v-for="bucket in bucketOptions" :key="bucket.value" :label="bucket.label" :value="bucket.value" />
                </el-select>
                <el-button :type="highlightExpiring ? 'warning' : 'default'" size="small" plain @click="toggleExpiringHighlight">
                  仅看临期
                </el-button>
                <el-select :model-value="sortKey" size="small" style="width: 150px" @update:model-value="setSort">
                  <el-option v-for="opt in sortOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
                </el-select>
                <el-button v-if="activeBucket || highlightExpiring" size="small" text @click="clearFilters">清除筛选</el-button>
                <span class="co-toolbar__count">显示 {{ displayOrders.length }} / {{ orders.length }} 条</span>
              </div>

              <el-empty
                v-if="orders.length === 0"
                description="该股票暂无条件单记录，点击「添加记录」创建"
                :image-size="48"
              />
              <el-empty
                v-else-if="displayOrders.length === 0"
                description="当前筛选条件下没有条件单"
                :image-size="48"
              />
              <div v-else class="co-list">
                <ConditionOrderRow
                  v-for="vm in displayOrders"
                  :key="vm.record.id"
                  :vm="vm"
                  :deleting="deletingId === vm.record.id"
                  :converting="convertingId === vm.record.id"
                  :extending="extendingId === vm.record.id"
                  @delete="handleDeleteById"
                  @convert="handleConvertById"
                  @extend="handleExtendById"
                />
              </div>
            </el-tab-pane>

            <el-tab-pane label="条件交易配置" name="config">
              <ConditionTradingCard embedded />

              <div v-if="echoableCandidates.length" class="co-legacy">
                <div class="co-legacy__head">
                  <strong>历史配置</strong>
                  <span>检测到完整旧参数，可生成条件单记录。</span>
                </div>
                <el-button size="small" type="warning" plain :loading="echoing" @click="handleEchoLegacy">
                  回显旧配置（{{ echoableCandidates.length }}）
                </el-button>
              </div>
            </el-tab-pane>
          </el-tabs>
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
      :price="currentPrice"
      :loading="planSubmitting"
      @confirm="handlePlanConfirm"
    />

    <BaselineSettingDialog
      v-model="settingVisible"
      :stock-code="stockCode"
      :stock-name="currentHolding?.stockName || ''"
      :holding-qty="currentHoldingQty"
      :baseline-qty="baseline?.baselineQty || 0"
      :dot-qty="currentDotQty"
      :price="currentPrice"
      :loading="settingSaving"
      @confirm="handleSettingConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { getSecurityType } from '@/utils/securityType'
import { getPriceDigits } from '@/utils/format'
import { toReviewDraft } from '@/utils/conditionOrderAdapters'
import { convertDoTToBaseline, getShareQuantity, getStockBaseline, resetStockBaseline } from '@/api/buyPlan'
import { createDoTRecord, deleteDoTRecord, extendDoTRecordValidity, getDoTRecords } from '@/api/doT'
import { doTErrorMessage } from '@/utils/doT'
import type {
  DoTRecord,
  DoTSecurityType,
  DoTTargetMode,
  DoTTriggerMode,
  StockBaseline,
  StockShareQuantity,
} from '@/types'
import { BASELINE_SOURCE_LABEL } from '@/constants/buyPlan'
import {
  CONDITION_BUCKET_META,
  CONDITION_BUCKET_ORDER,
  CONDITION_SORT_OPTIONS,
  useConditionOrders,
  type ConditionBucket,
  type ConditionOrderDraft,
} from '../composables/useConditionOrders'
import { Plus, ArrowDown } from '@element-plus/icons-vue'
import ConditionOrderSummary from './ConditionOrderSummary.vue'
import ConditionOrderRow from './ConditionOrderRow.vue'
import BuyPlanFormDialog from './BuyPlanFormDialog.vue'
import ConditionTradingCard from './ConditionTradingCard.vue'
import BaselineSettingDialog from './BaselineSettingDialog.vue'

defineOptions({ name: 'BuyPlanReviewCard' })

const reviewStore = useReviewFlowStore()
/** 当前标的与复盘日直接取复盘 store */
const currentHolding = computed(() => reviewStore.currentHolding)
const currentReviewDate = computed(() => reviewStore.currentReviewDate)
/** 现价：与个人复盘其余卡片同源（权威日K收盘价），供条件单表单按现价预填 */
// 上下文是 JS composable（无类型声明），这里显式断言避免 vue-tsc 把它推成 {}
const { officialQuote, sectionCollapseMap, strategyForm } = usePersonalReviewContext() as any
/** 止损价是提交门禁：>0 才算配了 */
const hasStopLossPrice = computed(() => Number(strategyForm?.stopLossPrice) > 0)
const currentPrice = computed(() => Number(officialQuote.value?.close) || 0)

/** 卡片默认展开：交易记录是新能力，收起会让用户找不到 */
const expanded = ref(true)
const activeTab = ref<'records' | 'config'>('records')

function handleOpenConfig() {
  expanded.value = true
  activeTab.value = 'config'
}

/**
 * 「需更新止损价」推荐卡 / 提交门禁「去上调」会跳到条件交易锚点，
 * 条件交易现在内嵌在本卡里：外层没展开的话滚过去是空白，所以这里联动展开并切换到配置页签。
 */
watch(
  () => sectionCollapseMap?.conditionTrading,
  (visible?: boolean) => { if (visible) handleOpenConfig() },
)

/** 目录「条件单」/「去上调止损」跳转时展开本卡（外部无法直接改组件内部状态，用事件通知） */
function handleExpandRequest() {
  expanded.value = true
  activeTab.value = 'config'
}
onMounted(() => window.addEventListener('qz:expand-buy-plan', handleExpandRequest))
onUnmounted(() => window.removeEventListener('qz:expand-buy-plan', handleExpandRequest))
const loading = ref(false)
const planSubmitting = ref(false)
const deletingId = ref<number | null>(null)
const convertingId = ref<number | null>(null)
const extendingId = ref<number | null>(null)
const echoing = ref(false)
const dialogVisible = ref(false)
/** 「设置」弹窗：基数 + 做T数一起调整 */
const settingVisible = ref(false)
const settingSaving = ref(false)

const records = ref<DoTRecord[]>([])
const baseline = ref<StockBaseline | null>(null)
/** 持股数量三类口径（基数 / 做T数 / 实际持仓），供「设置」弹窗预填 */
const shareQty = ref<StockShareQuantity | null>(null)
const currentDotQty = computed(() => Number(shareQty.value?.dotQty) || 0)
/** 与原「设为当前持仓」同源：优先取复盘页当前持股，兜底股池快照 */
const currentHoldingQty = computed(() =>
  Number(currentHolding.value?.quantity) || Number(shareQty.value?.holdingQty) || 0,
)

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
  visibleOrders,
  summary,
  sortKey,
  activeBucket,
  highlightExpiring,
  setSort,
  toggleExpiringHighlight,
  clearFilters,
} = useConditionOrders(records)

const sortOptions = CONDITION_SORT_OPTIONS
const bucketOptions = CONDITION_BUCKET_ORDER.map((bucket) => ({
  value: bucket,
  label: CONDITION_BUCKET_META[bucket].label,
}))

/** 默认只看仍需处理的条件单；用户主动筛选后再展示对应状态。 */
const displayOrders = computed(() => {
  if (activeBucket.value || highlightExpiring.value) return visibleOrders.value
  return visibleOrders.value.filter((item) => item.bucket === 'pending' || item.bucket === 'partial')
})

function setBucketFilter(bucket: ConditionBucket | undefined) {
  activeBucket.value = bucket || null
  if (bucket) highlightExpiring.value = false
}

/** 后端 DATE 列可能返回 ISO 时间串，这里统一截成 YYYY-MM-DD */
function normalizeDate(value?: string | null): string {
  return String(value || '').slice(0, 10)
}

/**
 * 拉取条件单 + 基数 + 持股数量三类口径（做T数 / 实际持仓供「设置」弹窗预填）。
 * silent=true 用于「后台补刷」（聊天登记完成、从别的页签切回来）：不切骨架屏，
 * 避免列表已经有数据时闪一下白。
 */
async function load(options?: { silent?: boolean }) {
  const code = stockCode.value
  if (!code) {
    records.value = []
    baseline.value = null
    shareQty.value = null
    return
  }
  if (!options?.silent) loading.value = true
  try {
    // 条件单取最近 100 条（后端上限），按创建时间倒序；组内排序由 useConditionOrders 负责
    // 三个数据源各自容错：某一个挂了不影响另外两个回显
    const [recordRes, baseRes, qtyRes] = await Promise.all([
      getDoTRecords({ stockCode: code, page: 1, pageSize: 100, sortField: 'createdAt', sortOrder: 'desc' })
        .catch(() => null),
      getStockBaseline(code).catch(() => null),
      getShareQuantity(code).catch(() => null),
    ])
    records.value = recordRes?.data?.list || []
    baseline.value = baseRes?.data || null
    shareQty.value = qtyRes?.data || null
  } catch (error) {
    // 不再完全静默：条件单为空是「真没数据」还是「接口挂了」必须能区分，
    // 否则用户只看到空列表，排查时日志里一个字都没有。
    console.warn('[BuyPlanReviewCard] 条件单/基数加载失败', stockCode.value, error)
  } finally {
    loading.value = false
  }
}

watch(stockCode, () => load(), { immediate: true })

/**
 * 做T / 条件单数据在别处被改动后的补刷（全局事件，由聊天确认、做T页增删跑完派发）。
 *
 * 缺这段时的真实故障：用户在聊天窗确认「登记 2 笔做T」，后端已落库，
 * 但复盘页最后一次加载在这之前，条件单卡片一直显示旧列表（甚至空），只能手动 F5。
 */
function handleDoTRecordsChanged() {
  void load({ silent: true })
}

onMounted(() => window.addEventListener('qz:dot-records-changed', handleDoTRecordsChanged))
onUnmounted(() => window.removeEventListener('qz:dot-records-changed', handleDoTRecordsChanged))

/**
 * keep-alive 从别的页签切回来补刷一次：在「日内做T」页删掉记录后返回复盘页，
 * 组件不会重新挂载，watch 也不触发，不补这一下列表就还是老数据。
 * 首次激活与 onMounted 的 immediate watch 重叠，跳过避免重复请求。
 */
let activatedOnce = false
onActivated(() => {
  if (!activatedOnce) {
    activatedOnce = true
    return
  }
  void load({ silent: true })
})

/**
 * 条件单弹窗确认 → 落库为 DoT 条件单记录。
 * 方向/触发价/数量/参数由统一表单 ConditionOrderForm 校验并经 toReviewDraft 转换，这里只补齐股票上下文与登记日。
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

/**
 * 转换：把这笔未完成的做T数并入基数（正T加基数、反T减基数，持股总数不变）
 *
 * 为什么放这里：做T数本质是「临时持股」，用户确认它是长期持仓后应该并进基数，
 * 否则这笔会一直挂在做T里，每天对账都被当成未平仓。
 */
async function handleConvertById(id: number) {
  const record = records.value.find((item) => item.id === id)
  if (!record) return
  const remaining = Math.max(0, (Number(record.openQty) || 0) - (Number(record.closeQty) || 0))
  if (remaining <= 0) {
    ElMessage.warning('这笔做T已经没有剩余数量，无法转换')
    return
  }
  const directionText = record.direction === 'BUY_FIRST' ? '正T（并入后基数增加）' : '反T（并入后基数减少）'
  try {
    await ElMessageBox.confirm(
      `把这笔 ${directionText} 的 ${remaining} 股做T数并入基数？转换后做T数减少、基数同步变化，实际持股总数不变。`,
      '做T数转基数',
      { type: 'warning' },
    )
  } catch {
    return
  }
  convertingId.value = id
  try {
    const res = await convertDoTToBaseline({ stockCode: stockCode.value, recordIds: [id] })
    if (res.code !== 0) {
      ElMessage.error(doTErrorMessage(res.code, res.message))
      return
    }
    const delta = Number((res.data as any)?.delta ?? 0)
    ElMessage.success(`已并入基数${delta ? `（基数 ${delta > 0 ? '+' : ''}${delta} 股）` : ''}`)
    await load()
    // 基数/做T数都变了，通知指标网格同页重载
    reviewStore.bumpShareQtyRefresh()
  } catch (error: any) {
    ElMessage.error(
      doTErrorMessage(error?.response?.data?.code, error?.response?.data?.message)
      || error?.message
      || '转换失败',
    )
  } finally {
    convertingId.value = null
  }
}

/**
 * 延期：把条件单有效期往后推 N 天（只改 trigger_params.validDays，不动成交腿/持仓）
 * 弹窗让用户填天数，默认 3 天；有效期 = 开仓日 + 有效天数，所以新到期日 = 旧到期日 + N 天。
 */
async function handleExtendById(id: number) {
  const vm = orders.value.find((item) => item.record.id === id)
  if (!vm?.validUntil) return
  let daysText = ''
  try {
    const result = await ElMessageBox.prompt(
      `当前有效期至 ${vm.validUntil}。想把这笔条件单往后延几天？`,
      '条件单延期',
      {
        confirmButtonText: '延期',
        cancelButtonText: '取消',
        inputPattern: /^[1-9]\d*$/,
        inputErrorMessage: '请输入 1~365 的整数',
        inputValue: '3',
      },
    )
    daysText = result.value
  } catch {
    return
  }
  const extraDays = Number(daysText)
  if (!Number.isInteger(extraDays) || extraDays <= 0 || extraDays > 365) {
    ElMessage.warning('延期天数要在 1~365 之间')
    return
  }
  extendingId.value = id
  try {
    const res = await extendDoTRecordValidity(id, { extraDays })
    if (res.code !== 0) {
      ElMessage.error(doTErrorMessage(res.code, res.message))
      return
    }
    // 与前端 useConditionOrders 的自然日算法保持一致（UTC 构造避免时区跨日）
    const next = new Date(`${vm.validUntil}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + extraDays)
    ElMessage.success(`已延期 ${extraDays} 天，有效期至 ${next.toISOString().slice(0, 10)}`)
    await load()
  } catch (error: any) {
    ElMessage.error(
      doTErrorMessage(error?.response?.data?.code, error?.response?.data?.message)
      || error?.message
      || '延期失败',
    )
  } finally {
    extendingId.value = null
  }
}

/**
 * 旧「条件交易」配置 → 条件单记录（回显）
 *
 * 旧配置存在 stock_pool 的字段里：止损价 / 委托数量 / 止盈价 / 网格基准价·涨跌档位·买卖数量。
 * 转换规则刻意保守：止盈价、止损价、委托数量三样齐了才转，缺一样就不转（不替用户猜价格）。
 *
 * 网格不再回显：网格交易没有定量、不计做T数，已从条件单口径里剔除（不进列表/KPI），
 * 再生成只会得到一条看不见的隐形记录；网格本身仍在「条件交易配置」里维护。
 */
interface LegacyCandidate {
  mode: 'TP_SL'
  modeLabel: string
  detail: string
  draft: any
  missing: string[]
}

const priceDigits = computed(() => getPriceDigits(stockCode.value))
const fmtPrice = (value: number) => (value > 0 ? value.toFixed(priceDigits.value) : '—')

const legacyCandidates = computed<LegacyCandidate[]>(() => {
  const form: any = strategyForm || {}
  const num = (value: any) => Number(value) || 0
  const list: LegacyCandidate[] = []

  const tp = num(form.takeProfitPrice)
  const sl = num(form.stopLossPrice)
  const qty = num(form.orderQuantity)
  if (tp > 0 || sl > 0) {
    const missing: string[] = []
    if (!(tp > 0)) missing.push('止盈价')
    if (!(sl > 0)) missing.push('止损价')
    if (!(qty > 0)) missing.push('委托数量')
    const basePrice = num(form.stopLossBasePrice) || sl || tp
    list.push({
      mode: 'TP_SL',
      modeLabel: '止盈止损',
      detail: `止盈 ${fmtPrice(tp)} / 止损 ${fmtPrice(sl)} · ${qty || '—'} 股`,
      draft: toReviewDraft({
        mode: 'TP_SL',
        qty,
        validDays: 0,
        params: {
          basePrice,
          tpMode: 'price',
          tpPct: 0,
          tpPrice: tp,
          tpTrailing: false,
          slMode: 'price',
          slPct: 0,
          slPrice: sl,
          orderPriceType: 'trigger',
          tpOrderPrice: tp,
          slOrderPrice: sl,
        },
      } as any),
      missing,
    })
  }

  return list
})

const hasModeRecord = (mode: string) => records.value.some((item) => item.triggerMode === mode)

/** 可以转换的（参数齐全 + 当前还没有同类型条件单） */
const echoableCandidates = computed(() => legacyCandidates.value.filter(
  (item) => !item.missing.length && !hasModeRecord(item.mode),
))

async function handleEchoLegacy() {
  const list = echoableCandidates.value
  if (!list.length) return
  const blocked = legacyCandidates.value.filter((item) => item.missing.length > 0)
  const lines = list.map((item, index) => `${index + 1}. ${item.modeLabel}：${item.detail}`)
  const blockedText = blocked.length
    ? '\n\n以下配置不完整，不会生成：\n' + blocked.map((item) => `· ${item.modeLabel}：缺 ${item.missing.join('、')}`).join('\n')
    : ''
  try {
    await ElMessageBox.confirm(
      `按旧条件交易配置生成 ${list.length} 条条件单记录？\n\n${lines.join('\n')}${blockedText}`,
      '回显旧配置',
      { type: 'warning', confirmButtonText: '生成', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  echoing.value = true
  let created = 0
  const failed: string[] = []
  for (const item of list) {
    try {
      const res: any = await createDoTRecord({
        ...item.draft,
        stockCode: stockCode.value,
        stockName: currentHolding.value?.stockName || '',
        securityType: securityType.value as DoTSecurityType,
        openTime: currentReviewDate.value || undefined,
        targetMode: 'RATE' as DoTTargetMode,
        source: 'FORM',
      } as any)
      if (res.code === 0) created += 1
      else failed.push(`${item.modeLabel}：${doTErrorMessage(res.code, res.message)}`)
    } catch (error: any) {
      failed.push(`${item.modeLabel}：${error?.response?.data?.message || error?.message || '生成失败'}`)
    }
  }
  echoing.value = false
  if (created) ElMessage.success(`已按旧配置生成 ${created} 条条件单`)
  if (failed.length) ElMessage.error(failed.join('；'))
  await load()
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

/** 由「设置」弹窗补出来的做T记录标记：保存前先清掉旧的，避免撞幂等键、也不累积垃圾记录 */
const MANUAL_DOT_NOTE = '复盘设置：做T数'

/**
 * 「设置」弹窗确认：基数直接写，做T数差额补一笔做T记录凑上。
 *
 * 后端 T 数是由「未完成做T记录」推导出来的，没有独立可写字段，
 * 所以这里用一笔不带 triggerMode 的普通做T记录承载差额（它不会出现在条件单列表里）。
 * alreadyExecuted=true 让后端跳过资金/仓位风控——这不是真实交易，只是对账校正。
 */
async function handleSettingConfirm(payload: { baselineQty: number; dotQty: number; openPrice: number }) {
  if (!stockCode.value) return
  settingSaving.value = true
  const done: string[] = []
  const failed: string[] = []
  try {
    // 1) 基数：变化了才写
    if (payload.baselineQty !== (Number(baseline.value?.baselineQty) || 0)) {
      try {
        const res: any = await resetStockBaseline({
          stockCode: stockCode.value,
          stockName: currentHolding.value?.stockName || '',
          baselineQty: payload.baselineQty,
          baselineShareBalance: payload.baselineQty,
          note: '复盘页设置基数与做T数',
        })
        if (res?.code && res.code !== 0) failed.push(`基数：${res.message || '保存失败'}`)
        else done.push('基数')
      } catch (error: any) {
        failed.push(`基数：${error?.response?.data?.message || error?.message || '保存失败'}`)
      }
    }

    // 2) 做T数：差额补一笔普通做T记录（正T + / 反T −）
    const delta = payload.dotQty - currentDotQty.value
    if (delta !== 0) {
      try {
        // 先清掉上次本功能生成的同标记记录：同一天同价同量会撞幂等键，导致保存看着成功其实没生效
        const stale = records.value.filter(
          (r) => String(r.note || '').startsWith(MANUAL_DOT_NOTE)
            && (r.status === 'OPEN' || r.status === 'PARTIAL')
            && !r.triggerMode,
        )
        for (const r of stale) {
          try { await deleteDoTRecord(r.id) } catch { /* 单条删不掉不阻断，真冲突时后端会给提示 */ }
        }
        const res = await createDoTRecord({
          direction: delta > 0 ? 'BUY_FIRST' : 'SELL_FIRST',
          stockCode: stockCode.value,
          stockName: currentHolding.value?.stockName || '',
          securityType: securityType.value as DoTSecurityType,
          openPrice: payload.openPrice,
          openQty: Math.abs(delta),
          openTime: currentReviewDate.value || undefined,
          targetMode: 'RATE' as DoTTargetMode,
          availableCash: Math.max(1, payload.openPrice * Math.abs(delta) * 10),
          note: `${MANUAL_DOT_NOTE} ${currentDotQty.value} → ${payload.dotQty}`,
          source: 'FORM',
          // 跳过资金/仓位风控：只是把对账数字补齐，不是真实买入
          alreadyExecuted: true,
        } as any)
        if (res.code !== 0) failed.push(`做T数：${doTErrorMessage(res.code, res.message)}`)
        else done.push('做T数')
      } catch (error: any) {
        failed.push(`做T数：${error?.response?.data?.message || error?.message || '补记录失败'}`)
      }
    }

    if (failed.length) {
      ElMessage.error(`${failed.join('；')}${done.length ? `（${done.join('、')}已保存）` : ''}`)
    } else {
      ElMessage.success(done.length ? `${done.join('、')}已保存` : '没有改动')
      settingVisible.value = false
    }
    await load()
    // 基数/做T数都变了，通知指标网格同页重载
    reviewStore.bumpShareQtyRefresh()
  } finally {
    settingSaving.value = false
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

.buy-plan-card__tabs {
  margin-top: 4px;
}

.co-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.co-toolbar__count {
  margin-left: auto;
  color: var(--text-tertiary);
  font-size: 12px;
}

.co-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.co-legacy {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding: 10px;
  border: 1px dashed var(--border);
  border-radius: 6px;
  background: var(--fill-color-lighter, #fafafa);
}

.co-legacy__head {
  display: flex;
  flex-direction: column;
  gap: 3px;
  color: var(--text-secondary);
  font-size: 12px;
}

.co-legacy__head strong {
  color: var(--text-primary);
}
</style>
