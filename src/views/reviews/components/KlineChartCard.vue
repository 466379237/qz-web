<template>
  <!-- K线图卡片（原 HoldingInfoPanel 内 K线区块独立成卡片，可折叠；与 holding-detail 页共用 HoldingTrendCharts） -->
  <div class="collapse-card" data-toc-key="kline">
    <div class="collapse-card__header" @click="toggleSection('kline')">
      <span class="collapse-card__title">K线图</span>
      <div class="collapse-card__actions">
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.kline }">
          <ArrowDown />
        </el-icon>
      </div>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.kline" class="collapse-card__body">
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
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'KlineChartCard' })

import { ArrowDown } from '@element-plus/icons-vue'
import { HoldingTrendCharts } from '@/components/stock'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, currentHolding, holdingStore, chartDisplayDays,
  currentRiskStatus, currentWarningPrice, currentWithdrawalPrice, toggleSection,
} = usePersonalReviewContext()
</script>

<style scoped>
@import './collapseCard.css';
</style>
