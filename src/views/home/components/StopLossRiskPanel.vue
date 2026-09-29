<!--
 * 首页-临近止损行组面板（独占整行）
 * 将风险持仓按档位拆为 3 张独立卡片同一排展示：紧急止损 / 止损预警 / 其他亏损
 * 空档位自动隐藏，剩余卡片平分整排（1~3 张自适应）；三档全空时显示单张空态卡
 * 数据源：/api/v1/home/overview.riskStocks（亏损持仓中设置了止损价的股票，按距止损升序）
-->
<template>
  <!-- 三档全空：单张空态卡占位，避免模块整块消失 -->
  <BaseCard v-if="!visibleTiers.length" title="临近止损" body-padding="0">
    <template #header>
      <el-tag size="small" type="info" effect="plain">0 只</el-tag>
      <el-button link type="primary" class="action-link" @click="goDashboard">全部持仓</el-button>
    </template>
    <el-empty description="暂无临近止损持仓" :image-size="60" />
  </BaseCard>

  <!-- 非空档卡片同一排平分，列数随空档数量 1~3 自适应 -->
  <div v-else class="stop-loss-panel" :class="`stop-loss-panel--${visibleTiers.length}`">
    <StopLossTierCard
      v-for="item in visibleTiers"
      :key="item.tier"
      :tier="item.tier"
      :stocks="item.stocks"
      :show-all-link="item.tier === allLinkTier"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'StopLossRiskPanel' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { BaseCard } from '@/components/base'
import StopLossTierCard from './StopLossTierCard.vue'
import type { HomeRiskStock } from '@/types'

/** 距止损分档阈值（%）：紧急/预警 */
const URGENT_PCT = 2
const WARN_PCT = 5

const props = defineProps<{
  /** 临近止损风险清单（后端已按距止损升序） */
  riskStocks: HomeRiskStock[]
}>()

const router = useRouter()

/** 紧急档（距止损 ≤2%） */
const urgentList = computed(() => props.riskStocks.filter((r) => r.distanceToStopLossPct <= URGENT_PCT))
/** 预警档（2% < 距止损 ≤5%） */
const warnList = computed(() =>
  props.riskStocks.filter((r) => r.distanceToStopLossPct > URGENT_PCT && r.distanceToStopLossPct <= WARN_PCT),
)
/** 其他亏损（距止损 >5%） */
const otherList = computed(() => props.riskStocks.filter((r) => r.distanceToStopLossPct > WARN_PCT))

/** 非空档列表（空档不渲染，剩余卡片平分整排） */
const visibleTiers = computed(() =>
  [
    { tier: 'urgent' as const, stocks: urgentList.value },
    { tier: 'warn' as const, stocks: warnList.value },
    { tier: 'other' as const, stocks: otherList.value },
  ].filter((item) => item.stocks.length > 0),
)

/** 「全部持仓」入口由最高优先级非空档承接（紧急 → 预警 → 其他） */
const allLinkTier = computed(() => visibleTiers.value[0]?.tier ?? '')

function goDashboard() {
  router.push('/dashboard')
}
</script>

<style scoped>
.stop-loss-panel {
  display: grid;
  gap: 8px;
  align-items: start;
}

/* 列数随非空档数量自适应（空档隐藏后其余卡片平分整排） */
.stop-loss-panel--1 {
  grid-template-columns: 1fr;
}

.stop-loss-panel--2 {
  grid-template-columns: 1fr 1fr;
}

.stop-loss-panel--3 {
  grid-template-columns: 1fr 1fr 1fr;
}

/* 小屏折叠为单列，与首页其他区域 1200px 断点保持一致 */
@media (max-width: 1200px) {
  .stop-loss-panel {
    grid-template-columns: 1fr;
  }
}
</style>
