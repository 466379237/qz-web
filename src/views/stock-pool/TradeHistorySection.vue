<!--
 * TradeHistorySection 历史记录模块
 * 展示股票的交易轮次历史：第一级为第几轮，展开后展示该轮次期间的复盘数据
 * 复盘数据通过时间范围关联（reviewTime 在轮次开仓~平仓之间）
 * 注：系统无交易模块，仅展示复盘数据，不展示交易记录
-->
<template>
  <div class="trade-history-section">
    <!-- 轮次列表加载中 -->
    <div v-if="roundsLoading" v-loading="true" class="history-loading" />

    <!-- 空状态：无历史轮次 -->
    <el-empty v-else-if="rounds.length === 0" description="暂无历史记录" />

    <!-- 轮次折叠列表（支持同时展开多轮） -->
    <el-collapse v-else v-model="activeRounds" @change="handleExpand">
      <el-collapse-item v-for="round in rounds" :key="round.id" :name="round.id">
        <!-- 折叠标题：第X轮 + 状态 + 开仓~平仓时间 + 总盈亏 -->
        <template #title>
          <div class="round-header">
            <span class="round-number">第{{ round.roundNumber }}轮</span>
            <el-tag :type="round.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ round.status === 'ACTIVE' ? '进行中' : '已结束' }}
            </el-tag>
            <span class="round-time">
              {{ formatDate(round.openDate) }} ~ {{ round.closeDate ? formatDate(round.closeDate) : '至今' }}
            </span>
            <span v-if="round.totalProfit != null" class="round-profit" :class="pnlClass(round.totalProfit)">
              盈亏 {{ formatMoney(round.totalProfit) }}
            </span>
          </div>
        </template>

        <!-- 展开内容：复盘数据（懒加载） -->
        <div v-loading="detailLoading[round.id]">
          <!-- 复盘记录 -->
          <el-table :data="roundDetails[round.id]?.reviewHoldings || []" size="small" stripe max-height="320">
            <el-table-column label="复盘时间" width="110">
              <template #default="{ row }">{{ formatDate(row.reviewTime) }}</template>
            </el-table-column>
            <el-table-column label="持仓" width="80" align="right">
              <template #default="{ row }">{{ formatNumber(row.quantity) }}</template>
            </el-table-column>
            <el-table-column label="盈亏" width="120" align="right">
              <template #default="{ row }">
                <span :class="pnlClass(row.unrealizedPnl)">{{ formatMoney(row.unrealizedPnl) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="盈亏率" width="90" align="right">
              <template #default="{ row }">
                <span :class="pnlClass(row.pnlRatio)">{{ formatPercent(row.pnlRatio) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="personalNote" label="个人笔记" min-width="180" show-overflow-tooltip />
            <el-table-column prop="aiAnalysis" label="AI分析" min-width="180" show-overflow-tooltip />
            <el-table-column prop="aiSuggestion" label="AI建议" min-width="180" show-overflow-tooltip />
          </el-table>
          <el-empty v-if="(roundDetails[round.id]?.reviewHoldings || []).length === 0" description="该轮次期间无复盘记录" :image-size="50" />
        </div>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getRoundHistory, getRoundDetail } from '@/api/stockPool'
import type { TradingRound, RoundDetail } from '@/types'
import { formatMoney, formatNumber, formatPercent, formatDate } from '@/utils/format'

/** 股票代码 */
const props = defineProps<{
  stockCode: string
}>()

/** 轮次列表加载状态 */
const roundsLoading = ref(false)
/** 轮次列表 */
const rounds = ref<TradingRound[]>([])

/** 当前展开的轮次 id 数组（支持同时展开多轮） */
const activeRounds = ref<number[]>([])
/** 各轮次详情加载状态 */
const detailLoading = reactive<Record<number, boolean>>({})
/** 轮次详情缓存：key=roundId，已加载的轮次不再重复请求 */
const roundDetails = reactive<Record<number, RoundDetail>>({})

/** 股票代码变化时加载轮次列表 */
watch(
  () => props.stockCode,
  async (code) => {
    if (!code) return
    roundsLoading.value = true
    try {
      const res = await getRoundHistory(code)
      rounds.value = res.data || []
    } catch {
      ElMessage.error('加载历史记录失败')
    } finally {
      roundsLoading.value = false
    }
  },
  { immediate: true }
)

/** 展开某轮时懒加载详情（已缓存的轮次跳过） */
async function handleExpand(expandedIds: string | number | (string | number)[]) {
  const ids = Array.isArray(expandedIds) ? expandedIds : [expandedIds]
  const toLoad = (ids as number[]).filter((id) => !roundDetails[id])
  await Promise.all(toLoad.map((id) => loadRoundDetail(id)))
}

/** 加载单个轮次详情 */
async function loadRoundDetail(roundId: number) {
  detailLoading[roundId] = true
  try {
    const res = await getRoundDetail(props.stockCode, roundId)
    roundDetails[roundId] = res.data
  } catch {
    ElMessage.error('加载轮次详情失败')
  } finally {
    detailLoading[roundId] = false
  }
}

/** 盈亏正负颜色：正红负绿（A股红涨绿跌惯例） */
function pnlClass(val: number | null | undefined) {
  if (val == null) return ''
  return val >= 0 ? 'up' : 'down'
}
</script>

<style scoped>
.trade-history-section {
  min-height: 80px;
}

/* 轮次列表加载占位 */
.history-loading {
  min-height: 80px;
}

/* 折叠标题：左对齐 + 水平布局 */
.round-header {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
}

.round-number {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.round-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.round-profit {
  font-size: 13px;
  font-weight: 600;
}

/* 涨跌颜色：红涨绿跌 */
.up {
  color: var(--rise);
  font-weight: 600;
}

.down {
  color: var(--fall);
  font-weight: 600;
}

/* 表格间距 */
:deep(.el-table) {
  margin-bottom: 8px;
}
</style>
