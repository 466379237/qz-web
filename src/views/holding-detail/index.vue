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
      <el-button type="primary" @click="openDoT">做T</el-button>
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
                :value="`第 ${detail?.currentRound?.roundNumber || '-'} 轮`"
                :change="`历史盈亏 ${formatMoney(detail?.clearedPnl || 0)}`"
                :change-type="(detail?.clearedPnl || 0) >= 0 ? 'up' : 'down'"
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
                <span class="value">¥{{ formatPrice(detail?.avgCostPrice || 0, stockCode) }}</span>
              </div>
              <div class="info-item">
                <span class="label">现价</span>
                <span class="value">¥{{ formatPrice(detail?.latestPrice || 0, stockCode) }}</span>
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
                  {{ stockPoolData?.warningPrice != null ? formatPrice(stockPoolData.warningPrice, stockCode) : '-' }}
                </span>
              </div>
              <div class="info-item">
                <span class="label">撤离价格</span>
                <span class="value withdrawal-price">
                  {{ stockPoolData?.withdrawalPrice != null ? formatPrice(stockPoolData.withdrawalPrice, stockCode) : '-' }}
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
              :start-date="detail?.currentRound?.openDate ? detail.currentRound.openDate.split('T')[0] : ''"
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

        <!-- 上传记录（快照历史）：按轮次分组，可展开查看每轮操作记录 -->
        <div class="panel-section">
          <div class="section-header">
            <span class="section-title">上传记录（共 {{ roundGroups.length || '-' }} 轮）</span>
            <el-button link type="primary" @click="toggleSection('upload')">
              <el-icon><ArrowUp v-if="expandedSections.upload" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.upload" class="section-content">
            <!-- 轮次列表：第1轮/第2轮...，点击展开显示轮内操作记录（快照） -->
            <div v-if="roundGroups.length" class="round-list">
              <div v-for="round in roundGroups" :key="round.roundNumber" class="round-item">
                <!-- 轮次头部：点击展开/收起 -->
                <div class="round-header" @click="toggleRound(round.roundNumber)">
                  <el-icon class="round-arrow" :class="{ expanded: isRoundExpanded(round.roundNumber) }">
                    <ArrowDown />
                  </el-icon>
                  <span class="round-title">第 {{ round.roundNumber }} 轮</span>
                  <span class="round-range">{{ roundDateRange(round) }}</span>
                  <span class="round-meta">{{ round.records.length }} 条记录</span>
                </div>
                <!-- 轮内操作记录表格 -->
                <div v-show="isRoundExpanded(round.roundNumber)" class="round-body">
                  <BaseTable
                    :columns="snapshotColumns"
                    :data="round.records"
                    :loading="snapshotHistoryLoading"
                    stripe
                    :show-pagination="false"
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
            <el-empty v-else :image-size="60" description="暂无快照记录" />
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

    <!-- 日内做T 抽屉（详情页头入口；支持 ?openDoT=1 自动打开、openDoTDirection 预选方向） -->
    <DoTPanelDrawer
      v-model="dotVisible"
      :stock-code="stockCode"
      :stock-name="stockName"
      :default-direction="dotDirection"
    />

  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'HoldingDetail' })

import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, WarningFilled, ArrowUp, ArrowDown, EditPen, DataAnalysis, ChatDotRound } from '@element-plus/icons-vue'
import { getHoldingDetail } from '@/api/holding'
import { getStockPoolByCode } from '@/api/stockPool'
import { getDataDicts } from '@/api/dataDict'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'
import { getSysConfigByKey } from '@/api/sysConfig'
import { formatMoney, formatPercent, formatPrice } from '@/utils/format'
import { useHoldingStore } from '@/stores/holding'
import StatCard from '@/views/dashboard/StatCard.vue'
import RiskConfigDialog from './RiskConfigDialog.vue'
import { StockAssessment, HoldingTrendCharts } from '@/components/stock'
import { BaseCard, BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import DoTPanelDrawer from '@/components/do-t/DoTPanelDrawer.vue'
import type { DoTDirection } from '@/types'

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const detail = ref<any>(null)
const stockCode = route.query.stockCode as string
const stockName = ref('')
/** 股池数据（实时风控指标来源：档位/警戒价格/撤离价格/趋势等） */
const stockPoolData = ref<any>(null)

/** 预警设置弹窗显隐 */
const riskDialogVisible = ref(false)

/** 日内做T 抽屉：方向可由 URL 预选（默认反T，先卖后买） */
const dotVisible = ref(false)
const dotDirection = ref<DoTDirection>(
  route.query.openDoTDirection === 'BUY_FIRST' ? 'BUY_FIRST' : 'SELL_FIRST',
)

function openDoT() {
  dotVisible.value = true
}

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

/**
 * 将快照历史按「轮次」分组（清仓边界 = quantity 为 0 的快照）
 * 规则：
 *  1. 按上传顺序（id 升序）排列：0 股清仓记录一定排在后续重新买入之前
 *  2. quantity=0 视为轮次边界：该条 0 股记录并入当前轮尾部（标记清仓日）并结束该轮
 *  3. 轮次编号以后端权威轮次（detail.roundCount）为最新轮，往前依次递减
 */
const roundGroups = computed(() => {
  const list = snapshotHistory.value
  if (!list.length) return []
  // 按 id 升序（上传顺序），避免快照日期被指定为过去日期时边界错乱
  const asc = [...list].sort((a, b) => ((a as any).id ?? 0) - ((b as any).id ?? 0))
  const groups: { roundNumber: number; startDate: string; endDate: string | null; records: any[] }[] = []
  let current: (typeof groups)[number] | null = null
  for (const s of asc) {
    if (s.quantity <= 0) {
      // 清仓边界：并入当前轮尾部并结束该轮
      if (current) {
        current.records.push(s)
        current.endDate = s.snapshotDate
        current = null
      }
      continue
    }
    if (!current) {
      // 开新轮
      current = { roundNumber: 0, startDate: s.snapshotDate, endDate: null, records: [] }
      groups.push(current)
    }
    current.records.push(s)
  }
  // 最新轮排在最前展示
  groups.reverse()
  // 轮内记录按时间倒序：最近的快照排在最上面
  groups.forEach((g) => { g.records.reverse() })
  // 轮次编号：最新轮 = 总轮次（后端权威），往前依次递减
  const total = detail.value?.roundCount ?? groups.length
  groups.forEach((g, i) => { g.roundNumber = total - i })
  return groups
})

/** 已展开的轮次号列表（默认只展开最新一轮） */
const expandedRounds = ref<number[]>([])

/** 判断某轮是否展开 */
function isRoundExpanded(roundNumber: number): boolean {
  return expandedRounds.value.includes(roundNumber)
}

/** 切换某轮展开/收起 */
function toggleRound(roundNumber: number) {
  const idx = expandedRounds.value.indexOf(roundNumber)
  if (idx >= 0) expandedRounds.value.splice(idx, 1)
  else expandedRounds.value.push(roundNumber)
}

/** 轮次时间范围展示：起始日 ~ 结束日（未结束显示「至今」） */
function roundDateRange(round: { startDate: string; endDate: string | null }): string {
  const start = round.startDate || '-'
  const end = round.endDate || '至今'
  return `${start} ~ ${end}`
}

// 快照加载完成后，默认展开最新一轮（仅初始化一次，避免覆盖用户手动展开状态）
let roundsInitialized = false
watch(roundGroups, (groups) => {
  if (roundsInitialized) return
  if (groups.length) {
    roundsInitialized = true
    expandedRounds.value = [groups[0].roundNumber]
  }
})

/** 快照历史表格列配置 */
const snapshotColumns: ColumnConfig[] = [
  { prop: 'snapshotDate', label: '快照日期', width: 110 },
  { prop: 'quantity', label: '持仓数量', width: 90, align: 'right', formatter: (row) => `${row.quantity} 股` },
  { prop: 'costPrice', label: '成本价', width: 100, align: 'right', formatter: (row) => `¥${formatPrice(row.costPrice, stockCode)}` },
  { prop: 'latestPrice', label: '最新价', width: 100, align: 'right', formatter: (row) => `¥${formatPrice(row.latestPrice, stockCode)}` },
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
  // ?openDoT=1：从外部直达时自动打开做T 抽屉（方向由 openDoTDirection 预选）
  if (route.query.openDoT === '1') dotVisible.value = true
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
.holding-detail { padding: 10px; }

/* 页面头部优化 */
.page-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  padding-bottom: 10px;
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
  padding: 6px 10px;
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
  padding: 10px;
}

/* 网格布局优化：5列等分布局 */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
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
  gap: 8px;
}

/* 信息项样式优化 */
.info-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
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
  color: var(--rise);
  font-weight: 600;
}

.down {
  color: var(--fall);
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
.value.warning-price { color: var(--warning); }
.value.withdrawal-price { color: var(--rise); }
.value.trend-profit { color: var(--rise); }
.value.trend-loss { color: var(--success); }
.value.trend-flat { color: var(--text-tertiary); }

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
  margin-bottom: 6px;
  padding: 6px;
  background: #fef9e7;
  border-radius: 6px;
}

.personal-note-section .section-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--warning);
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
  padding: 6px;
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

/* ===== 上传记录：轮次分组列表 ===== */
.round-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.round-item {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
  background: #fff;
}

.round-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 7px;
  cursor: pointer;
  background: var(--el-fill-color-light);
  transition: background 0.2s ease;
}

.round-header:hover {
  background: var(--el-fill-color);
}

.round-arrow {
  color: var(--el-text-color-secondary);
  transition: transform 0.2s ease;
  flex-shrink: 0;
}

.round-arrow.expanded {
  transform: rotate(180deg);
}

.round-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.round-range {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.round-meta {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.round-body {
  padding: 6px;
}
</style>
