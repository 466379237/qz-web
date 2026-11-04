<!--
 * 做T 收益/状态条
 * 数值全部来自后端（不二次取整）；P0 无行情，现价/浮盈固定显示「-」。
-->
<template>
  <div v-if="record" class="dot-profit">
    <div class="dot-profit__head">
      <el-tag size="small" :type="directionMeta.tagType">{{ directionMeta.shortLabel }}</el-tag>
      <span class="dot-profit__stock">{{ record.stockName }} {{ record.stockCode }}</span>
      <el-tag size="small" :type="dotStatusTagType(record.status)">{{ dotStatusLabel(record.status, record.direction) }}</el-tag>
      <span class="dot-profit__time">{{ record.openTime?.slice(0, 10) || '-' }}</span>
    </div>

    <div class="dot-profit__grid">
      <div class="dot-profit__item">
        <span class="label">{{ directionMeta.openSideLabel }}</span>
        <span class="value">{{ formatPrice(record.openPrice, record.stockCode) }} × {{ record.openQty }} 股</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">首腿费用</span>
        <span class="value">{{ formatMoney(record.openFee?.total ?? 0) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">不亏{{ directionMeta.closeSideLabel }}价</span>
        <span class="value value--anchor">{{ formatPrice(record.breakevenClosePrice, record.stockCode) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">目标{{ directionMeta.closeSideLabel }}价</span>
        <span class="value value--anchor">{{ formatPrice(record.targetClosePrice, record.stockCode) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">目标金额</span>
        <span class="value">{{ formatMoney(record.targetAmount ?? 0) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">已回补</span>
        <span class="value">{{ record.closeQty }} / {{ record.openQty }} 股</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">本轮净收益</span>
        <span class="value" :class="profitClass(record.realizedProfit)">
          {{ record.realizedProfit == null ? '-' : formatMoney(record.realizedProfit) }}
        </span>
      </div>
      <div class="dot-profit__item">
        <span class="label">摊薄成本</span>
        <span class="value">{{ record.costDilution == null ? '-' : `${record.costDilution.toFixed(4)} 元/股` }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">净收益率</span>
        <span class="value">{{ formatProfitRate(record.realizedProfitRate) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">现价 / 浮盈</span>
        <span class="value value--pending" title="待接入行情（P0 暂不展示实时价格）">- / -</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTProfitBar' })

import { computed } from 'vue'
import { DOT_DIRECTION_META, dotStatusLabel, dotStatusTagType } from '@/constants/doT'
import { formatMoney, formatPrice } from '@/utils/format'
import { formatProfitRate, profitClass } from '@/utils/doT'
import type { DoTRecord } from '@/types/doT'

const props = withDefaults(defineProps<{
  record?: DoTRecord | null
}>(), { record: null })

const directionMeta = computed(() => DOT_DIRECTION_META[props.record?.direction ?? 'SELL_FIRST'])
</script>
