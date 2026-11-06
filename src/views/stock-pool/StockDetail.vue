<!--
 * StockDetail 股池详情页
 * 展示股票信息、编辑元数据、管理轮次记录
-->
<template>
  <div class="stock-detail">
    <!-- 顶部操作栏 -->
    <div class="page-header">
      <el-button @click="goBack" :icon="ArrowLeft">返回</el-button>
      <div class="page-title-group">
        <h2 class="page-title">{{ stockName }} ({{ stockCode }})</h2>
        <el-tag size="small" :type="holdingTagType" effect="plain">{{ holdingLabel }}</el-tag>
        <el-tag size="small" :type="watchTagType" effect="plain">{{ watchLabel }}</el-tag>
      </div>
      <div class="header-actions">
        <el-button v-if="!isEditing" type="primary" @click="enterEditMode">编辑</el-button>
        <template v-else>
          <el-button type="primary" @click="handleSaveAll" :loading="editSaving">保存</el-button>
          <el-button @click="cancelEdit">取消</el-button>
        </template>
      </div>
    </div>

    <div v-loading="loading">
      <!-- 合并的主面板 -->
      <div class="main-panel">
        <!-- 股票信息 -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('info')">
            <span class="section-title">股票信息</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.info" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.info" class="section-content">
            <div class="detail-grid">
              <div class="detail-item">
                <span class="label">股票代码</span>
                <span class="value">{{ item?.stockCode || '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">股票名称</span>
                <span class="value">{{ item?.stockName || '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">本轮次数</span>
                <span class="value">{{ (item?.version ?? 0) + 1 }}</span>
              </div>
              <div class="detail-item">
                <span class="label">持仓数量</span>
                <span class="value">{{ item?.quantity ?? '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">成本价</span>
                <span class="value">{{ formatPrice(item?.costPrice, stockCode) }}</span>
              </div>
              <div class="detail-item">
                <span class="label">最新价</span>
                <span class="value">{{ formatPrice(item?.latestPrice, stockCode) }}</span>
              </div>
              <div class="detail-item">
                <span class="label">市值</span>
                <span class="value">{{ formatMoney(item?.marketValue) }}</span>
              </div>
              <div class="detail-item">
                <span class="label">盈亏</span>
                <span class="value" :class="pnlClass">
                  {{ formatMoney(item?.unrealizedPnl) }}
                  <span v-if="item?.pnlRatio != null">({{ formatPercent(item.pnlRatio) }})</span>
                </span>
              </div>
              <div class="detail-item">
                <span class="label">最高盈利</span>
                <span class="value">{{ formatMoney(item?.highestProfit) }}</span>
              </div>
              <div class="detail-item">
                <span class="label">最高价</span>
                <span class="value">{{ formatPrice(item?.highestPrice, stockCode) }}</span>
              </div>
              <div class="detail-item">
                <span class="label">警戒价格</span>
                <span class="value">{{ item?.warningPrice ? formatPrice(item.warningPrice, stockCode) + '/股' : '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">撤离价格</span>
                <span class="value">{{ item?.withdrawalPrice ? formatPrice(item.withdrawalPrice, stockCode) + '/股' : '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">当前跌落</span>
                <span class="value down">{{ item?.currentDrawdown != null ? `${item.currentDrawdown}%` : '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">危险等级</span>
                <el-tag :type="dangerTagType" size="small">{{ dangerLabel }}</el-tag>
              </div>
              <div class="detail-item">
                <span class="label">股价趋势</span>
                <span class="value" :class="trendValueClass(item?.trendType)">
                  {{ item?.trendType && item.trendType !== '无' ? `${item.trendType} 第${item.trendDays}天` : '-' }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 编辑信息 -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('edit')">
            <span class="section-title">编辑信息</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.edit" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.edit" class="section-content">
            <!-- 查看模式 -->
            <div v-if="!isEditing" class="detail-grid">
              <div class="detail-item">
                <span class="label">警戒线(%)</span>
                <span class="value">{{ item?.warningLine ? `${item.warningLine}%` : '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">撤离线(%)</span>
                <span class="value">{{ item?.withdrawalLine ? `${item.withdrawalLine}%` : '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">持股状态</span>
                <span class="value">{{ item?.stockStatus || '持有' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">类型</span>
                <span class="value">{{ stockTypeLabel }}</span>
              </div>
              <div class="detail-item">
                <span class="label">板块</span>
                <span class="value">
                  <template v-if="sectorList.length">
                    <el-tag
                      v-for="name in sectorList"
                      :key="name"
                      size="small"
                      style="margin-right: 4px;"
                    >
                      {{ name }}
                    </el-tag>
                  </template>
                  <template v-else>-</template>
                </span>
              </div>
              <div class="detail-item">
                <span class="label">股票来源</span>
                <span class="value">{{ stockSourceLabel }}</span>
              </div>
              <div class="detail-item">
                <span class="label">备注</span>
                <span class="value">{{ item?.remark || item?.note || '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">网格交易</span>
                <span class="value">{{ gridTradingLabel }}</span>
              </div>
              <div class="detail-item">
                <span class="label">交易策略</span>
                <span class="value">{{ tradingStrategyLabel }}</span>
              </div>
              <div class="detail-item">
                <span class="label">股票锁定</span>
                <span class="value">{{ item?.stockLock ?? '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">金额锁定</span>
                <span class="value">{{ item?.amountLock ? formatMoney(item.amountLock) : '-' }}</span>
              </div>
              <!-- 条件交易：止盈止损 + 回落卖出/反弹买入 参数 -->
              <div class="detail-item">
                <span class="label">止盈止损</span>
                <span class="value">{{ stopProfitLossLabel }}</span>
              </div>
              <div class="detail-item">
                <span class="label">回落顶点</span>
                <span class="value">{{ item?.pullbackSellPeak ?? '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">累计回落</span>
                <span class="value">{{ item?.pullbackSellCumulative != null ? `${item.pullbackSellCumulative}%` : '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">反弹低点</span>
                <span class="value">{{ item?.bounceBuyLow ?? '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">累计反弹</span>
                <span class="value">{{ item?.bounceBuyCumulative != null ? `${item.bounceBuyCumulative}%` : '-' }}</span>
              </div>
            </div>
            <!-- 编辑模式 -->
            <BaseForm
              v-else
              ref="formRef"
              :fields="editFields"
              :model="editForm"
              :rules="editRules"
              label-width="100px"
              size="small"
            />
          </div>
        </div>

        <!-- 股票指标 -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('indicator')">
            <span class="section-title">股票指标</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.indicator" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.indicator" class="section-content">
            <!-- 查看模式 -->
            <div v-if="!isEditing" class="detail-grid">
              <div class="detail-item">
                <span class="label">DK状态</span>
                <span class="value">
                  <el-tag :type="dkStatusTagType" size="small">{{ dkStatusLabel }}</el-tag>
                </span>
              </div>
              <div class="detail-item">
                <span class="label">BOLL</span>
                <span class="value">
                  <el-tag :type="bollStatusTagType" size="small">{{ bollStatusLabel }}</el-tag>
                </span>
              </div>
            </div>
            <!-- 编辑模式 -->
            <BaseForm
              v-else
              :fields="indicatorFields"
              :model="indicatorForm"
              label-width="100px"
              size="small"
            />
            <!-- 股票评分面板：随指标与评估条件实时计算展示 -->
            <StockScorePanel :model="indicatorScoreModel" :conditions="assessmentConditions" />
          </div>
        </div>

        <!-- 图表：K线图 + 筹码峰 + 盈亏趋势（三个公共组件复用） -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('charts')">
            <span class="section-title">图表</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.charts" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.charts" class="section-content">
            <div class="chart-block">
              <StockPriceChart
                :stock-code="stockCode"
                :cost-price="item?.costPrice"
                :warning-price="item?.warningPrice"
                :withdrawal-price="item?.withdrawalPrice"
                :channel-stop-loss-range="item?.channelStopLossRange"
                :chart-display-days="30"
                :ma38-default="true"
              />
            </div>
            <ChipDistributionCard :stock-code="stockCode" :cost-price="item?.costPrice" :default-expanded="true" />
            <div class="chart-block">
              <ProfitDrawdownChart
                :snapshots="snapshotHistory"
                :cost-price="item?.costPrice"
                :quantity="item?.quantity"
                :warning-price="item?.warningPrice"
                :withdrawal-price="item?.withdrawalPrice"
                :is-profit="item?.isProfit"
                :chart-display-days="30"
                :start-date="snapshotRoundStartDate || ''"
              />
            </div>
          </div>
        </div>

        <!-- 轮次记录 -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('round')">
            <span class="section-title">轮次记录</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.round" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.round" class="section-content">
            <div style="margin-bottom: 8px;">
              <el-button size="small" type="primary" @click="addDialogVisible = true">+ 添加记录</el-button>
            </div>
            <el-table :data="roundRecords" stripe size="small" style="width: 100%; margin-bottom: 8px;" max-height="300">
              <el-table-column prop="roundNumber" label="轮次" width="80" align="center">
                <template #default="{ row }">
                  第{{ row.roundNumber }}轮
                </template>
              </el-table-column>
              <el-table-column prop="reason" label="原因" min-width="160">
                <template #default="{ row }">
                  <span v-if="!editingRecord || editingRecord.id !== row.id">{{ row.reason || '-' }}</span>
                  <el-input v-else v-model="editRoundForm.reason" size="small" placeholder="输入原因" />
                </template>
              </el-table-column>
              <el-table-column prop="note" label="备注" min-width="160">
                <template #default="{ row }">
                  <span v-if="!editingRecord || editingRecord.id !== row.id">{{ row.note || '-' }}</span>
                  <el-input v-else v-model="editRoundForm.note" size="small" placeholder="输入备注" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="140" align="center">
                <template #default="{ row }">
                  <template v-if="editingRecord?.id !== row.id">
                    <el-button size="small" type="primary" link @click="startEditRound(row)">编辑</el-button>
                    <el-button size="small" type="danger" link @click="handleDeleteRound(row)">删除</el-button>
                  </template>
                  <template v-else>
                    <el-button size="small" type="primary" link @click="confirmEditRound" :loading="roundSaving">保存</el-button>
                    <el-button size="small" link @click="cancelEditRound">取消</el-button>
                  </template>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </div>

        <!-- 股票评估：条件穿梭框 -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('assessment')">
            <span class="section-title">股票评估</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.assessment" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.assessment" class="section-content">
            <StockAssessment ref="assessmentRef" :stock-code="stockCode" :editable="isEditing" @change="assessmentConditions = $event" />
          </div>
        </div>

        <!-- AI 评估：展示该股已保存的 AI 测评（数据源与关注股票「查看」弹窗一致） -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('ai')">
            <span class="section-title">AI 评估</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.ai" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.ai" class="section-content">
            <AiStockAssessmentPanel
              v-if="viewAssessment"
              title="AI 评估"
              :stock="viewAssessment"
              :raw-json="viewRawJson"
            />
            <el-empty v-else description="暂无 AI 测评数据" :image-size="80">
              <el-button size="small" type="primary" @click="goEvaluate">去测评</el-button>
            </el-empty>
          </div>
        </div>

        <!-- 历史记录：交易轮次 + 复盘数据 -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('history')">
            <span class="section-title">历史记录</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.history" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.history" class="section-content">
            <TradeHistorySection :stock-code="stockCode" />
          </div>
        </div>
      </div>
    </div>

    <!-- 添加轮次记录弹窗 -->
    <AddRoundRecordDialog
      v-model="addDialogVisible"
      :stock-code="stockCode"
      :round-options="roundOptions"
      @success="handleRoundAdded"
    />

    <!-- 删除轮次记录确认弹窗 -->
    <ConfirmDialog
      v-model="deleteDialogVisible"
      title="确认删除"
      :message="deleteMessage"
      confirm-text="删除"
      @confirm="handleDeleteRoundConfirm"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'StockPoolDetail' })

import { ref, reactive, computed, watch, onMounted } from 'vue'
import { track } from '@/utils/track'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, ArrowUp, ArrowDown } from '@element-plus/icons-vue'
import { BaseCard, BaseForm, ConfirmDialog } from '@/components/base'
import { formatMoney, formatPercent, formatPrice } from '@/utils/format'
import { useStrategyConfig } from '@/composables/useStrategyConfig'
import { useStockIndicator } from '@/composables/useStockIndicator'
import { getCachedDictOptions } from '@/composables/useDataDict'
import type { StockPoolItem, StockRoundRecord, WatchlistItem } from '@/types'
import {
  getStockPoolByCode,
  updateStockPool,
  getRoundRecords,
  updateRoundRecord,
  deleteRoundRecord,
} from '@/api/stockPool'
import { getWatchlist } from '@/api/watchlist'
import { getStrategyDirection, type StockStrategyDirectionItem } from '@/api/stockEval'
import { mapToStockAiAssessment, type StockAiAssessmentStock } from '@/types/stockAi'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import AddRoundRecordDialog from './AddRoundRecordDialog.vue'
import TradeHistorySection from './TradeHistorySection.vue'
import { StockAssessment, StockScorePanel, StockPriceChart, ChipDistributionCard, ProfitDrawdownChart } from '@/components/stock'
import { useHoldingStore } from '@/stores/holding'
import { getGridTradingDictKey } from '@/utils/gridTradingDict'

const route = useRoute()
const router = useRouter()
const stockCode = route.query.stockCode as string
const securityType = computed(() => String(route.query.securityType || 'STOCK'))

/** 历史快照（盈亏趋势图数据源，与 holding-detail/复盘页同源复用 holdingStore） */
const holdingStore = useHoldingStore()
const snapshotHistory = computed(() => holdingStore.snapshotHistory || [])
const snapshotRoundStartDate = computed(() => holdingStore.snapshotRoundStartDate || '')
watch(
  () => stockCode,
  (code) => {
    if (code) holdingStore.fetchSnapshotHistory(code)
  },
  { immediate: true },
)

const loading = ref(true)
const item = ref<StockPoolItem | null>(null)
const stockName = ref('')

/** 关注列表中的该股记录（用于顶部「是否关注」状态与 AI 评估数据源） */
const watchEntry = ref<WatchlistItem | null>(null)

/** 该股各战法方向按 strategyKey 映射（来源 stock_strategy_direction 落库明细，供信号栏合并「方向」列） */
const stockDirMap = ref<Map<string, StockStrategyDirectionItem>>(new Map())

/** 编辑模式：false=查看模式（默认），true=编辑模式 */
const isEditing = ref(false)

/** 各模块展开/收起状态 */
const expandedSections = ref({
  info: true,
  edit: true,
  indicator: true,
  round: true,
  assessment: true,
  ai: true,
  history: true, // 历史记录默认展开（用户要求；TradeHistorySection 挂载即加载轮次数据）
  charts: true,   // 图表（K线/指标/38战法均线）默认展开
})

/** 切换模块展开/收起 */
function toggleSection(section: keyof typeof expandedSections.value) {
  expandedSections.value[section] = !expandedSections.value[section]
}

/** 股票评估组件 ref */
const assessmentRef = ref()

/** 当前股票的评估条件（符合/不符合列表，由 StockAssessment 的 change 事件驱动，供评分面板计算条件得分） */
const assessmentConditions = ref<{ met: string[]; unmatched: string[] }>({ met: [], unmatched: [] })

/* ========== 加载数据 ========== */

async function loadData() {
  loading.value = true
  try {
    const [poolRes, recordsRes, watchRes, dirRes] = await Promise.all([
      getStockPoolByCode(stockCode),
      getRoundRecords(stockCode),
      getWatchlist({ stockCode }),
      // 拉取各战法方向（落库明细，失败不阻塞主流程，best-effort）
      getStrategyDirection(stockCode).catch(() => null),
    ])
    item.value = poolRes.data
    stockName.value = poolRes.data.stockName || ''
    roundRecords.value = recordsRes.data || []
    // 取关注列表中该股的首条记录（供顶部「是否关注」状态与 AI 评估）
    watchEntry.value = (watchRes.data || []).find(w => w.stockCode === stockCode) || null
    // 战法方向按 strategyKey 建映射，供 viewAssessment 信号栏合并「方向」列
    stockDirMap.value = new Map(
      (dirRes?.data?.list || []).map(d => [String(d.strategyKey), d] as [string, StockStrategyDirectionItem]),
    )
    // 同步编辑表单
    await syncFromData(poolRes.data)
    // 根据证券类型设置网格交易字典键
    setGridTradingDictKey(securityType.value)
  } catch {
    ElMessage.error('加载数据失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
  // 记录「看了哪只股票的详情」：用于分析做决策时实际参考了哪些标的
  if (stockCode) track('stock_detail_view', { code: String(stockCode) })
})

/* ========== 股票信息展示 ========== */

const pnlClass = computed(() => {
  const pnl = item.value?.unrealizedPnl
  if (pnl == null) return ''
  return pnl >= 0 ? 'up' : 'down'
})

/* ========== 顶部状态标签（当前是否持有 / 是否关注） ========== */

/** 是否持有：股池持仓数量 > 0 视为持有中 */
const holdingLabel = computed(() => (Number(item.value?.quantity) > 0 ? '持有中' : '未持有'))
const holdingTagType = computed(() => (Number(item.value?.quantity) > 0 ? 'success' : 'info'))

/** 是否关注：关注列表中存在该股记录 */
const watchLabel = computed(() => (watchEntry.value ? '关注中' : '未关注'))
const watchTagType = computed(() => (watchEntry.value ? 'warning' : 'info'))

const dangerTagType = computed(() => {
  if (item.value?.dangerLevel === 'danger') return 'danger'
  if (item.value?.dangerLevel === 'warning') return 'warning'
  return 'success'
})

const dangerLabel = computed(() => {
  if (item.value?.dangerLevel === 'danger') return '危险'
  if (item.value?.dangerLevel === 'warning') return '注意'
  return '安全'
})

/** 股价趋势颜色：红涨绿跌，横盘灰色（复用现有 .up/.down 样式） */
function trendValueClass(trendType?: string) {
  if (trendType === '连涨') return 'up'       // 红
  if (trendType === '连跌') return 'down'     // 绿
  if (trendType === '横盘') return 'flat-text' // 灰
  return ''
}

/* ========== 查看模式字典标签 ========== */

/** 板块（多选）：逗号分隔串拆分为板块名数组，直接展示（不再查字典） */
const sectorList = computed(() => {
  const val = item.value?.industry
  return val ? String(val).split(',').map(s => s.trim()).filter(Boolean) : []
})

const stockSourceLabel = computed(() => {
  if (!item.value?.stockSource) return '-'
  const opts = getCachedDictOptions('stock_source')
  const found = opts.find(o => o.value === item.value!.stockSource)
  return found ? found.label : item.value!.stockSource
})

/** 股票类型标签（数据字典：stock_type，普通股票/主力股票） */
const stockTypeLabel = computed(() => {
  if (!item.value?.stockType) return '-'
  const opts = getCachedDictOptions('stock_type')
  const found = opts.find(o => o.value === item.value!.stockType)
  return found ? found.label : item.value!.stockType
})

const gridTradingLabel = computed(() => {
  if (!item.value?.gridTrading) return '-'
  const dictKey = getGridTradingDictKey(securityType.value)
  const opts = getCachedDictOptions(dictKey)
  const found = opts.find(o => o.value === item.value!.gridTrading)
  return found ? found.label : item.value!.gridTrading
})

const tradingStrategyLabel = computed(() => {
  if (!item.value?.tradingStrategy) return '-'
  const opts = getCachedDictOptions('trading_strategy')
  const found = opts.find(o => o.value === item.value!.tradingStrategy)
  return found ? found.label : item.value!.tradingStrategy
})

// 止盈止损状态标签：改以止损价 > 0 判定（止盈止损开关字段已废弃，每只股票必须有撤离条件）
const stopProfitLossLabel = computed(() => {
  const price = item.value?.stopLossPrice
  if (price != null && Number(price) > 0) return '已配置止损'
  return '-'
})

/* ========== 编辑表单（策略配置） ========== */

/** 策略配置组合式函数 */
const { form: editForm, fields: strategyFields, conditionFields, syncFromData, getSaveData, setupWatchers, setGridTradingDictKey } = useStrategyConfig()
setupWatchers()

/** 编辑表单字段：策略配置 + 条件交易 合并渲染 */
const editFields = computed(() => [...strategyFields, ...conditionFields])

/** 股票指标组合式函数（DK状态等指标字段，与策略配置解耦） */
const { form: indicatorForm, fields: indicatorFields, syncFromData: syncIndicatorFromData, getSaveData: getIndicatorSaveData } = useStockIndicator()

/** 评分面板数据源：查看模式取股池已保存值，编辑模式取实时表单（修改即刷新评分） */
const indicatorScoreModel = computed(() => {
  if (isEditing.value) return indicatorForm
  return {
    dkStatus: item.value?.dkStatus || '',
    bollStatus: item.value?.bollStatus || '',
    skdjStatus: item.value?.skdjStatus || '',
    macdStatus: item.value?.macdStatus || '',
  }
})

/** DK状态标签（D=红/K=绿/未设置=灰，遵循A股红涨绿跌惯例） */
const dkStatusLabel = computed(() => {
  const dk = item.value?.dkStatus
  if (dk === 'D') return 'D状态'
  if (dk === 'K') return 'K状态'
  return '未设置'
})

/** DK状态标签颜色（D=红/K=绿/未设置=灰） */
const dkStatusTagType = computed(() => {
  const dk = item.value?.dkStatus
  if (dk === 'D') return 'danger'
  if (dk === 'K') return 'success'
  return 'info'
})

/** BOLL指标标签（字典值直存中文，直接显示；未设置显示灰色「未设置」） */
const bollStatusLabel = computed(() => item.value?.bollStatus || '未设置')

/** BOLL指标标签颜色（未设置=灰，已设置=默认主色） */
const bollStatusTagType = computed(() => {
  return item.value?.bollStatus ? '' : 'info'
})

const formRef = ref()
const editSaving = ref(false)
const editRules = {}

/** 统一保存：同时保存编辑信息、股票指标和股票评估 */
async function handleSaveAll() {
  editSaving.value = true
  try {
    await updateStockPool(item.value!.id, { ...getSaveData(), ...getIndicatorSaveData() })
    // 同时保存股票评估
    if (assessmentRef.value?.saveAssessment) {
      await assessmentRef.value.saveAssessment()
    }
    ElMessage.success('全部保存成功')
    isEditing.value = false
    await loadData()
  } catch {
    ElMessage.error('保存失败')
  } finally {
    editSaving.value = false
  }
}

/** 进入编辑模式 */
async function enterEditMode() {
  if (item.value) await syncFromData(item.value)
  if (item.value) syncIndicatorFromData(item.value)
  isEditing.value = true
}

/** 取消编辑，切回查看模式 */
function cancelEdit() {
  isEditing.value = false
}

/* ========== 轮次记录 ========== */

const roundRecords = ref<StockRoundRecord[]>([])

// 添加轮次记录弹窗
const addDialogVisible = ref(false)

// 轮次下拉选项（取当前版本和已有记录中最大的轮次号）
const roundOptions = computed(() => {
  const currentVersion = item.value?.version ?? 0
  const maxRecordRound = Math.max(...roundRecords.value.map(r => r.roundNumber), 0)
  const max = Math.max(currentVersion, maxRecordRound)
  const options = []
  for (let i = 1; i <= Math.max(max, 1); i++) {
    options.push(i)
  }
  return options
})

/** 添加成功后刷新列表 */
async function handleRoundAdded() {
  const res = await getRoundRecords(stockCode)
  roundRecords.value = res.data || []
}

// 编辑轮次记录
const editingRecord = ref<StockRoundRecord | null>(null)
const editRoundForm = reactive({ reason: '', note: '' })
const roundSaving = ref(false)

function startEditRound(row: StockRoundRecord) {
  editingRecord.value = row
  editRoundForm.reason = row.reason || ''
  editRoundForm.note = row.note || ''
}

function cancelEditRound() {
  editingRecord.value = null
  editRoundForm.reason = ''
  editRoundForm.note = ''
}

async function confirmEditRound() {
  if (!editingRecord.value) return
  roundSaving.value = true
  try {
    await updateRoundRecord(editingRecord.value.id, {
      reason: editRoundForm.reason || undefined,
      note: editRoundForm.note || undefined,
    })
    ElMessage.success('更新成功')
    editingRecord.value = null
    const res = await getRoundRecords(stockCode)
    roundRecords.value = res.data || []
  } catch {
    ElMessage.error('更新失败')
  } finally {
    roundSaving.value = false
  }
}

/** 删除轮次记录 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<StockRoundRecord | null>(null)
const deleteMessage = ref('')

function handleDeleteRound(row: StockRoundRecord) {
  deleteTarget.value = row
  deleteMessage.value = `确定删除第${row.roundNumber}轮的记录吗？`
  deleteDialogVisible.value = true
}

async function handleDeleteRoundConfirm() {
  if (!deleteTarget.value) return
  try {
    await deleteRoundRecord(deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
    const res = await getRoundRecords(stockCode)
    roundRecords.value = res.data || []
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/* ========== AI 评估数据解析 ========== */

/** 从 aiRaw 文本中提取 JSON 对象 */
function extractJsonObject(text: string): Record<string, any> | null {
  const t = String(text || '').trim()
  if (!t) return null
  try {
    const direct = JSON.parse(t)
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) return direct
  } catch { /* continue */ }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence?.[1]) {
    try {
      const block = JSON.parse(fence[1].trim())
      if (block && typeof block === 'object' && !Array.isArray(block)) return block
    } catch { /* continue */ }
  }
  const first = t.indexOf('{')
  const last = t.lastIndexOf('}')
  if (first !== -1 && last > first) {
    try {
      const sliced = JSON.parse(t.slice(first, last + 1))
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) return sliced
    } catch { /* continue */ }
  }
  return null
}

/** AI 评估原始回复（关注列表 aiRaw，供面板下方折叠查看） */
const viewRawJson = computed(() => watchEntry.value?.aiRaw || '')

/** AI 评估结构化对象：从关注列表 aiRaw 提取映射；无结构化字段时不强制展示 */
const viewAssessment = computed<StockAiAssessmentStock | null>(() => {
  const w = watchEntry.value
  if (!w) return null
  const root = extractJsonObject(w.aiRaw || '')
  let stockRaw: Record<string, any> | null = null
  if (root) {
    if (Array.isArray(root.stocks) && root.stocks.length) {
      stockRaw = root.stocks.find((s: any) => String(s.code) === String(w.stockCode)) || root.stocks[0]
    } else if (root.code || root.name || root.suggest || root.assessment) {
      stockRaw = root
    }
  }
  const mapped = mapToStockAiAssessment(stockRaw, {
    stockCode: w.stockCode,
    stockName: w.stockName,
    aiAnalysis: w.aiSummary,
    aiSuggestion: w.note,
  })
  // 合并落库战法方向：aiRaw 内若无方向，用 stock_strategy_direction 明细回填，使信号栏「方向」列完整
  if (mapped && Array.isArray(mapped.strategyAnalysis)) {
    mapped.strategyAnalysis = mapped.strategyAnalysis.map((it) => {
      const dir = stockDirMap.value.get(String(it.dimension))
      return { ...it, direction: it.direction ?? dir?.direction ?? null }
    })
  }
  const hasBody = !!(
    mapped
    && (mapped.suggest || mapped.assessment || mapped.advice || mapped.roleViews
      || mapped.sectorAnalysis || mapped.trendAnalysis || mapped.mainForceAnalysis
      || mapped.volumeChange || mapped.priceStabilized)
  )
  return hasBody ? mapped : null
})

/** 跳转股票测评页，路由携带关键词自动触发分析 */
function goEvaluate() {
  router.push({ name: 'InvestmentStockEvaluate', query: { keyword: stockName.value } })
}

/* ========== 导航 ========== */

function goBack() {
  router.push({ name: 'StockPool' })
}
</script>

<style scoped>
.stock-detail { padding: 10px; }

/* 页面头部优化 */
.page-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: 2px solid var(--el-border-color-lighter);
}

.page-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.page-title {
  font-size: 24px;
  font-weight: 700;
  margin: 0;
  flex: 0 0 auto;
  color: var(--el-text-color-primary);
}

.header-actions { display: flex; gap: 8px; }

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

/* 图表区块间距（K线图/盈亏趋势图/筹码峰之间留白） */
.chart-block {
  margin-top: 8px;
}

.chart-block:first-child {
  margin-top: 0;
}

/* 详情网格：自适应布局 */
.detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 8px;
}

/* 详情项样式优化 */
.detail-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
  transition: background 0.2s ease;
}

.detail-item:hover {
  background: var(--el-fill-color);
}

.detail-item .label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-weight: 500;
}

.detail-item .value {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

/* 涨跌颜色 */
.up {
  color: var(--rise);
  font-weight: 600;
}

.down {
  color: var(--fall);
  font-weight: 600;
}

/* 横盘趋势灰色 */
.flat-text {
  color: var(--text-tertiary);
  font-weight: 600;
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
</style>
