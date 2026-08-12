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
      <!-- 合并的主面板 -->
      <div class="main-panel">
        <!-- 当前状况：关键指标 -->
        <div class="panel-section">
          <div class="section-header">
            <span class="section-title">当前状况</span>
            <el-button link type="primary" @click="toggleSection('status')">
              <el-icon><ArrowUp v-if="expandedSections.status" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.status" class="section-content">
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
                :value="formatDrawdown(detail?.highestProfit ?? 0, detail?.currentDrawdown ?? 0, detail?.pnlRatio ?? 0)"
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
          </div>
        </div>

        <!-- 持仓基础信息 -->
        <div class="panel-section">
          <div class="section-header">
            <span class="section-title">持仓信息</span>
            <el-button link type="primary" @click="toggleSection('holding')">
              <el-icon><ArrowUp v-if="expandedSections.holding" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.holding" class="section-content">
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
                <span class="value">{{ stockSourceLabel }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 风控评估：最新档位/警戒价格/撤离价格/股价趋势/盈亏趋势 -->
        <div class="panel-section">
          <div class="section-header">
            <span class="section-title">风控评估</span>
            <el-button link type="primary" @click="toggleSection('riskAssessment')">
              <el-icon><ArrowUp v-if="expandedSections.riskAssessment" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.riskAssessment" class="section-content">
            <!-- 指标网格：档位/警戒价格/撤离价格/股价趋势 -->
            <div class="info-grid">
              <div class="info-item grid-tier-item">
                <span class="label">档位</span>
                <div class="tier-rows">
                  <div class="tier-row">
                    <span class="tier-tag">推荐</span>
                    <span class="tier-value">{{ stockPoolData?.gridTier || '-' }}</span>
                  </div>
                  <div class="tier-row">
                    <span class="tier-tag">实际</span>
                    <span class="tier-value">{{ gridTradingLabel }}</span>
                  </div>
                </div>
              </div>
              <div class="info-item">
                <span class="label">警戒价格</span>
                <span class="value warning-price">
                  {{ stockPoolData?.warningPrice != null ? Number(stockPoolData.warningPrice).toFixed(3) : '-' }}
                </span>
              </div>
              <div class="info-item">
                <span class="label">撤离价格</span>
                <span class="value withdrawal-price">
                  {{ stockPoolData?.withdrawalPrice != null ? Number(stockPoolData.withdrawalPrice).toFixed(3) : '-' }}
                </span>
              </div>
              <div class="info-item">
                <span class="label">股价趋势</span>
                <span class="value" :class="trendClass">{{ trendText }}</span>
              </div>
            </div>

            <!-- K线图 + 盈亏趋势图（共享组件，与个人复盘页面共用） -->
            <HoldingTrendCharts
              :snapshots="snapshotHistory"
              :stock-code="stockCode"
              :cost-price="detail?.avgCostPrice"
              :quantity="detail?.holdingQuantity"
              :warning-price="stockPoolData?.warningPrice"
              :withdrawal-price="stockPoolData?.withdrawalPrice"
              :is-profit="stockPoolData?.isProfit"
              :chart-display-days="chartDisplayDays"
              :channel-buy-range="stockPoolData?.channelBuyRange"
              :channel-stop-loss-range="stockPoolData?.channelStopLossRange"
              :channel-position="stockPoolData?.channelPosition"
            />
          </div>
        </div>

        <!-- 最新个人复盘：笔记 + AI 分析/建议 -->
        <div
          class="panel-section"
          v-if="latestReviewHolding && (latestReviewHolding.personalNote || latestReviewHolding.aiAnalysis || latestReviewHolding.aiSuggestion)"
        >
          <div class="section-header">
            <div class="section-title-group">
              <span class="section-title">最新个人复盘</span>
              <span v-if="latestReviewHolding.reviewTime" class="section-subtitle">
                {{ formatDate(latestReviewHolding.reviewTime) }}
                <template v-if="latestReviewHolding.reviewTitle"> · {{ latestReviewHolding.reviewTitle }}</template>
              </span>
            </div>
            <el-button link type="primary" @click="toggleSection('latestReview')">
              <el-icon><ArrowUp v-if="expandedSections.latestReview" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.latestReview" class="section-content">
            <div v-if="latestReviewHolding.personalNote" class="personal-note-section">
              <div class="section-label"><el-icon><EditPen /></el-icon> 个人复盘笔记</div>
              <div class="note-view">{{ latestReviewHolding.personalNote }}</div>
            </div>
            <div
              v-if="latestReviewHolding.aiAnalysis || latestReviewHolding.aiSuggestion"
              class="ai-section"
            >
              <div v-if="latestReviewHolding.aiAnalysis" class="ai-analysis">
                <div class="section-label"><el-icon><DataAnalysis /></el-icon> AI分析</div>
                <div class="section-content-text">{{ latestReviewHolding.aiAnalysis }}</div>
              </div>
              <div v-if="latestReviewHolding.aiSuggestion" class="ai-suggestion">
                <div class="section-label"><el-icon><ChatDotRound /></el-icon> AI建议</div>
                <div class="section-content-text suggestion">{{ latestReviewHolding.aiSuggestion }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 股票评估：条件穿梭框 -->
        <div class="panel-section">
          <div class="section-header">
            <span class="section-title">股票评估</span>
            <el-button link type="primary" @click="toggleSection('assessment')">
              <el-icon><ArrowUp v-if="expandedSections.assessment" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.assessment" class="section-content">
            <StockAssessment :stock-code="stockCode" @saved="handleAssessmentSaved" />
          </div>
        </div>

        <!-- 上传记录（快照历史） -->
        <div class="panel-section">
          <div class="section-header">
            <span class="section-title">上传记录（本轮第 {{ currentRound?.roundNumber || '-' }} 轮）</span>
            <el-button link type="primary" @click="toggleSection('upload')">
              <el-icon><ArrowUp v-if="expandedSections.upload" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.upload" class="section-content">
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
          </div>
        </div>
      </div>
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
defineOptions({ name: 'HoldingDetail' })

import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, WarningFilled, ArrowUp, ArrowDown, EditPen, DataAnalysis, ChatDotRound } from '@element-plus/icons-vue'
import { getHoldingDetail } from '@/api/holding'
import { getStockPoolByCode } from '@/api/stockPool'
import { getDataDicts } from '@/api/dataDict'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'
import { getSysConfigByKey } from '@/api/sysConfig'
import { formatMoney, formatPercent } from '@/utils/format'
import { useHoldingStore } from '@/stores/holding'
import StatCard from '@/views/dashboard/StatCard.vue'
import RiskConfigDialog from './RiskConfigDialog.vue'
import { StockAssessment, HoldingTrendCharts } from '@/components/stock'
import { BaseCard, BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const detail = ref<any>(null)
const stockCode = route.query.stockCode as string
const stockName = ref('')
/** 当前轮次信息（含 roundNumber、openDate），用于过滤快照 */
const currentRound = ref<{ roundNumber: number; openDate: string } | null>(null)
/** 股池数据（实时风控指标来源：档位/警戒价格/撤离价格/趋势等） */
const stockPoolData = ref<any>(null)

/** 预警设置弹窗显隐 */
const riskDialogVisible = ref(false)

/** 图表显示天数（从常用配置加载，默认 30） */
const chartDisplayDays = ref(30)

/** 各模块展开/收起状态 */
const expandedSections = ref({
  status: true,
  holding: true,
  riskAssessment: true,
  latestReview: true,
  assessment: true,
  upload: true,
})

/** 该股最新一条个人复盘（笔记 + AI） */
const latestReviewHolding = computed(() => detail.value?.latestReviewHolding || null)

/** 切换模块展开/收起 */
function toggleSection(section: keyof typeof expandedSections.value) {
  expandedSections.value[section] = !expandedSections.value[section]
}

/** 股票来源数据字典（用于转义显示） */
const stockSourceOptions = ref<{ label: string; value: string }[]>([])

/** 股票来源转义：将字典值转为中文标签 */
const stockSourceLabel = computed(() => {
  if (!detail.value?.stockSource) return '-'
  const found = stockSourceOptions.value.find(o => o.value === detail.value.stockSource)
  return found ? found.label : detail.value.stockSource
})

/** 实际档位标签（将 gridTrading 值转义为字典 label） */
const gridTradingLabel = computed(() => {
  const v = stockPoolData.value?.gridTrading
  if (!v) return '-'
  const opts = getCachedDictOptions('grid_trading')
  const found = opts.find(o => o.value === v)
  return found ? found.label : v
})

/** 股价趋势文案（"连涨 第3天" / "无"） */
const trendText = computed(() => {
  const t = stockPoolData.value?.trendType
  if (!t || t === '无') return '无'
  return `${t} 第${stockPoolData.value?.trendDays}天`
})

/** 趋势颜色 class（红涨绿跌灰横盘，A 股惯例） */
const trendClass = computed(() => {
  const t = stockPoolData.value?.trendType
  if (t === '连涨') return 'trend-profit'
  if (t === '连跌') return 'trend-loss'
  if (t === '横盘') return 'trend-flat'
  return ''
})

function statusTagLabel(dangerLevel?: string): string {
  if (dangerLevel === 'danger') return '危险⚠'
  if (dangerLevel === 'warning') return '注意'
  return '安全'
}

/** 格式化回跌率显示
 * 当有最高盈利记录时：currentDrawdown 为正数（回撤幅度），取负显示
 * 当从未盈利且亏损时：currentDrawdown = pnlRatio（已为负数），直接显示
 * 当从未盈利且未亏损时：显示 0 */
function formatDrawdown(highestProfit: number, drawdown: number, pnlRatio: number): string {
  if (highestProfit > 0) {
    // 有最高盈利记录 → currentDrawdown 为回撤幅度正数 → 取负显示
    return formatPercent(-Math.abs(drawdown))
  }
  // 从未盈利 → currentDrawdown = pnlRatio
  if (pnlRatio < 0) {
    return formatPercent(pnlRatio) // 已为负，直接显示
  }
  return formatPercent(0) // 未亏损，显示 0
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

/** 加载股池数据（实时档位/警戒价格/撤离价格/趋势等） */
async function loadStockPoolData() {
  try {
    const res = await getStockPoolByCode(stockCode)
    stockPoolData.value = res.data || null
  } catch {
    stockPoolData.value = null
  }
}

/** StockAssessment 保存评估后的回调：重新加载详情 */
function handleAssessmentSaved() {
  loadDetail()
}

onMounted(async () => {
  loadDetail()
  // 加载快照历史记录
  holdingStore.fetchSnapshotHistory(stockCode)
  // 加载股池数据（实时档位/警戒价格/撤离价格/趋势等）
  loadStockPoolData()
  // 预加载 grid_trading 字典（用于实际档位 label 转义）
  loadDictOptions('grid_trading')
  // 加载图表显示天数配置（常用配置统一控制）
  try {
    const res = await getSysConfigByKey('chart_display_days')
    const val = Number(res.data?.configValue)
    if (val > 0) chartDisplayDays.value = val
  } catch { /* 加载失败使用默认值 30 */ }
  // 加载股票来源数据字典
  try {
    const res = await getDataDicts('stock_source')
    stockSourceOptions.value = (res.data || [])
      .filter((item: any) => item.dictLabel)
      .map((item: any) => ({ label: item.dictLabel, value: item.dictValue }))
  } catch {
    stockSourceOptions.value = []
  }
})
</script>

<style scoped>
.holding-detail { padding: 20px; }

/* 页面头部优化 */
.page-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 28px;
  padding-bottom: 20px;
  border-bottom: 2px solid var(--el-border-color-lighter);
}

.page-title {
  font-size: 24px;
  font-weight: 700;
  margin: 0;
  flex: 1;
  color: var(--el-text-color-primary);
}

/* 合并的主面板 */
.main-panel {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
}

/* 面板分区 */
.panel-section {
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.panel-section:last-child {
  border-bottom: none;
}

/* 分区头部 */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background: #fff;
  cursor: pointer;
  transition: background 0.2s ease;
}

.section-header:hover {
  background: #fafafa;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* 分区内容 */
.section-content {
  padding: 20px;
}

/* 网格布局优化：5列等分布局 */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 16px;
}

/* 响应式断点 */
@media (max-width: 1200px) {
  .stats-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (max-width: 768px) {
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

/* 持仓信息网格：自适应布局 */
.info-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
}

/* 信息项样式优化 */
.info-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
  transition: background 0.2s ease;
}

.info-item:hover {
  background: var(--el-fill-color);
}

.info-item .label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-weight: 500;
}

.info-item .value {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* 表格样式优化 */
:deep(.el-table) {
  border-radius: 8px;
  overflow: hidden;
}

:deep(.el-table th) {
  background: var(--el-fill-color-light);
  font-weight: 600;
  font-size: 13px;
}

:deep(.el-table td) {
  font-size: 13px;
}

/* 涨跌颜色优化 */
.up {
  color: #f56c6c;
  font-weight: 600;
}

.down {
  color: #67c23a;
  font-weight: 600;
}

/* ===== 风控评估分区样式 ===== */

/* 档位双行卡片 */
.grid-tier-item .tier-rows {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.grid-tier-item .tier-row {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  line-height: 1.4;
}

.grid-tier-item .tier-tag {
  display: inline-block;
  padding: 0 4px;
  font-size: 11px;
  color: var(--el-color-info);
  background-color: var(--el-color-info-light-9);
  border-radius: 2px;
  flex-shrink: 0;
}

.grid-tier-item .tier-value {
  font-weight: 500;
}

/* 警戒/撤离/趋势颜色（红涨绿跌灰横盘，A 股惯例） */
.value.warning-price { color: #E6A23C; }
.value.withdrawal-price { color: #F56C6C; }
.value.trend-profit { color: #F56C6C; }
.value.trend-loss { color: #67C23A; }
.value.trend-flat { color: #909399; }

/* ===== 最新个人复盘 ===== */
.section-title-group {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex: 1;
  min-width: 0;
}

.section-subtitle {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.personal-note-section {
  margin-bottom: 12px;
  padding: 12px;
  background: #fef9e7;
  border-radius: 6px;
}

.personal-note-section .section-label {
  font-size: 13px;
  font-weight: 500;
  color: #e6a23c;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.note-view {
  font-size: 13px;
  color: var(--el-text-color-primary);
  line-height: 1.6;
  white-space: pre-wrap;
}

.ai-section {
  background: #f0f9ff;
  border-radius: 6px;
  padding: 12px;
}

.ai-analysis,
.ai-suggestion {
  margin-bottom: 10px;
}

.ai-analysis:last-child,
.ai-suggestion:last-child {
  margin-bottom: 0;
}

.ai-section .section-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-color-primary);
  margin-bottom: 6px;
}

.section-content-text {
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 1.6;
}

.section-content-text.suggestion {
  color: var(--el-color-primary);
}
</style>
