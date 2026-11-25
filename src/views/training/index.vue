<!--
 * 股感训练主页
 * 状态机：未选择会话 → 开始页 + 历史成绩；选中/创建会话 → 训练盘；结束后弹报告
 * 所有推进与撮合都由服务端完成，这里只做渲染与指令下发
-->
<template>
  <div class="training-page">
    <!-- 未开始：开始页 + 历史训练 -->
    <template v-if="!view">
      <TrainingSetup :loading="creating" @start="handleStart" />

      <TrainingCard v-if="history.length" title="历史训练" storage-key="history">
        <template #extra>
          <el-button size="small" text @click="loadHistory">刷新</el-button>
        </template>
        <el-table :data="history" size="small" v-loading="historyLoading">
          <el-table-column prop="stockName" label="股票" min-width="140">
            <template #default="{ row }">
              <span class="stock-name">{{ row.stockName }}</span>
              <span class="stock-code">{{ row.stockCode }}</span>
            </template>
          </el-table-column>
          <el-table-column label="区间" min-width="190">
            <template #default="{ row }">{{ row.startDate }} → {{ row.endDate }}</template>
          </el-table-column>
          <el-table-column label="期末总资产" width="130" align="right">
            <template #default="{ row }">{{ money(row.equity) }}</template>
          </el-table-column>
          <el-table-column label="收益率" width="100" align="right">
            <template #default="{ row }">
              <span :class="row.retPct >= 0 ? 'up' : 'down'">
                {{ row.retPct >= 0 ? '+' : '' }}{{ Number(row.retPct).toFixed(2) }}%
              </span>
            </template>
          </el-table-column>
          <el-table-column label="胜率" width="90" align="right">
            <template #default="{ row }">{{ row.winRate == null ? '--' : `${Number(row.winRate).toFixed(1)}%` }}</template>
          </el-table-column>
          <el-table-column label="状态" width="150">
            <template #default="{ row }">
              <el-tag size="small" :type="row.status === 'RUNNING' ? 'success' : 'info'" effect="plain">
                {{ row.status === 'RUNNING' ? '进行中' : row.endReason || '已结束' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="140" align="right">
            <template #default="{ row }">
              <el-button v-if="row.status === 'RUNNING'" size="small" type="primary" link @click="handleContinue(row)">
                继续
              </el-button>
              <el-button v-if="row.status === 'RUNNING'" size="small" type="danger" link @click="handleAbandon(row)">
                放弃
              </el-button>
            </template>
          </el-table-column>
          <template #empty><span class="muted">暂无训练记录</span></template>
        </el-table>
      </TrainingCard>
    </template>

    <!-- 训练中 -->
    <template v-else>
      <TrainingHeader
        :session="view.session"
        :progress="view.progress"
        :playing="playing"
        :speed="speed"
        :loading="loading"
        @next="advance(1)"
        @fast="advance(5)"
        @toggle="togglePlay"
        @speed="setSpeed"
        @reset="handleRestart"
        @open-trade="tradeDialogVisible = true"
      />

      <AssetBar :session="view.session" :stats="view.stats" />

      <div class="training-body">
        <div class="training-body__main">
          <TrainingCard title="行情走势" storage-key="kline">
            <TrainingKline :bars="view.bars" :lead-bars="view.leadBars" />
          </TrainingCard>
          <TrainingCard title="交易日格子" storage-key="dayGrid">
            <template #extra><span class="muted">收盘后账户快照</span></template>
            <TradingDayGrid :bars="view.bars" :lead-bars="view.leadBars" :snapshots="view.snapshots" />
          </TrainingCard>
        </div>

        <div class="training-body__side">
          <TrainingCard title="条件单列表" storage-key="orderList">
            <template #extra><span class="muted">{{ activeOrderCount }} 条生效</span></template>
            <OrderListPanel
              :orders="view.orders"
              :stock-code="view.session.stockCode"
              @cancel="cancelOrder"
              @extend="extendOrder"
            />
          </TrainingCard>
        </div>
      </div>

      <TrainingCard title="成绩统计" storage-key="stats">
        <template #extra><span class="muted">已平仓胜率与已实现盈亏只统计卖出成交</span></template>
        <TrainingStats :stats="view.stats" :trades="view.trades" />
      </TrainingCard>

      <TradingDialog
        ref="tradingDialogRef"
        v-model="tradeDialogVisible"
        v-model:tab="tradeTab"
        :session="view.session"
        :close="currentClose"
        :price="currentClose"
        :prev-close="currentPrevClose"
        :disabled="ended || loading"
        @trade="handleTrade"
        @submit-order="handleSubmitOrder"
      />

      <EndDialog
        v-model="endDialogVisible"
        :session="view.session"
        :stats="view.stats"
        @restart="handleRestart"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import TrainingSetup from './components/TrainingSetup.vue'
import TrainingHeader from './components/TrainingHeader.vue'
import AssetBar from './components/AssetBar.vue'
import TrainingCard from './components/TrainingCard.vue'
import TrainingKline from './components/TrainingKline.vue'
import TradingDayGrid from './components/TradingDayGrid.vue'
import OrderListPanel from './components/OrderListPanel.vue'
import TrainingStats from './components/TrainingStats.vue'
import TradingDialog from './components/TradingDialog.vue'
import EndDialog from './components/EndDialog.vue'
import { useTrainingSession } from '@/composables/useTrainingSession'
import {
  abandonTrainingSession,
  createTrainingSession,
  getTrainingSessions,
} from '@/api/training'
import type { CreateTrainingOrderDto, CreateTrainingSessionDto, TrainingSessionSummary } from '@/types'

defineOptions({ name: 'TrainingPage' })

const {
  view,
  loading,
  playing,
  speed,
  ended,
  endDialogVisible,
  load,
  setView,
  advance,
  togglePlay,
  setSpeed,
  trade,
  submitOrder,
  cancelOrder,
  extendOrder,
  abandon,
} = useTrainingSession()

const creating = ref(false)
const historyLoading = ref(false)
const history = ref<TrainingSessionSummary[]>([])
const tradingDialogRef = ref<InstanceType<typeof TradingDialog> | null>(null)
const tradeDialogVisible = ref(false)
const tradeTab = ref<'manual' | 'order'>('manual')

/** 当前交易日收盘价（K 线最后一条即游标日） */
const currentClose = computed(() => {
  const bars = view.value?.bars || []
  return bars.length ? bars[bars.length - 1].close : 0
})

/** 前一交易日收盘价：用于条件单面板展示当日涨跌幅 */
const currentPrevClose = computed(() => {
  const bars = view.value?.bars || []
  return bars.length ? bars[bars.length - 1].prevClose : 0
})

const activeOrderCount = computed(
  () => (view.value?.orders || []).filter((o) => o.status === 'pending' || o.status === 'working').length,
)

async function loadHistory(): Promise<void> {
  historyLoading.value = true
  try {
    const res = await getTrainingSessions(1, 10)
    history.value = res.code === 0 ? res.data?.list || [] : []
  } catch {
    history.value = []
  } finally {
    historyLoading.value = false
  }
}

async function handleStart(dto: CreateTrainingSessionDto): Promise<void> {
  creating.value = true
  try {
    const res = await createTrainingSession(dto)
    if (res.code !== 0 || !res.data) throw new Error(res.message || '创建训练失败')
    setView(res.data)
    ElMessage.success('训练已开始')
    loadHistory()
  } catch (error: any) {
    ElMessage.error(error?.message || '创建训练失败')
  } finally {
    creating.value = false
  }
}

async function handleTrade(side: 'buy' | 'sell', qty: number): Promise<void> {
  await trade(side, qty)
}

async function handleSubmitOrder(dto: CreateTrainingOrderDto): Promise<void> {
  const ok = await submitOrder(dto)
  if (ok) {
    ElMessage.success('条件单已创建，从下一交易日起检测')
    tradingDialogRef.value?.resetOrderForm()
  }
}

async function handleContinue(row: TrainingSessionSummary): Promise<void> {
  try {
    await load(row.uuid)
  } catch {
    /* 错误提示已在 composable 内处理 */
  }
}

async function handleAbandon(row: TrainingSessionSummary): Promise<void> {
  try {
    await ElMessageBox.confirm('放弃后本次训练将结束，成绩会留在历史记录中。确定放弃？', '放弃训练', {
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    const res = await abandonTrainingSession(row.uuid)
    if (res.code !== 0) throw new Error(res.message || '放弃训练失败')
    ElMessage.success('已放弃训练')
    loadHistory()
  } catch (error: any) {
    ElMessage.error(error?.message || '放弃训练失败')
  }
}

async function handleRestart(): Promise<void> {
  if (view.value?.session.status !== 'ENDED') {
    try {
      await ElMessageBox.confirm('新训练会结束当前训练，成绩会留在历史记录中。继续？', '新训练', {
        type: 'warning',
      })
    } catch {
      return
    }
  }
  await abandon()
  setView(null)
  endDialogVisible.value = false
  loadHistory()
}

/** 训练结束后关闭交易弹窗，避免与结束报告叠加 */
watch(ended, (value) => {
  if (value) tradeDialogVisible.value = false
})

function money(value: number): string {
  return `¥${(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

onMounted(loadHistory)
</script>

<style scoped>
.training-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.training-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  gap: 12px;
  align-items: start;
}
.training-body__main,
.training-body__side {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.stock-name {
  font-weight: 600;
  margin-right: 6px;
}
.stock-code {
  font-size: 11px;
  color: var(--text-secondary);
}
.muted {
  font-size: 12px;
  color: var(--text-secondary);
}
.up {
  color: var(--el-color-danger);
}
.down {
  color: var(--el-color-success);
}
@media (max-width: 1200px) {
  .training-body {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
