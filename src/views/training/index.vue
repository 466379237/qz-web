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

      <el-card v-if="history.length" shadow="never" class="history-card">
        <template #header>
          <div class="card-head">
            <span class="card-head__title">历史训练</span>
            <el-button size="small" text @click="loadHistory">刷新</el-button>
          </div>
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
      </el-card>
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
      />

      <AssetBar :session="view.session" :stats="view.stats" :close="currentClose" />

      <div class="training-body">
        <div class="training-body__main">
          <el-card shadow="never">
            <TrainingKline :bars="view.bars" :lead-bars="view.leadBars" />
          </el-card>
          <el-card shadow="never">
            <template #header>
              <div class="card-head">
                <span class="card-head__title">交易日格子</span>
                <span class="muted">收盘后账户快照</span>
              </div>
            </template>
            <TradingDayGrid :bars="view.bars" :lead-bars="view.leadBars" :snapshots="view.snapshots" />
          </el-card>
        </div>

        <div class="training-body__side">
          <el-card shadow="never">
            <template #header><span class="card-head__title">手动交易</span></template>
            <ManualTradePanel
              :session="view.session"
              :close="currentClose"
              :disabled="ended || loading"
              @trade="handleTrade"
            />
          </el-card>

          <el-card shadow="never">
            <template #header><span class="card-head__title">条件单</span></template>
            <ConditionOrderPanel
              ref="orderPanelRef"
              :session="view.session"
              :price="currentClose"
              :disabled="ended || loading"
              @submit="handleSubmitOrder"
            />
          </el-card>

          <el-card shadow="never">
            <template #header>
              <div class="card-head">
                <span class="card-head__title">条件单列表</span>
                <span class="muted">{{ activeOrderCount }} 条生效</span>
              </div>
            </template>
            <OrderListPanel :orders="view.orders" @cancel="cancelOrder" />
          </el-card>
        </div>
      </div>

      <el-card shadow="never">
        <template #header>
          <div class="card-head">
            <span class="card-head__title">成绩统计</span>
            <span class="muted">已平仓胜率只统计卖出成交</span>
          </div>
        </template>
        <TrainingStats :stats="view.stats" :trades="view.trades" />
      </el-card>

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
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import TrainingSetup from './components/TrainingSetup.vue'
import TrainingHeader from './components/TrainingHeader.vue'
import AssetBar from './components/AssetBar.vue'
import TrainingKline from './components/TrainingKline.vue'
import TradingDayGrid from './components/TradingDayGrid.vue'
import ManualTradePanel from './components/ManualTradePanel.vue'
import ConditionOrderPanel from './components/ConditionOrderPanel.vue'
import OrderListPanel from './components/OrderListPanel.vue'
import TrainingStats from './components/TrainingStats.vue'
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
  abandon,
} = useTrainingSession()

const creating = ref(false)
const historyLoading = ref(false)
const history = ref<TrainingSessionSummary[]>([])
const orderPanelRef = ref<InstanceType<typeof ConditionOrderPanel> | null>(null)

/** 当前交易日收盘价（K 线最后一条即游标日） */
const currentClose = computed(() => {
  const bars = view.value?.bars || []
  return bars.length ? bars[bars.length - 1].close : 0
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
    orderPanelRef.value?.reset()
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
.history-card {
  margin-top: 4px;
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.card-head__title {
  font-size: 13px;
  font-weight: 600;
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
