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

      <!-- 本轮原因和备注 -->
      <BaseCard title="本轮原因和备注" body-padding="20px" class="info-card">
        <el-table
          v-if="currentRoundRecords.length > 0"
          :data="currentRoundRecords" stripe size="small" style="width: 100%;" max-height="250"
        >
          <el-table-column prop="roundNumber" label="轮次" width="70" align="center" />
          <el-table-column prop="reason" label="原因" min-width="180" />
          <el-table-column prop="note" label="备注" min-width="180" />
          <el-table-column prop="createdAt" label="记录时间" width="160" :formatter="(row) => formatDate(row.createdAt)" />
        </el-table>
        <el-empty v-else description="暂无本轮记录" :image-size="60" />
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

   
      <!-- 股票评估 -->
      <BaseCard title="股票评估" class="info-card">
        <template #header>
          <el-button size="small" type="primary" @click="handleSaveAssessment" :loading="assessmentSaving">
            保存评估
          </el-button>
        </template>
        <div v-loading="assessmentLoading" class="assessment-layout">
          <!-- AI 评估 -->
          <div class="assessment-section">
            <h4 class="assessment-title">AI 评估</h4>
            <div class="assessment-row">
              <span class="assessment-label">评分</span>
              <el-input-number
                v-model="aiForm.score"
                :min="1"
                :max="10"
                :precision="1"
                :step="0.5"
                size="small"
                style="width: 130px;"
                disabled
              />
            </div>
            <div class="assessment-row">
              <span class="assessment-label">建议</span>
              <el-select v-model="aiForm.suggestion" placeholder="选择建议" size="small" style="width: 130px;" disabled>
                <el-option label="持有" value="持有" />
                <el-option label="加仓" value="加仓" />
                <el-option label="减仓" value="减仓" />
                <el-option label="观望" value="观望" />
              </el-select>
            </div>
            <div class="assessment-row">
              <span class="assessment-label">理由</span>
              <el-input
                v-model="aiForm.reason"
                type="textarea"
                :rows="3"
                size="small"
                style="flex: 1;"
                disabled
              />
            </div>
          </div>
          <!-- 个人评估 -->
          <div class="assessment-section">
            <h4 class="assessment-title">个人评估</h4>
            <div class="assessment-row">
              <span class="assessment-label">评分</span>
              <el-input-number
                v-model="personalForm.score"
                :min="1"
                :max="10"
                :precision="1"
                :step="0.5"
                size="small"
                style="width: 130px;"
                :disabled="isReadonly"
              />
            </div>
            <div class="assessment-row">
              <span class="assessment-label">建议</span>
              <el-select v-model="personalForm.suggestion" placeholder="选择建议" size="small" style="width: 130px;" :disabled="isReadonly">
                <el-option label="持有" value="持有" />
                <el-option label="加仓" value="加仓" />
                <el-option label="减仓" value="减仓" />
                <el-option label="观望" value="观望" />
              </el-select>
            </div>
            <div class="assessment-row">
              <span class="assessment-label">理由</span>
              <el-input
                v-model="personalForm.reason"
                type="textarea"
                :rows="3"
                size="small"
                style="flex: 1;"
                :disabled="isReadonly"
              />
            </div>
          </div>
          <!-- 加权平均结果 -->
          <div class="assessment-result">
            <span>加权平均：AI(60%) + 个人(40%) = </span>
            <strong>{{ computedWeighted }}</strong>
            <span> 分 → </span>
            <el-tag :type="computedStatusTag" size="small">
              {{ computedStatus }}
            </el-tag>
          </div>
        </div>
      </BaseCard>

      <!-- 上传记录（快照历史） -->
      <BaseCard title="上传记录" body-padding="20px" class="info-card">
        <BaseTable
          :columns="snapshotColumns"
          :data="snapshotHistory"
          :loading="snapshotHistoryLoading"
          stripe
          :total="snapshotHistory.length"
          :page="1"
          :page-size="snapshotHistory.length"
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
import { ref, computed, onMounted, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, WarningFilled } from '@element-plus/icons-vue'
import { getHoldingDetail, saveAssessment, getAssessment } from '@/api/holding'
import { formatMoney, formatPercent } from '@/utils/format'
import { useHoldingStore } from '@/stores/holding'
import StatCard from '@/views/dashboard/StatCard.vue'
import RiskConfigDialog from './RiskConfigDialog.vue'
import { BaseCard, BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const detail = ref<any>(null)
const stockCode = route.params.stockCode as string
const stockName = ref('')
/** 当前轮次原因和备注记录（从后端加载详情时一并返回） */
const currentRoundRecords = ref<any[]>([])

/** 预警设置弹窗显隐 */
const riskDialogVisible = ref(false)

/** 评估相关 */
const assessmentLoading = ref(false)
const assessmentSaving = ref(false)
const isReadonly = ref(false) // 当天已有评估则只读

/** AI 评估表单 */
const aiForm = reactive({ score: undefined as number | undefined, suggestion: '', reason: '' })
/** 个人评估表单 */
const personalForm = reactive({ score: undefined as number | undefined, suggestion: '', reason: '' })

/** 加权平均分（前端实时计算） */
const computedWeighted = computed(() => {
  const ai = aiForm.score ?? 0
  const personal = personalForm.score ?? 0
  if (ai === 0 && personal === 0) return '-'
  return Math.round((ai * 0.6 + personal * 0.4) * 10) / 10
})

/** 映射状态 */
function scoreToStatus(score: number): string {
  if (score >= 9) return '持有'
  if (score >= 7) return '稳定'
  if (score >= 5) return '试探'
  if (score >= 3) return '紧急'
  return '撤离'
}

const computedStatus = computed(() => {
  const w = computedWeighted.value
  if (w === '-') return '未评估'
  return scoreToStatus(w as number)
})

const computedStatusTag = computed(() => {
  switch (computedStatus.value) {
    case '稳定': return 'success'
    case '紧急': return 'warning'
    case '撤离': return 'danger'
    case '试探': return 'info'
    default: return ''
  }
})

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

/* ========== 评估操作 ========== */

/** 保存评估 */
async function handleSaveAssessment() {
  assessmentSaving.value = true
  try {
    await saveAssessment({
      stockCode,
      aiScore: aiForm.score,
      aiSuggestion: aiForm.suggestion,
      aiReason: aiForm.reason,
      personalScore: personalForm.score,
      personalSuggestion: personalForm.suggestion,
      personalReason: personalForm.reason,
    })
    ElMessage.success('评估保存成功')
    isReadonly.value = true
    await Promise.all([loadAssessment(), loadDetail()])
  } catch {
    ElMessage.error('保存评估失败')
  } finally {
    assessmentSaving.value = false
  }
}

/** 加载评估数据 — 总是回显最新数据，仅当天已评估时设为只读 */
async function loadAssessment() {
  assessmentLoading.value = true
  try {
    const res = await getAssessment(stockCode)
    const data = res.data
    console.log('评估 API 返回数据:', data)

    // 有评估就回显，无评估则清空
    if (data.hasAssessment) {
      aiForm.score = data.aiScore
      aiForm.suggestion = data.aiSuggestion || ''
      aiForm.reason = data.aiReason || ''
      personalForm.score = data.personalScore
      personalForm.suggestion = data.personalSuggestion || ''
      personalForm.reason = data.personalReason || ''
    } else {
      aiForm.score = undefined
      aiForm.suggestion = ''
      aiForm.reason = ''
      personalForm.score = undefined
      personalForm.suggestion = ''
      personalForm.reason = ''
    }

    // 只有当天已评估才设为只读（不允许覆盖当天已保存的评估）
    isReadonly.value = data.hasAssessment && data.isToday
  } catch (error) {
    console.error('加载评估数据失败:', error)
    isReadonly.value = false
  } finally {
    assessmentLoading.value = false
  }
}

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
    // 从后端取当前轮次记录
    currentRoundRecords.value = res.data.currentRoundRecords || []
  } catch (error) {
    console.error('加载持仓详情失败:', error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadDetail()
  loadAssessment()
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

/* 评估布局 */
.assessment-layout { display: flex; flex-direction: column; gap: 16px; }
.assessment-section { border: 1px solid var(--border); border-radius: 6px; padding: 12px; }
.assessment-title { margin: 0 0 8px 0; font-size: 14px; font-weight: 600; }
.assessment-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.assessment-label { width: 50px; font-size: 13px; color: var(--text-secondary); flex-shrink: 0; }
.assessment-result { padding: 8px 0; font-size: 14px; }

.up { color: var(--danger); }
.down { color: var(--success); }
</style>
