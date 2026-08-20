<!--
 * StockDetail 股池详情页
 * 展示股票信息、编辑元数据、管理轮次记录
-->
<template>
  <div class="stock-detail">
    <!-- 顶部操作栏 -->
    <div class="page-header">
      <el-button @click="goBack" :icon="ArrowLeft">返回</el-button>
      <h2 class="page-title">{{ stockName }} ({{ stockCode }})</h2>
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
                <span class="value">{{ formatMoney(item?.costPrice) }}</span>
              </div>
              <div class="detail-item">
                <span class="label">最新价</span>
                <span class="value">{{ formatMoney(item?.latestPrice) }}</span>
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
                <span class="value">{{ formatMoney(item?.highestPrice) }}</span>
              </div>
              <div class="detail-item">
                <span class="label">警戒价格</span>
                <span class="value">{{ item?.warningPrice ? formatMoney(item.warningPrice) + '/股' : '-' }}</span>
              </div>
              <div class="detail-item">
                <span class="label">撤离价格</span>
                <span class="value">{{ item?.withdrawalPrice ? formatMoney(item.withdrawalPrice) + '/股' : '-' }}</span>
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
                <span class="label">行业</span>
                <span class="value">
                  <template v-if="industryList.length">
                    <el-tag
                      v-for="code in industryList"
                      :key="code"
                      size="small"
                      style="margin-right: 4px;"
                    >
                      {{ industryLabel(code) }}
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

        <!-- 轮次记录 -->
        <div class="panel-section">
          <div class="section-header" @click="toggleSection('round')">
            <span class="section-title">轮次记录</span>
            <el-button link type="primary" @click.stop>
              <el-icon><ArrowUp v-if="expandedSections.round" /><ArrowDown v-else /></el-icon>
            </el-button>
          </div>
          <div v-show="expandedSections.round" class="section-content">
            <div style="margin-bottom: 16px;">
              <el-button size="small" type="primary" @click="addDialogVisible = true">+ 添加记录</el-button>
            </div>
            <el-table :data="roundRecords" stripe size="small" style="width: 100%; margin-bottom: 16px;" max-height="300">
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

import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, ArrowUp, ArrowDown } from '@element-plus/icons-vue'
import { BaseCard, BaseForm, ConfirmDialog } from '@/components/base'
import { formatMoney, formatPercent } from '@/utils/format'
import { useStrategyConfig } from '@/composables/useStrategyConfig'
import { useStockIndicator } from '@/composables/useStockIndicator'
import { getCachedDictOptions, useDictOptions } from '@/composables/useDataDict'
import type { StockPoolItem, StockRoundRecord } from '@/types'
import {
  getStockPoolByCode,
  updateStockPool,
  getRoundRecords,
  updateRoundRecord,
  deleteRoundRecord,
} from '@/api/stockPool'
import AddRoundRecordDialog from './AddRoundRecordDialog.vue'
import TradeHistorySection from './TradeHistorySection.vue'
import { StockAssessment, StockScorePanel } from '@/components/stock'
import { getGridTradingDictKey } from '@/utils/gridTradingDict'

const route = useRoute()
const router = useRouter()
const stockCode = route.query.stockCode as string
const securityType = computed(() => route.query.securityType || 'STOCK')

const loading = ref(true)
const item = ref<StockPoolItem | null>(null)
const stockName = ref('')

/** 编辑模式：false=查看模式（默认），true=编辑模式 */
const isEditing = ref(false)

/** 各模块展开/收起状态 */
const expandedSections = ref({
  info: true,
  edit: true,
  indicator: true,
  round: true,
  assessment: true,
  history: false, // 历史记录默认收起，避免初始加载请求轮次数据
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
    const [poolRes, recordsRes] = await Promise.all([
      getStockPoolByCode(stockCode),
      getRoundRecords(stockCode),
    ])
    item.value = poolRes.data
    stockName.value = poolRes.data.stockName || ''
    roundRecords.value = recordsRes.data || []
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

onMounted(loadData)

/* ========== 股票信息展示 ========== */

const pnlClass = computed(() => {
  const pnl = item.value?.unrealizedPnl
  if (pnl == null) return ''
  return pnl >= 0 ? 'up' : 'down'
})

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

/** 行业（多选）：逗号分隔串拆分为字典值数组 */
const industryList = computed(() => {
  const val = item.value?.industry
  return val ? String(val).split(',').map(s => s.trim()).filter(Boolean) : []
})

/** 行业字典选项（挂载时自动加载，保证标签响应式回显） */
const { options: industryOptions } = useDictOptions('industry')

/** 行业：字典值 → 字典标签（未匹配时显示原值） */
function industryLabel(code: string): string {
  const found = industryOptions.value.find(o => o.value === code)
  return found ? found.label : code
}

const stockSourceLabel = computed(() => {
  if (!item.value?.stockSource) return '-'
  const opts = getCachedDictOptions('stock_source')
  const found = opts.find(o => o.value === item.value!.stockSource)
  return found ? found.label : item.value!.stockSource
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

/** 止盈止损标签：字典值 ON→开启 / OFF→关闭，未设置显示 - */
const stopProfitLossLabel = computed(() => {
  const val = item.value?.stopProfitLoss
  if (!val) return '-'
  if (val === 'ON') return '开启'
  if (val === 'OFF') return '关闭'
  return val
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

/* ========== 导航 ========== */

function goBack() {
  router.push({ name: 'StockPool' })
}
</script>

<style scoped>
.stock-detail { padding: 20px; }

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

/* 详情网格：自适应布局 */
.detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
}

/* 详情项样式优化 */
.detail-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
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
  color: #f56c6c;
  font-weight: 600;
}

.down {
  color: #67c23a;
  font-weight: 600;
}

/* 横盘趋势灰色 */
.flat-text {
  color: #909399;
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
