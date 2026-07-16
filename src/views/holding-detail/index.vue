<!--
 * 持仓详情页面
 * 显示单只股票的持仓信息、交易记录、盈利情况
 * 支持风险配置（警戒线/撤离线/持股状态）和股票评估
-->
<template>
  <div class="holding-detail">
    <!-- 顶部操作栏 -->
    <div class="page-header">
      <el-button @click="goBack" :icon="ArrowLeft">返回</el-button>
      <h2 class="page-title">{{ stockName }} ({{ stockCode }})</h2>
      <el-button type="warning" :icon="WarningFilled" @click="riskDialogVisible = true">
        预警设置
      </el-button>
    </div>

    <div v-loading="loading">

         <!-- 当前状况：关键指标 -->
      <BaseCard title="当前状况" body-padding="20px" class="info-card">
        <div class="stats-grid">
          <StatCard
            title="股票评估"
            :value="detail?.holdingStatus || '持有'"
            :change="statusTagLabel(detail?.dangerLevel)"
            :change-type="detail?.dangerLevel === 'danger' ? 'down' : detail?.dangerLevel === 'warning' ? 'down' : 'up'"
            :loading="loading"
          />
          <StatCard
            title="当前盈利"
            :value="formatMoney(detail?.unrealizedPnl || 0)"
            :change="formatPercent(detail?.pnlRatio || 0)"
            :change-type="(detail?.unrealizedPnl || 0) >= 0 ? 'up' : 'down'"
            :loading="loading"
          />
          <StatCard
            title="最高盈利"
            :value="formatMoney(detail?.highestProfit || 0)"
            change="本轮最高"
            :loading="loading"
          />
          <StatCard
            title="当前跌落"
            :value="formatPercent(-(detail?.currentDrawdown || 0))"
            change="从最高点"
            change-type="down"
            :loading="loading"
          />
          <StatCard
            title="轮回次数"
            :value="`第 ${detail?.currentRound?.roundNumber || '-'} 轮 / 共 ${detail?.roundCount || '-'} 轮`"
            change="总轮回次数"
            :loading="loading"
          />
        </div>
      </BaseCard>

      <!-- 持仓基础信息 -->
      <BaseCard title="持仓信息" body-padding="20px" class="info-card">
        <div class="info-grid">
          <div class="info-item">
            <span class="label">持仓数量</span>
            <span class="value">{{ detail?.holdingQuantity || 0 }} 股</span>
          </div>
          <div class="info-item">
            <span class="label">成本价</span>
            <span class="value">{{ formatMoney(detail?.avgCostPrice || 0) }}</span>
          </div>
          <div class="info-item">
            <span class="label">现价</span>
            <span class="value">{{ formatMoney(detail?.latestPrice || 0) }}</span>
          </div>
          <div class="info-item">
            <span class="label">市值</span>
            <span class="value">{{ formatMoney(detail?.marketValue || 0) }}</span>
          </div>
          <div class="info-item" v-if="detail?.currentRound">
            <span class="label">当前轮次</span>
            <span class="value">第 {{ detail.currentRound.roundNumber }} 轮</span>
          </div>
          <div class="info-item" v-if="detail?.currentRound">
            <span class="label">开仓时间</span>
            <span class="value">{{ formatDate(detail.currentRound.openDate) }}</span>
          </div>
          <div class="info-item">
            <span class="label">股票来源</span>
            <span class="value">{{ detail?.stockSource || '-' }}</span>
          </div>
        </div>
      </BaseCard>

      <!-- 股票评估：条件穿梭框 -->
      <StockAssessment :stock-code="stockCode" @saved="handleAssessmentSaved" />

      <!-- 上传记录（快照历史） -->
      <BaseCard :title="`上传记录（本轮第 ${currentRound?.roundNumber || '-'} 轮）`" body-padding="20px" class="info-card">
        <BaseTable
          :columns="snapshotColumns"
          :data="currentRoundSnapshots"
          :loading="snapshotHistoryLoading"
          stripe
          :total="currentRoundSnapshots.length"
          :page="1"
          :page-size="currentRoundSnapshots.length"
          show-selection="false"
        >
          <template #col-unrealizedPnl="{ row }">
            <span :class="row.unrealizedPnl >= 0 ? 'up' : 'down'">
              {{ formatMoney(row.unrealizedPnl) }}
              <br />
              <span style="font-size: 11px;">({{ formatPercent(row.pnlRatio) }})</span>
            </span>
          </template>
          <template #col-assessedStatus="{ row }">
            <el-tag v-if="row.assessedStatus" :type="snapshotStatusTagType(row.assessedStatus)" size="small">
              {{ row.assessedStatus }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </BaseTable>
      </BaseCard>
    </div>

    <!-- 预警设置弹窗 -->
    <RiskConfigDialog
      v-model="riskDialogVisible"
      :stock-code="stockCode"
      :holding-status="detail?.holdingStatus || '持有'"
      :warning-line="detail?.warningLine"
      :withdrawal-line="detail?.withdrawalLine"
      :danger-level="detail?.dangerLevel"
      @saved="loadDetail"
    />

  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, WarningFilled } from '@element-plus/icons-vue'
import { getHoldingDetail } from '@/api/holding'
import { formatMoney, formatPercent } from '@/utils/format'
import { useHoldingStore } from '@/stores/holding'
import StatCard from '@/views/dashboard/StatCard.vue'
import RiskConfigDialog from './RiskConfigDialog.vue'
import { StockAssessment } from '@/components/stock'
import { BaseCard, BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const detail = ref<any>(null)
const stockCode = route.params.stockCode as string
const stockName = ref('')
/** 当前轮次信息（含 roundNumber、openDate），用于过滤快照 */
const currentRound = ref<{ roundNumber: number; openDate: string } | null>(null)

/** 预警设置弹窗显隐 */
const riskDialogVisible = ref(false)

function statusTagLabel(dangerLevel?: string): string {
  if (dangerLevel === 'danger') return '危险⚠'
  if (dangerLevel === 'warning') return '注意'
  return '安全'
}

/** holdingStore */
const holdingStore = useHoldingStore()

/** 快照历史记录 */
const snapshotHistory = computed(() => holdingStore.snapshotHistory || [])
const snapshotHistoryLoading = computed(() => holdingStore.snapshotHistoryLoading)

/** 过滤出本轮（当前轮次开仓后）的快照记录
 * 注意：snapshotDate 是 YYYY-MM-DD 格式（本地日期），
 * openDate 是完整 ISO 时间戳，需要截取日期部分做字符串比较，
 * 避免时间部分导致同一天被过滤掉 */
const currentRoundSnapshots = computed(() => {
  const round = currentRound.value
  if (!round?.openDate) return snapshotHistory.value
  // 截取日期部分 "YYYY-MM-DD"，与 snapshotDate 做字符串比较
  const openDateStr = round.openDate.split('T')[0]
  return snapshotHistory.value.filter(s => s.snapshotDate >= openDateStr)
})

/** 快照历史表格列配置 */
const snapshotColumns: ColumnConfig[] = [
  { prop: 'snapshotDate', label: '快照日期', width: 110 },
  { prop: 'quantity', label: '持仓数量', width: 90, align: 'right', formatter: (row) => `${row.quantity} 股` },
  { prop: 'costPrice', label: '成本价', width: 100, align: 'right', formatter: (row) => `¥${Number(row.costPrice).toFixed(3)}` },
  { prop: 'latestPrice', label: '最新价', width: 100, align: 'right', formatter: (row) => `¥${Number(row.latestPrice).toFixed(3)}` },
  { prop: 'marketValue', label: '市值', width: 110, align: 'right', formatter: (row) => formatMoney(row.marketValue) },
  { prop: 'unrealizedPnl', label: '盈亏', width: 130, align: 'right' },
  { prop: 'assessedStatus', label: '持股状态', width: 85 },
]

/** 快照持股状态对应的 tag 类型 */
function snapshotStatusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | '' {
  switch (status) {
    case '稳定': return 'success'
    case '紧急': return 'warning'
    case '撤离': return 'danger'
    case '试探': return 'info'
    default: return ''
  }
}

/** 返回上一页 */
function goBack() { router.push({ name: 'Dashboard' }) }

/** 格式化日期 */
function formatDate(dateStr: string) {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** 加载持仓详情数据 */
async function loadDetail() {
  loading.value = true
  try {
    const res = await getHoldingDetail(stockCode)
    detail.value = res.data
    stockName.value = res.data.stockName || ''
    // 保存当前轮次信息用于过滤快照
    currentRound.value = res.data.currentRound || null
  } catch (error) {
    console.error('加载持仓详情失败:', error)
  } finally {
    loading.value = false
  }
}

/** StockAssessment 保存评估后的回调：重新加载详情 */
function handleAssessmentSaved() {
  loadDetail()
}

onMounted(() => {
  loadDetail()
  // 加载快照历史记录
  holdingStore.fetchSnapshotHistory(stockCode)
})
</script>

<style scoped>
.holding-detail { padding: 20px; }
.page-header { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; }
.page-title { font-size: 20px; font-weight: 600; margin: 0; }
.stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
.info-card { margin-bottom: 20px; }
.info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.info-item { display: flex; flex-direction: column; gap: 4px; }
.info-item .label { font-size: 13px; color: var(--text-secondary); }
.info-item .value { font-size: 15px; font-weight: 500; }

.up { color: var(--danger); }
.down { color: var(--success); }
</style>
