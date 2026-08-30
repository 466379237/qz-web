<template>
  <!-- 持仓信息锚点：股票头图 / 指标网格 / K线，不含 AI 复盘与后续折叠模块 -->
  <div data-toc-key="holding">
    <div class="stock-info">
      <div class="stock-info-left">
        <div class="stock-name-row">
          <span class="stock-name">{{ currentHolding.stockName }}</span>
          <el-tag size="small" :type="currentSecurityTypeMeta.tagType">{{ currentSecurityTypeMeta.label }}</el-tag>
          <el-tag size="small" type="info">{{ currentHolding.stockCode }}</el-tag>
          <el-tag v-if="currentHolding.personalReviewStatus === 'DRAFT'" size="small" type="warning">草稿</el-tag>
          <el-tag v-else-if="currentHolding.personalReviewStatus === 'COMPLETED'" size="small" type="success">已完成</el-tag>
          <el-tag v-else size="small" type="info">未编辑</el-tag>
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
        <!-- 按证券类型展示的关注点提示：股票/ETF/债券关注维度不同 -->
        <div class="stock-focus-tip">
          <el-icon><ChatDotRound /></el-icon>
          <span>{{ currentSecurityTypeMeta.focus }}</span>
        </div>
      </div>
      <div v-if="pnlInfo" class="stock-pnl" :class="{ 'profit': pnlInfo.isProfit, 'loss': !pnlInfo.isProfit }">
        {{ pnlInfo.text }}
      </div>
    </div>

    <!-- 指标网格（收盘价/成本/警戒撤离价/最高盈利/档位/趋势等） -->
    <HoldingMetricsGrid @adjust-profit="emit('adjust-profit')" />

    <!-- K线图 + 盈亏趋势图（共享组件，与 holding-detail 页面共用） -->
    <HoldingTrendCharts
      :snapshots="holdingStore.snapshotHistory"
      :stock-code="currentHolding?.stockCode"
      :cost-price="currentHolding?.costPrice"
      :quantity="currentHolding?.quantity"
      :warning-price="currentWarningPrice"
      :withdrawal-price="currentWithdrawalPrice"
      :is-profit="currentRiskStatus?.isProfit"
      :chart-display-days="chartDisplayDays"
      :channel-buy-range="currentRiskStatus?.channelBuyRange"
      :channel-stop-loss-range="currentRiskStatus?.channelStopLossRange"
      :channel-position="currentRiskStatus?.channelPosition"
      :start-date="holdingStore.snapshotRoundStartDate || ''"
    />
  </div>
</template>

<script setup>
defineOptions({ name: 'HoldingInfoPanel' })

import { computed } from 'vue'
import { ChatDotRound } from '@element-plus/icons-vue'
import { HoldingTrendCharts } from '@/components/stock'
import { getSecurityTypeMeta } from '@/utils/securityType'
import HoldingMetricsGrid from './HoldingMetricsGrid.vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/** 点击「调整」按钮：由父页面打开调整最高盈利弹窗 */
const emit = defineEmits(['adjust-profit'])

/** 个人复盘共享上下文 */
const {
  currentHolding, holdingStore, chartDisplayDays,
  currentRiskStatus, dangerReasonText, pnlInfo,
  currentWarningPrice, currentWithdrawalPrice,
} = usePersonalReviewContext()

/** 当前持股的证券类型元信息（股票/ETF/债券，含标签与关注点提示） */
const currentSecurityTypeMeta = computed(() =>
  getSecurityTypeMeta(currentHolding.value?.stockCode)
)
</script>

<style scoped>
.stock-info {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 8px;
}

/* 左侧：名称行 + 类型关注点提示，右侧为盈亏文案，两端对齐 */
.stock-info-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 类型关注点提示：轻量文本行，颜色弱化避免抢视觉 */
.stock-focus-tip {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  line-height: 1.5;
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
</style>
