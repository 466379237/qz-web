<template>
  <!-- 指标图卡片：合并后只剩两块——主图（价格/盈亏） + 筹码副图，保留 kline 锚点供目录跳转 -->
  <div class="collapse-card" data-toc-key="kline">
    <div class="collapse-card__header" @click="toggleSection('kline')">
      <span class="collapse-card__title">指标图</span>
      <div class="collapse-card__actions">
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.kline }">
          <ArrowDown />
        </el-icon>
      </div>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.kline" class="collapse-card__body">
        <!-- 块1：主图（日K/盈亏合并），右轴持有股数；渠道商信息仍以标签呈现 -->
        <div class="sub-block">
          <div class="sub-block__header">
            <span class="sub-block__title">价格 / 盈亏</span>
            <el-tag size="small" type="info" effect="plain">技术指标仅供参考</el-tag>
            <!-- 渠道商参考信息：调入区间 / 止损区间 / 仓位（有值才展示） -->
            <div v-if="channelInfoTags.length" class="channel-info">
              <el-tag v-for="tag in channelInfoTags" :key="tag.label" size="small" :type="tag.type" effect="plain">
                {{ tag.label }} {{ tag.text }}
              </el-tag>
            </div>
          </div>
          <ReviewOverviewChart
            :stock-code="currentHolding?.stockCode"
            :snapshots="holdingStore.snapshotHistory"
            :start-date="holdingStore.snapshotRoundStartDate || ''"
            :cost-price="currentHolding?.costPrice"
            :quantity="currentHolding?.quantity"
            :warning-price="currentWarningPrice"
            :withdrawal-price="currentWithdrawalPrice"
            :chart-display-days="chartDisplayDays"
          />
        </div>

        <!-- 块2：筹码峰（默认 210px 副图，可展开到 320）；cost-price 传摊入持股+时间成本后的真实成本 -->
        <ChipDistributionCard
          :stock-code="currentHolding?.stockCode"
          :cost-price="costBreakdown?.costPrice || currentHolding?.costPrice"
          :chart-height="210"
          :default-expanded="true"
        />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'KlineChartCard' })

import { computed } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import { ChipDistributionCard } from '@/components/stock'
import ReviewOverviewChart from './ReviewOverviewChart.vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, currentHolding, holdingStore, chartDisplayDays,
  currentRiskStatus, currentWarningPrice, currentWithdrawalPrice, costBreakdown, toggleSection,
} = usePersonalReviewContext()

/**
 * 渠道商参考信息标签（任一值非空即展示）
 * 标签配色：调入=红(danger，买入语义) / 止损=橙(warning) / 仓位=蓝(info)
 */
const channelInfoTags = computed(() => {
  const risk = currentRiskStatus.value
  const tags = []
  if (risk?.channelBuyRange) tags.push({ label: '调入', text: risk.channelBuyRange, type: 'danger' })
  if (risk?.channelStopLossRange) tags.push({ label: '止损', text: risk.channelStopLossRange, type: 'warning' })
  if (risk?.channelPosition) tags.push({ label: '仓位', text: risk.channelPosition, type: 'info' })
  return tags
})
</script>

<style scoped>
@import './collapseCard.css';

/* ===== 子区块间距与块头（标题 + 标签行） ===== */
.sub-block {
  margin-top: 8px;
}

.sub-block:first-child {
  margin-top: 0;
}

.sub-block__header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}

.sub-block__title {
  font-size: 14px;
  font-weight: 600;
}

/* 渠道商参考信息标签组（调入/止损/仓位） */
.channel-info {
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
