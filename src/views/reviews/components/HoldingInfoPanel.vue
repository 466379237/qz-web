<template>
  <!-- 持仓信息锚点：股票头图 / 指标网格（K线图已拆分至 KlineChartCard.vue 独立卡片） -->
  <div data-toc-key="holding">
    <!-- 吸顶哨兵：0 高度，永远留在原 stock-info 顶部位置；
         wrap 吸顶后脱离流，吸顶判断与 left/width 测量都以哨兵为基准 -->
    <div ref="sentinelRef" class="stock-info-sentinel"></div>
    <!-- 吸顶单元：fixed 的是整个 wrap（名称行/盈亏常驻 + 吸顶态附加 AI 测评两块） -->
    <div ref="wrapRef" class="stock-info-wrap" :class="{ 'is-stuck': isStuck }" :style="stuckStyle">
      <div class="stock-info">
        <div class="stock-info-left">
          <div class="stock-name-row">
            <span class="stock-name">{{ currentHolding.stockName }}</span>
            <el-tag size="small" :type="currentSecurityTypeMeta.tagType">{{ currentSecurityTypeMeta.label }}</el-tag>
            <el-tag size="small" type="info">{{ currentHolding.stockCode }}</el-tag>
            <el-tag v-if="currentHolding.personalReviewStatus === 'DRAFT'" size="small" type="warning">草稿</el-tag>
            <el-tag v-else-if="currentHolding.personalReviewStatus === 'COMPLETED'" size="small" type="success">已完成</el-tag>
            <el-tag v-else size="small" type="info">未编辑</el-tag>
            <!-- 市场状态标签（上升/下跌/震荡/超买/超卖）：弹窗确认后展示，红涨绿跌（A股惯例） -->
            <el-tag
              v-if="currentMarketStatus"
              size="small"
              :type="marketStatusTagType"
            >{{ currentMarketStatus }}</el-tag>
            <!-- 当前股票风险状态标签：危险/注意/安全 三态完整显示（与 AI 复盘总览风险统计口径一致），tooltip 展示触发原因/股池状态 -->
            <el-tooltip
              v-if="currentRiskStatus?.dangerLevel"
              :content="dangerReasonText"
              placement="top"
              effect="dark"
            >
              <el-tag
                v-if="currentRiskStatus?.dangerLevel === 'danger'"
                type="danger" size="small" effect="dark"
                style="margin-left: 4px; cursor: help;"
              >危险</el-tag>
              <el-tag
                v-else-if="currentRiskStatus?.dangerLevel === 'warning'"
                type="warning" size="small"
                style="margin-left: 4px; cursor: help;"
              >注意</el-tag>
              <el-tag
                v-else-if="currentRiskStatus?.dangerLevel === 'safe'"
                type="success" size="small"
                style="margin-left: 4px; cursor: help;"
              >安全</el-tag>
            </el-tooltip>
          </div>
        </div>
        <div class="stock-info-right">
          <div v-if="pnlInfo" class="stock-pnl" :class="{ 'profit': pnlInfo.isProfit, 'loss': !pnlInfo.isProfit }">
            {{ pnlInfo.text }}
          </div>
          <!-- 成本价/现价小字行：滚动吸顶后指标网格不可见，价格信息随条常驻（常态+吸顶一致展示） -->
          <div class="stock-price-meta">成本价 {{ costPriceText }} · 现价 {{ lastPriceText }}</div>
        </div>
      </div>
      <!-- 吸顶态附加：AI 测评「主力分析」「操作建议/理由」，与 AiStockAssessmentPanel 同文案同结构；
           常态不显示（原位置下方有完整 AI 复盘卡片，避免重复） -->
      <div v-if="isStuck" class="stock-assess-extra">
        <div v-if="currentMainForce" class="ai-assess-panel__block">
          <div class="ai-assess-panel__label">主力分析</div>
          <div class="ai-assess-panel__text">{{ currentMainForce }}</div>
        </div>
        <div v-if="currentAdviceText" class="ai-assess-panel__block">
          <div class="ai-assess-panel__label">操作建议 / 理由</div>
          <div class="ai-assess-panel__text suggestion">{{ currentAdviceText }}</div>
        </div>
      </div>
    </div>
    <!-- 吸顶占位：撑住原位置（margin-bottom 补偿 wrap 脱离流后失效的间距），防止下方内容上移跳动 -->
    <div v-show="isStuck" class="stock-info-placeholder" :style="{ height: placeholderHeight + 'px' }"></div>

    <!-- 指标网格（收盘价/成本/警戒撤离价/最高盈利/档位/趋势等） -->
    <HoldingMetricsGrid @adjust-profit="emit('adjust-profit')" />
  </div>
</template>

<script setup>
defineOptions({ name: 'HoldingInfoPanel' })

import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { getSecurityTypeMeta } from '@/utils/securityType'
import { getPriceDigits } from '@/utils/format'
import { MARKET_STATUS_TAG_TYPE_MAP } from '@/constants/marketStatus'
import HoldingMetricsGrid from './HoldingMetricsGrid.vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { buildCurrentAiAssessment } from '../reviewFormatters'

/** 点击「调整」按钮：由父页面打开调整最高盈利弹窗 */
const emit = defineEmits(['adjust-profit'])

/** 个人复盘共享上下文（K线图相关字段已迁移至 KlineChartCard）
 *  costPriceText：摊入持有成本的每股成本文本（与指标网格「成本价」同口径，已按证券类型保留小数位） */
const {
  currentHolding, currentRiskStatus, dangerReasonText, pnlInfo,
  currentMarketStatus, aiReviewResult, officialQuote, costPriceText,
} = usePersonalReviewContext()

/** 当前持股的证券类型元信息（股票/ETF/债券，含类型标签） */
const currentSecurityTypeMeta = computed(() =>
  getSecurityTypeMeta(currentHolding.value?.stockCode)
)

/** 市场状态标签配色（上升红/下跌绿/震荡灰/超买橙/超卖蓝，A股惯例红涨绿跌）；未设置回退灰色 */
const marketStatusTagType = computed(() =>
  MARKET_STATUS_TAG_TYPE_MAP[currentMarketStatus.value] || 'info'
)

/** 当前股票的 AI 测评数据（与 AiReviewCard 同口径：按 code 匹配 + aiSuggestion 回退） */
const currentAssessment = computed(() =>
  buildCurrentAiAssessment(currentHolding.value, aiReviewResult.value, officialQuote.value)
)

/** 主力分析文本（无 AI 数据时不渲染该块） */
const currentMainForce = computed(() => currentAssessment.value?.mainForceAnalysis || '')

/** 操作建议/理由：advice 与 reason 都有且不同则换行拼接，否则取其一（与 AiStockAssessmentPanel displayAdvice 同口径） */
const currentAdviceText = computed(() => {
  const a = currentAssessment.value?.advice || ''
  const r = currentAssessment.value?.reason || ''
  return a && r && a !== r ? `${a}\n${r}` : (a || r)
})

/** 现价：权威日K收盘价（officialQuote），按证券类型保留小数位，无值显示 - */
const lastPriceText = computed(() => {
  const p = Number(officialQuote.value?.close)
  if (!Number.isFinite(p) || p <= 0) return '-'
  return p.toFixed(getPriceDigits(currentHolding.value?.stockCode))
})

/* ========== 持仓信息条滚动吸顶：滚出视口时冻结在顶栏+页签下方，全程保持可见 ========== */
const isStuck = ref(false)
const stuckStyle = ref({})
const placeholderHeight = ref(0)
const sentinelRef = ref(null)
const wrapRef = ref(null)
// 吸顶线：顶栏 56px + 页签 36px（与 AppLayout el-main 的 calc(100vh - 92px) 同口径）
const STICKY_TOP = 92
// 滚动容器（AppLayout 的 el-main），onMounted 时查找赋值
let scrollerEl = null

// 刷新吸顶尺寸：left/width 从哨兵量（哨兵永远在流中原位置，不受 wrap fixed 影响），
// 占位高从 wrap 实测（含吸顶态 extra 两块的实际高度）
const refreshStuckMetrics = () => {
  const r = sentinelRef.value.getBoundingClientRect()
  stuckStyle.value = {
    top: `${STICKY_TOP}px`,
    left: `${r.left}px`,
    width: `${r.width}px`,
  }
  placeholderHeight.value = wrapRef.value.offsetHeight
}

// 恢复流内布局：清除 fixed 内联样式与占位高度
const clearStuckMetrics = () => {
  stuckStyle.value = {}
  placeholderHeight.value = 0
}

const handleScroll = () => {
  if (!sentinelRef.value) return
  // 哨兵永远在原 stock-info 顶部位置，以其顶部判断是否越过吸顶线
  const shouldStuck = sentinelRef.value.getBoundingClientRect().top < STICKY_TOP
  if (shouldStuck === isStuck.value) return
  if (shouldStuck) {
    refreshStuckMetrics()          // wrap 尚未 fixed，量到流内原位尺寸（基础占位）
    isStuck.value = true           // 渲染批次：wrap fixed + extra 两块出现 + 占位显示
    nextTick(refreshStuckMetrics)   // extra 渲染后按实际高度修正占位，消除跳动
  } else {
    isStuck.value = false
    clearStuckMetrics()
  }
}

// 窗口尺寸变化时若正吸顶，按新位置重量宽高（不改变吸顶状态本身）
const refreshIfStuck = () => {
  if (isStuck.value) refreshStuckMetrics()
}

onMounted(() => {
  // 滚动容器即 AppLayout 的 el-main（与 FloatingToc 同款查找方式）
  scrollerEl = document.querySelector('.el-main')
  scrollerEl?.addEventListener('scroll', handleScroll, { passive: true })
  window.addEventListener('resize', refreshIfStuck)
})

onUnmounted(() => {
  scrollerEl?.removeEventListener('scroll', handleScroll)
  window.removeEventListener('resize', refreshIfStuck)
})

// 「上一只/下一只」切股后 AI 测评内容变化，若正处于吸顶态需重量宽高（含占位），避免文本长短变化导致占位失真
watch(currentHolding, () => nextTick(refreshIfStuck))
</script>

<style scoped>
/* 吸顶哨兵：0 高度仅作吸顶判断与 left/width 测量基准 */
.stock-info-sentinel {
  height: 0;
}

/* 吸顶包装层：margin 提供非吸顶态时与指标网格的间距 */
.stock-info-wrap {
  margin-bottom: 8px;
}

/* 吸顶态：整个 wrap 冻结（fixed）在顶栏+页签下方（92px 线），白底圆角阴影与滚动内容区隔；
   left/width 由脚本按哨兵 rect 注入内联样式，与原位置横向对齐 */
.stock-info-wrap.is-stuck {
  position: fixed;
  z-index: 100; /* 与 FloatingToc 同级，低于 el-dialog/el-tooltip */
  background: var(--bg-card, #fff);
  border-radius: 8px;
  padding: 8px 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
  box-sizing: border-box;
}

/* 吸顶占位：撑住原位置；margin-bottom 补偿 wrap fixed 后自身 margin 失效的间距 */
.stock-info-placeholder {
  margin-bottom: 8px;
}

.stock-info {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

/* 左侧：名称行，右侧为盈亏文案，两端对齐 */
.stock-info-left {
  display: flex;
  flex-direction: column;
}

/* 右侧：盈亏 + 成本价/现价小字行，垂直右对齐 */
.stock-info-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

/* 成本价/现价小字行：颜色弱化避免与盈亏抢视觉 */
.stock-price-meta {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  white-space: nowrap;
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
  color: var(--rise);
}

.stock-pnl.loss {
  color: var(--fall);
}

/* 吸顶态附加两块与 stock-info 的分隔 */
.stock-assess-extra {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border, #eee);
}

/* AI 测评两块样式：复用 AiStockAssessmentPanel 的 block 视觉（scoped 不跨组件故本地重写），
   间距压缩适配吸顶条（原 10px→6px，符合布局留白压缩规范） */
.ai-assess-panel__block {
  margin-bottom: 6px;
}

.ai-assess-panel__block:last-child {
  margin-bottom: 0;
}

.ai-assess-panel__label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  margin-bottom: 2px;
}

.ai-assess-panel__text {
  font-size: 13px;
  white-space: pre-wrap;
  line-height: 1.5;
}

.ai-assess-panel__text.suggestion {
  color: var(--primary, var(--el-color-primary));
}
</style>
