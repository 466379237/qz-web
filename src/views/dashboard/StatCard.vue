<!--
 * StatCard 统计卡片组件
 * 展示顶部数据概览卡片
 * 支持 themeColor 主题色，用于左侧色条和数值颜色
 * 支持 detail prop：hover 显示「本轮/历史」盈亏分项明细
-->
<template>
  <div
    class="stat-card"
    :style="themeColor ? {
      borderLeft: `3px solid ${themeColor}`,
    } : {}"
  >
    <div class="stat-label">{{ title }}</div>
    <div
      class="stat-value"
      :style="themeColor ? { color: themeColor } : {}"
    >
      <el-skeleton v-if="loading" :rows="1" animated />
      <template v-else>{{ value }}</template>
    </div>
    <div v-if="change" class="stat-change" :class="{ 'up': changeType === 'up', 'down': changeType === 'down' }">
      {{ change }}
    </div>
    <!-- 明细 tooltip：本轮 / 历史结束轮 分项 -->
    <el-tooltip
      v-if="detail"
      placement="top"
      effect="dark"
    >
      <template #content>
        <div class="stat-tooltip-content">
          <div>本轮：{{ formatMoney(detail.currentPnl) }} ({{ formatPercent(detail.currentPnlRatio) }}) · {{ detail.count }} 只</div>
          <div>历史：{{ formatMoney(detail.closedPnl) }} · {{ detail.closedRoundCount }} 轮</div>
        </div>
      </template>
      <el-icon class="stat-detail-icon"><InfoFilled /></el-icon>
    </el-tooltip>
  </div>
</template>

<script setup lang="ts">
import { InfoFilled } from '@element-plus/icons-vue'

/** 分项明细数据（hover tooltip 展示） */
interface DetailData {
  /** 本轮盈亏 */
  currentPnl: number
  /** 本轮盈亏率（百分比） */
  currentPnlRatio: number
  /** 本轮股票数量 */
  count: number
  /** 历史已结束轮盈亏 */
  closedPnl: number
  /** 历史轮次数 */
  closedRoundCount: number
}

defineProps<{
  title: string
  value: string | number
  change?: string
  changeType?: 'up' | 'down'
  loading?: boolean
  /** 主题色（十六进制色值），会应用到左侧色条和数值颜色 */
  themeColor?: string
  /** 分项明细（hover tooltip 展示） */
  detail?: DetailData
}>()

/** 格式化金额（保留 2 位小数，带 ¥ 前缀） */
function formatMoney(v: number): string {
  return `¥${v.toFixed(2)}`
}

/** 格式化百分比（正数带 + 前缀，保留 2 位小数） */
function formatPercent(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`
}
</script>

<style scoped>
.stat-card {
  position: relative;
  background: var(--bg-card);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  border-left: 3px solid var(--border);
  padding: 20px 20px 16px;
  transition: box-shadow 0.2s;
}
.stat-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}
.stat-label { font-size: 12px; color: var(--text-secondary); margin-bottom: 6px; }
.stat-value { font-size: 32px; font-weight: 700; line-height: 1.2; }
.stat-change { font-size: 12px; margin-top: 6px; }
.up { color: var(--danger); }
.down { color: var(--success); }

/* 明细 tooltip 触发图标 */
.stat-detail-icon {
  position: absolute;
  top: 16px;
  right: 16px;
  font-size: 14px;
  color: var(--text-secondary);
  cursor: help;
  opacity: 0.55;
  transition: opacity 0.2s;
}
.stat-detail-icon:hover {
  opacity: 1;
}
</style>
