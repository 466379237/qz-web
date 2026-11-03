<!--
 * 周复盘 - 股票详情弹窗
 * 点击周复盘表格中股票名弹出：展示该股持仓摘要（成本价/周初价/周末价/涨跌幅/浮盈/数量/趋势）+ K线图，
 * 并可直接操作「决策 + 决策理由」；点「保存并下一只」由父组件即时落库后自动切换到下一只。
 *
 * 以「列表 + 索引」驱动（对齐 SectorMa38KlineDialog 模式）：
 * - 弹窗仅展示与收集输入，保存/切换/关闭均由父组件控制（受控组件）
 * - 决策/理由为本地编辑副本，未点主按钮直接切换或关闭则丢弃本次编辑
 * - 键盘 ← → 为纯导航（不触发保存），仅弹窗打开时生效
-->
<script setup lang="ts">
defineOptions({ name: 'WeeklyStockDetailDialog' })

import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { ArrowLeft } from '@element-plus/icons-vue'
// @ts-ignore - StockPriceChart 为 JS 组件（无类型声明），与项目既有的 JS 工具/组件模块一致
import StockPriceChart from '@/components/stock/StockPriceChart.vue'
import type { WeeklyStockRow } from '@/api/weeklyReview'
import { formatPrice, formatMoney, formatPercent, formatNumber } from '@/utils/format'

/** 决策选项（与后端枚举 HOLD/REDUCE/SELL 对应，与页面表格一致） */
const DECISION_OPTIONS = [
  { label: '继续持有', value: 'HOLD' },
  { label: '减仓', value: 'REDUCE' },
  { label: '卖出', value: 'SELL' },
]

const props = defineProps<{
  /** 弹窗可见性 */
  modelValue: boolean
  /** 有序股票行列表（周数据 + 决策编辑态） */
  rows: WeeklyStockRow[]
  /** 当前股票在 rows 中的索引 */
  index: number
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  /** 主按钮（已选决策）：父组件写回并即时保存，成功后切换下一只 */
  confirm: [payload: { index: number; decision: string; reason: string }]
  /** 主按钮（未选决策）：仅切换，不落库 */
  skip: [payload: { index: number }]
  /** 纯导航（上一只 / 键盘）：delta 为 -1 或 1 */
  nav: [delta: number]
}>()

/** 双向绑定代理：el-dialog v-model 读写 modelValue */
const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

/** 当前股票行：索引越界时兜底 null */
const current = computed(() => props.rows[props.index] ?? null)
const isFirst = computed(() => props.index <= 0)
const isLast = computed(() => props.index >= props.rows.length - 1)

/** 编辑副本：打开弹窗或切换股票时从对应行载入 */
const localDecision = ref('')
const localReason = ref('')

watch(
  () => [props.modelValue, props.index, props.rows] as const,
  ([open]) => {
    if (!open) return
    const row = props.rows[props.index]
    localDecision.value = row?.decision || ''
    localReason.value = row?.reason || ''
  },
  { immediate: true },
)

/** 是否已选决策（决定主按钮文案与行为） */
const hasDecision = computed(() => !!localDecision.value)

/** 主按钮文案：已选决策→保存并切换；未选→仅切换；末只收尾 */
const primaryText = computed(() => {
  if (hasDecision.value) return isLast.value ? '保存并完成' : '保存并下一只'
  return isLast.value ? '完成' : '下一只'
})

/** 主按钮：有决策走 confirm（父组件保存后切换），无决策走 skip（仅切换） */
function handlePrimary() {
  if (!current.value) return
  if (hasDecision.value) {
    emit('confirm', { index: props.index, decision: localDecision.value, reason: localReason.value })
  } else {
    emit('skip', { index: props.index })
  }
}

/** 上一只：边界不响应（不循环，避免绕过「完成」流程） */
function handlePrev() {
  if (isFirst.value) return
  emit('nav', -1)
}

/** 键盘左右箭头：纯导航，边界不响应 */
function onKeydown(e: KeyboardEvent) {
  if (!props.modelValue) return
  if (e.key === 'ArrowLeft') handlePrev()
  else if (e.key === 'ArrowRight' && !isLast.value) emit('nav', 1)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

/** 涨跌着色：正红负绿（A股惯例），0/空值不着色 */
function pctClass(v: number | null | undefined): string {
  if (v == null || v === 0) return ''
  return v > 0 ? 'rise' : 'fall'
}

/** 趋势文案：`{类型} 第{n}天`（项目惯例），无趋势显示 '-' */
function trendText(row: WeeklyStockRow): string {
  if (!row.trendType || row.trendType === '无') return '-'
  return row.trendDays ? `${row.trendType} 第${row.trendDays}天` : row.trendType
}
</script>

<template>
  <el-dialog
    v-model="visible"
    width="760px"
    top="5vh"
    append-to-body
    class="weekly-stock-dialog"
  >
    <template #header>
      <div class="weekly-stock-dialog__header">
        <span class="weekly-stock-dialog__title">
          {{ current?.stockName || '-' }}
          <span class="weekly-stock-dialog__code">{{ current?.stockCode }}</span>
        </span>
        <span class="weekly-stock-dialog__progress">第 {{ index + 1 }} / {{ rows.length }} 只</span>
      </div>
    </template>

    <template v-if="current">
      <!-- 持仓摘要 -->
      <el-descriptions :column="4" size="small" border class="weekly-stock-dialog__summary">
        <el-descriptions-item label="成本价">{{ formatPrice(current.costPrice, current.stockCode) }}</el-descriptions-item>
        <el-descriptions-item label="周初价">{{ formatPrice(current.weekStartPrice, current.stockCode) }}</el-descriptions-item>
        <el-descriptions-item label="周末价">{{ formatPrice(current.weekEndPrice, current.stockCode) }}</el-descriptions-item>
        <el-descriptions-item label="周涨跌幅">
          <span :class="pctClass(current.weekChangePct)">{{ formatPercent(current.weekChangePct) }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="周末浮盈">
          <span :class="pctClass(current.weekPnl)">{{ formatMoney(current.weekPnl) }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="盈亏率">{{ formatPercent(current.weekPnlRatio) }}</el-descriptions-item>
        <el-descriptions-item label="持仓数量">{{ formatNumber(current.quantity) }}</el-descriptions-item>
        <el-descriptions-item label="趋势">{{ trendText(current) }}</el-descriptions-item>
        <!-- 当前周兜底数据：标注该股实际快照日期 -->
        <el-descriptions-item v-if="current.dataDate" label="数据日期">{{ current.dataDate }}</el-descriptions-item>
      </el-descriptions>

      <!-- K线图（含成本价参考线）：切股时按 stockCode 重建，保证数据刷新 -->
      <div class="weekly-stock-dialog__chart">
        <StockPriceChart
          :key="current.stockCode"
          :stock-code="current.stockCode"
          :cost-price="current.costPrice"
        />
      </div>

      <!-- 决策与理由 -->
      <div class="weekly-stock-dialog__decision">
        <div class="weekly-stock-dialog__decision-row">
          <span class="weekly-stock-dialog__label">决策</span>
          <el-radio-group v-model="localDecision">
            <el-radio-button v-for="opt in DECISION_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </el-radio-button>
          </el-radio-group>
        </div>
        <el-input
          v-model="localReason"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="决策理由（可选）"
        />
      </div>
    </template>
    <el-empty v-else description="暂无股票数据" :image-size="60" />

    <template #footer>
      <div class="weekly-stock-dialog__footer">
        <el-button size="small" :disabled="isFirst" @click="handlePrev">
          <el-icon><ArrowLeft /></el-icon>
          上一只
        </el-button>
        <div class="weekly-stock-dialog__footer-actions">
          <el-button size="small" @click="visible = false">关闭</el-button>
          <el-button type="primary" size="small" :disabled="!current" @click="handlePrimary">
            {{ primaryText }}
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.weekly-stock-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.weekly-stock-dialog__title {
  font-size: 15px;
  font-weight: 500;
}

.weekly-stock-dialog__code {
  margin-left: 6px;
  font-size: 12px;
  color: var(--text-tertiary);
}

.weekly-stock-dialog__progress {
  font-size: 12px;
  color: var(--text-secondary);
}

.weekly-stock-dialog__summary {
  margin-bottom: 8px;
}

.weekly-stock-dialog__chart {
  padding: 8px;
  margin-bottom: 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.weekly-stock-dialog__decision-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.weekly-stock-dialog__label {
  width: 32px;
  font-size: 13px;
  color: var(--text-secondary);
}

.weekly-stock-dialog__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.weekly-stock-dialog__footer-actions {
  display: flex;
  gap: 8px;
}
</style>