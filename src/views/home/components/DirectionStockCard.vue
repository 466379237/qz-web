<!--
 * 首页-战法方向模块（看涨 / 看跌 合并为一张卡片，用页签切换）
 * 数据源：overview.holdings.directions（每股多空战法名列表，来源 stock_strategy_direction 落库明细）
 * 逻辑：两个页签共用同一份数据，切换不发起额外请求；列表逻辑见 DirectionStockList
-->
<template>
  <BaseCard title="战法方向" body-padding="0">
    <el-tabs v-model="activeTab" class="dir-tabs">
      <el-tab-pane label="看涨标的" name="bull">
        <DirectionStockList direction="看涨" :stocks="stocks" />
      </el-tab-pane>
      <el-tab-pane label="看跌标的" name="bear">
        <DirectionStockList direction="看跌" :stocks="stocks" />
      </el-tab-pane>
    </el-tabs>
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'DirectionStockCard' })

import { ref } from 'vue'
import { BaseCard } from '@/components/base'
import type { HomeDirectionStock } from '@/types'
import DirectionStockList from './DirectionStockList.vue'

defineProps<{
  /** 持仓股方向聚合（overview.holdings.directions） */
  stocks: HomeDirectionStock[]
}>()

/** 当前页签：默认看涨 */
const activeTab = ref<'bull' | 'bear'>('bull')
</script>

<style scoped>
/* 页签条与卡片内边距对齐，去掉 el-tabs 默认上间距 */
.dir-tabs :deep(.el-tabs__header) {
  margin: 0;
  padding: 0 10px;
}

.dir-tabs :deep(.el-tabs__content) {
  padding-bottom: 4px;
}
</style>
