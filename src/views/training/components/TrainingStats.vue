<!--
 * 成绩统计：胜率 / 盈亏笔数 / 已实现盈亏 / 最大回撤 / 成交笔数 / 收益率 + 成交记录
-->
<template>
  <div class="training-stats">
    <div class="stat-grid">
      <div class="stat">
        <div class="stat__k">已平仓胜率</div>
        <div class="stat__v">{{ stats.winRate == null ? '--' : `${stats.winRate.toFixed(1)}%` }}</div>
      </div>
      <div class="stat">
        <div class="stat__k">盈利 / 亏损 / 持平</div>
        <div class="stat__v">{{ stats.win }} / {{ stats.lose }} / {{ stats.flat }}</div>
      </div>
      <div class="stat">
        <div class="stat__k">
          已实现盈亏（不含浮亏）
          <el-tooltip :content="TRAINING_PNL_HINTS.realizedPnl" placement="top">
            <span class="stat__help">?</span>
          </el-tooltip>
        </div>
        <div class="stat__v" :class="stats.realizedPnl >= 0 ? 'up' : 'down'">{{ signed(stats.realizedPnl) }}</div>
      </div>
      <div class="stat">
        <div class="stat__k">最大回撤</div>
        <div class="stat__v">-{{ stats.maxDrawdown.toFixed(2) }}%</div>
      </div>
      <div class="stat">
        <div class="stat__k">成交笔数</div>
        <div class="stat__v">{{ stats.fills }} 笔</div>
      </div>
      <div class="stat">
        <div class="stat__k">
          收益率（含浮亏）
          <el-tooltip :content="TRAINING_PNL_HINTS.cum" placement="top">
            <span class="stat__help">?</span>
          </el-tooltip>
        </div>
        <div class="stat__v" :class="stats.retPct >= 0 ? 'up' : 'down'">
          {{ stats.retPct >= 0 ? '+' : '' }}{{ stats.retPct.toFixed(2) }}%
        </div>
      </div>
    </div>

    <p class="stat-note">{{ TRAINING_PNL_HINTS.summary }}</p>

    <el-table :data="tradeRows" size="small" height="240" style="width: 100%; margin-top: 10px">
      <el-table-column prop="tradeDate" label="日期" width="100" />
      <el-table-column prop="source" label="来源" min-width="120" />
      <el-table-column label="方向" width="70">
        <template #default="{ row }">
          <span :class="row.side === 'buy' ? 'up' : 'down'">{{ row.side === 'buy' ? '买入' : '卖出' }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="price" label="价格" width="90" align="right" />
      <el-table-column prop="qty" label="数量" width="80" align="right" />
      <el-table-column prop="fee" label="费用" width="80" align="right" />
      <el-table-column label="已实现盈亏" width="110" align="right">
        <template #default="{ row }">
          <span v-if="row.side === 'sell'" :class="row.realizedPnl >= 0 ? 'up' : 'down'">
            {{ signed(row.realizedPnl) }}
          </span>
          <span v-else>—</span>
        </template>
      </el-table-column>
      <template #empty><span class="empty">暂无成交</span></template>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TrainingStats, TrainingTradeView } from '@/types'
import { TRAINING_PNL_HINTS } from '@/constants/training'

defineOptions({ name: 'TrainingStatsPanel' })

const props = defineProps<{
  stats: TrainingStats
  trades: TrainingTradeView[]
}>()

/** 最新成交在前，便于看刚发生的交易 */
const tradeRows = computed(() => [...props.trades].reverse())

function signed(value: number): string {
  const prefix = value > 0 ? '+' : ''
  return `${prefix}¥${(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
</script>

<style scoped>
.stat-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
}
.stat {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
  background: var(--el-fill-color-lighter, #fafafa);
}
.stat__k {
  font-size: 11px;
  color: var(--text-secondary);
}
.stat__v {
  margin-top: 2px;
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.stat__help {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  margin-left: 2px;
  border: 1px solid var(--border);
  border-radius: 50%;
  font-size: 10px;
  line-height: 1;
  color: var(--text-secondary);
  cursor: help;
}
.stat-note {
  margin: 10px 0 0;
  font-size: 11px;
  line-height: 1.7;
  color: var(--text-secondary);
}
.up {
  color: var(--el-color-danger);
}
.down {
  color: var(--el-color-success);
}
.empty {
  color: var(--text-secondary);
  font-size: 12px;
}
@media (max-width: 1200px) {
  .stat-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
