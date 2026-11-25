<!--
 * 网格档位预览：把触发价阶梯直接摆出来，避免只填参数看不懂网格逻辑
 * 与后端引擎同一套公式，保证「预览看到的下一买/下一卖」就是实际触发价
-->
<template>
  <div class="order-preview">
    <div class="order-preview__head">
      <span>网格档位预览</span>
      <el-tag v-if="preview.buyAsleep" size="small" type="info" effect="plain">买入休眠</el-tag>
      <el-tag v-if="preview.sellAsleep" size="small" type="info" effect="plain">卖出休眠</el-tag>
    </div>
    <div class="order-preview__body">
      <div class="order-preview__col">
        <div v-for="(line, i) in preview.sellLevelsDesc" :key="`s${i}`" class="order-preview__row">
          <span class="order-preview__price">¥{{ formatPrice(line) }}</span>
          <span class="order-preview__action--sell">卖出</span>
        </div>
        <div class="order-preview__row order-preview__row--base">
          <span class="order-preview__price">¥{{ preview.anchor }}</span>
          <span>基准价</span>
        </div>
        <div v-for="(line, i) in preview.buyLevelsAsc" :key="`b${i}`" class="order-preview__row">
          <span class="order-preview__price">¥{{ formatPrice(line) }}</span>
          <span class="order-preview__action--buy">买入</span>
        </div>
      </div>
      <div class="order-preview__meta">
        <span>区间内 {{ preview.levelCount }} 格（买 {{ preview.buyLevelsAsc.length }} / 卖 {{ preview.sellLevelsDesc.length }}）</span>
        <span>单格价差收益 ≈ ¥{{ preview.singleGridProfit }}（不含费用）</span>
        <span v-if="preview.buyAsleep">下一买价 ¥{{ formatPrice(preview.nextBuy) }} 低于下边界，暂停买入</span>
        <span v-if="preview.sellAsleep">下一卖价 ¥{{ formatPrice(preview.nextSell) }} 高于上边界，暂停卖出</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { buildGridLevels, roundByDigits } from '@/utils/trainingGrid'
import type { TrainingGridStepType } from '@/types'

defineOptions({ name: 'TrainingGridLevelPreview' })

const props = defineProps<{
  anchor: number
  stepType: TrainingGridStepType
  riseStepValue: number
  fallStepValue: number
  lower: number
  upper: number
  qty: number
  digits: number
}>()

function formatPrice(value: number): string {
  return value.toFixed(props.digits)
}

const preview = computed(() => {
  const anchor = roundByDigits(Number(props.anchor) || 0, props.digits)
  const levels = buildGridLevels(
    {
      stepType: props.stepType,
      stepValue: Number(props.riseStepValue) || 0,
      riseStepValue: Number(props.riseStepValue) || 0,
      fallStepValue: Number(props.fallStepValue) || 0,
      lower: Number(props.lower) || 0,
      upper: Number(props.upper) || 0,
    },
    anchor,
    props.digits,
  )
  const qty = Number(props.qty) || 0
  return {
    anchor: anchor.toFixed(props.digits),
    nextBuy: levels.nextBuy,
    nextSell: levels.nextSell,
    buyAsleep: levels.buyAsleep,
    sellAsleep: levels.sellAsleep,
    // 买入档由低到高、卖出档由高到低，便于和基准价一起纵向排列
    buyLevelsAsc: [...levels.buyLevels].reverse(),
    sellLevelsDesc: [...levels.sellLevels].reverse(),
    levelCount: levels.buyLevels.length + levels.sellLevels.length,
    singleGridProfit: (qty * (levels.nextSell - levels.nextBuy)).toFixed(2),
  }
})
</script>
