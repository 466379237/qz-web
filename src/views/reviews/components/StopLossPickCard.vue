<template>
  <!-- 今日需更新止损价：加权随机抽取 3 只重点股票，点击跳转该股条件交易页签 -->
  <div class="stop-loss-pick">
    <div class="stop-loss-pick__head">
      <span class="stop-loss-pick__title">今日需更新止损价</span>
      <span class="stop-loss-pick__hint">示意，点击跳转该股条件交易</span>
      <el-button size="small" text type="primary" class="stop-loss-pick__reroll" @click="pickThree">
        <el-icon><Refresh /></el-icon>
        重新抽取
      </el-button>
    </div>

    <div v-if="picks.length === 0" class="stop-loss-pick__empty">
      <span class="stop-loss-pick__empty-text">暂无持仓，等待股票数据加载</span>
    </div>

    <div v-else class="stop-loss-pick__list">
      <div
        v-for="pick in picks"
        :key="pick.stockCode"
        class="stop-loss-pick__item"
        @click="emit('pick', { code: pick.stockCode })"
      >
        <span class="stop-loss-pick__stock-name">{{ pick.stockName }}</span>
        <span class="stop-loss-pick__stock-code">{{ pick.stockCode }}</span>
        <span class="stop-loss-pick__reasons">
          <el-tag
            v-for="r in pick.reasons"
            :key="r"
            size="small"
            effect="light"
            :type="reasonType(r)"
            class="stop-loss-pick__tag"
          >{{ r }}</el-tag>
        </span>
        <el-icon class="stop-loss-pick__arrow"><ArrowRight /></el-icon>
      </div>
    </div>
  </div>
</template>

<script setup>
defineOptions({ name: 'StopLossPickCard' })

import { ref, watch } from 'vue'
import { Refresh, ArrowRight } from '@element-plus/icons-vue'

/**
 * 个人复盘「需更新止损价」推荐卡片
 * 输入：全部持仓 + 股池数据映射；内部按「盈利未设止损 / 盈利止损偏低 / 持股时间长」加权随机抽 3 只
 */
const props = defineProps({
  /** 全部持仓（每项含 stockCode / stockName / costPrice / holdingDays） */
  holdings: { type: Array, default: () => [] },
  /** 股池数据映射（每项含 isProfit / stopLossPrice） */
  stockPoolDataMap: { type: Object, default: () => ({}) },
})

const emit = defineEmits(['pick'])

/** 权重常量（集中定义便于后续微调） */
const WEIGHT_NO_STOP = 4       // 盈利但完全未设止损（最优先）
const WEIGHT_LOW_STOP = 3      // 盈利但止损 ≤ 成本（回撤保护过松）
const HOLD_DAYS_THRESHOLD = 30  // 持有达 30 天起享受持仓加分下限
const HOLD_DAYS_BONUS_STEP = 30 // 每持满 30 天 +1 分
const HOLD_DAYS_BONUS_CAP = 3   // 持仓加分封顶

/** 加权随机结果（ref 保存，避免每次响应式更新反复重抽） */
const picks = ref([])

/**
 * 每股评分：命中一个标准计入对应权重，多标准累加；不足 3 只候选时按权重兜底抽全部
 * @returns {{stockCode, stockName, w, reasons, hold, profit}}
 */
function scoreStock(h) {
  const pool = props.stockPoolDataMap[h.stockCode] || {}
  const profit = pool.isProfit === true   // 盈利模式（后端口径）
  const stop = Number(pool.stopLossPrice) || 0
  const cost = Number(h.costPrice) || 0
  const hold = Number(h.holdingDays) || 0
  const reasons = []

  let w = 1  // 基础入场权重，保证候选池每股都至少可被抽
  // 「盈利未设止损」优先于「止损偏低」：未设止损只走前者，已设止损再评估是否偏低（二者互斥累加）
  if (profit && !(stop > 0)) {
    w += WEIGHT_NO_STOP
    reasons.push('未设止损')
  } else if (profit && stop > 0 && cost > 0 && stop <= cost) {
    w += WEIGHT_LOW_STOP
    reasons.push('止损偏低')
  }
  // 持股时间长加分
  if (hold >= HOLD_DAYS_THRESHOLD) {
    w += Math.min(HOLD_DAYS_BONUS_CAP, Math.floor(hold / HOLD_DAYS_BONUS_STEP))
    reasons.push(`已持${hold}天`)
  }
  return { stockCode: h.stockCode, stockName: h.stockName, cost, w, reasons, hold, profit }
}

/** 加权不放回随机抽取 count 只 */
function weightedSampleWithoutReplacement(items, count) {
  const result = []
  const pool = items.slice()
  while (result.length < count && pool.length > 0) {
    const total = pool.reduce((s, it) => s + it.w, 0)
    let r = Math.random() * total
    let idx = 0
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].w
      if (r <= 0) { idx = i; break }
    }
    result.push(pool.splice(idx, 1)[0])
  }
  return result
}

/**
 * 执行一次加权随机抽取
 * 候选池：所有持仓数量 > 0 的股票；抽 min(3, 候选数) 只，不足 3 只全部展示
 */
function pickThree() {
  const candidates = props.holdings
    .filter((h) => Number(h?.quantity) > 0)
    .map(scoreStock)
    .filter((s) => s.w >= 1)
  picks.value = weightedSampleWithoutReplacement(candidates, Math.min(3, candidates.length))
}

/** 标签配色：未设止损=危险红、止损偏低=警告橙、持仓=信息蓝 */
function reasonType(reason) {
  if (reason === '未设止损') return 'danger'
  if (reason === '止损偏低') return 'warning'
  return 'info'
}

// 数据首次就绪时抽一次；随后响应式更新仅在结果为空的场景触发，避免频繁重抽
watch(
  () => [props.holdings, props.stockPoolDataMap],
  () => {
    if (picks.value.length === 0) pickThree()
  },
  { immediate: true, deep: true },
)

// 暴露给父组件（重新抽取按钮可复用）
defineExpose({ pickThree })
</script>

<style scoped>
/* ===== 需更新止损价推荐卡片 ===== */
.stop-loss-pick {
  margin-bottom: 8px;
  padding: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
}

.stop-loss-pick__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
}

.stop-loss-pick__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.stop-loss-pick__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.stop-loss-pick__reroll {
  margin-left: auto;
}

.stop-loss-pick__empty {
  padding: 6px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.stop-loss-pick__list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stop-loss-pick__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  cursor: pointer;
  transition: background 0.2s;
}

.stop-loss-pick__item:hover {
  background: var(--el-fill-color-light);
}

.stop-loss-pick__stock-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

.stop-loss-pick__stock-code {
  font-size: 11px;
  color: var(--el-text-color-tertiary);
}

.stop-loss-pick__reasons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  flex: 1;
}

.stop-loss-pick__tag {
  height: 20px;
  line-height: 20px;
  padding: 0 6px;
}

.stop-loss-pick__arrow {
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}
</style>