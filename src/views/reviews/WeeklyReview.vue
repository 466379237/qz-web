<!--
 * 周复盘页（复盘管理 → 周复盘）
 * 定位：对过去一周持有股票的盈亏/走势做复盘（数据源自 holding_snapshots 快照序列），
 *       逐股记录持有决策（继续持有/减仓/卖出 + 理由），并确定下周投资方向；
 *       同时并入首页「周分析」报告（市场热点维度）作为投资方向参考。
-->
<template>
  <div class="weekly-review">
    <!-- 工具条：周选择 + 已保存状态 + 保存 -->
    <BaseCard body-padding="10px" class="weekly-review__toolbar">
      <div class="weekly-review__toolbar-inner">
        <div class="weekly-review__week-picker">
          <el-button size="small" @click="shiftWeek(-1)">
            <el-icon><ArrowLeft /></el-icon>
          </el-button>
          <el-date-picker
            v-model="weekStartDate"
            type="week"
            size="small"
            format="YYYY 年第 ww 周"
            :clearable="false"
            style="width: 160px;"
            @change="handleWeekChange"
          />
          <el-button size="small" @click="shiftWeek(1)">
            <el-icon><ArrowRight /></el-icon>
          </el-button>
          <span class="weekly-review__range">{{ weekRangeText }}</span>
          <el-tag v-if="savedAt" type="success" size="small">已保存于 {{ formatDateTime(savedAt) }}</el-tag>
          <el-tag v-else type="info" size="small">未保存</el-tag>
        </div>
        <div class="weekly-review__toolbar-actions">
          <el-button size="small" :loading="loading" @click="loadWeekData()">刷新数据</el-button>
          <el-button type="primary" size="small" :loading="saving" @click="handleSave">保存周复盘</el-button>
        </div>
      </div>
    </BaseCard>

    <!-- 持仓周盈亏与决策（data-toc-key：悬浮目录锚点） -->
    <BaseCard title="持仓周复盘" data-toc-key="wreview-stocks" class="weekly-review__section" body-padding="0">
      <template #header>
        <span class="weekly-review__summary">
          共 {{ rows.length }} 只 ·
          {{ fallbackDataDate ? `截至 ${fallbackDataDate} 合计浮盈` : '周末合计浮盈' }}
          <span :class="totalWeekPnl >= 0 ? 'rise' : 'fall'">{{ formatMoney(totalWeekPnl) }}</span>
        </span>
      </template>
      <!-- 当前周无快照：展示上一交易日快照，并标注数据日期 -->
      <el-alert
        v-if="fallbackDataDate"
        class="weekly-review__fallback-tip"
        type="info"
        :closable="false"
        show-icon
        :title="`本周尚无持仓快照，以下为最近一条持仓快照（${fallbackDataDate}）的持仓与浮盈；周初价、周涨跌幅待本周有快照后计算`"
      />
      <el-table :data="rows" v-loading="loading" size="small" style="width: 100%">
        <el-table-column prop="stockCode" label="代码" width="84" />
        <!-- 股票名可点击：弹出股票详情弹窗（K线 + 决策操作，逐只切换） -->
        <el-table-column label="名称" min-width="110" show-overflow-tooltip>
          <template #default="{ row, $index }">
            <el-button link type="primary" size="small" @click="handleOpenStockDetail($index)">
              {{ row.stockName }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column label="成本价" width="84" align="right">
          <template #default="{ row }">{{ formatPrice(row.costPrice, row.stockCode) }}</template>
        </el-table-column>
        <el-table-column label="周初价" width="84" align="right">
          <template #default="{ row }">{{ formatPrice(row.weekStartPrice, row.stockCode) }}</template>
        </el-table-column>
        <el-table-column label="周末价" width="84" align="right">
          <template #default="{ row }">{{ formatPrice(row.weekEndPrice, row.stockCode) }}</template>
        </el-table-column>
        <el-table-column label="周涨跌幅" width="96" align="right">
          <template #default="{ row }">
            <span :class="pctClass(row.weekChangePct)">{{ formatPercent(row.weekChangePct) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="周末浮盈" width="110" align="right">
          <template #default="{ row }">
            <span :class="pctClass(row.weekPnl)">{{ formatMoney(row.weekPnl) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="趋势" width="110">
          <template #default="{ row }">{{ trendText(row) }}</template>
        </el-table-column>
        <el-table-column label="决策" width="120">
          <template #default="{ row }">
            <el-select v-model="row.decision" size="small" placeholder="请选择" style="width: 104px;">
              <el-option v-for="opt in DECISION_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="决策理由" min-width="200">
          <template #default="{ row }">
            <el-input v-model="row.reason" size="small" type="textarea" :autosize="{ minRows: 1, maxRows: 3 }" placeholder="填写决策理由" />
          </template>
        </el-table-column>
        <template #empty>
          <span class="weekly-review__empty">
            {{ isCurrentWeek
              ? '本周暂无持仓快照，且未找到上一交易日快照；请先上传持仓快照'
              : '该周暂无可复盘的持仓数据（以持仓快照为准，无快照则无数据）' }}
          </span>
        </template>
      </el-table>
    </BaseCard>

    <!-- 投资方向 + 备注 -->
    <BaseCard title="下周投资方向" data-toc-key="wreview-direction" class="weekly-review__section" body-padding="10px">
      <el-input
        v-model="investmentDirection"
        type="textarea"
        :rows="3"
        maxlength="2000"
        show-word-limit
        placeholder="确定下周投资方向（如：重点关注板块、仓位计划、攻防策略等）"
      />
      <el-input
        v-model="notes"
        class="weekly-review__notes"
        type="textarea"
        :rows="2"
        maxlength="2000"
        show-word-limit
        placeholder="总体备注（可选）"
      />
    </BaseCard>

    <!-- 历史周复盘 -->
    <BaseCard title="历史周复盘" data-toc-key="wreview-history" class="weekly-review__section" body-padding="0">
      <el-table :data="historyList" v-loading="historyLoading" size="small" style="width: 100%">
        <el-table-column label="周区间" width="200">
          <template #default="{ row }">{{ row.weekStartDate }} ~ {{ row.weekEndDate }}</template>
        </el-table-column>
        <el-table-column prop="directionBrief" label="投资方向摘要" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.directionBrief">{{ row.directionBrief }}</span>
            <span v-else class="weekly-review__empty">-</span>
          </template>
        </el-table-column>
        <el-table-column label="决策数" width="80" align="center">
          <template #default="{ row }">{{ row.stockCount }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="150">
          <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="handleViewHistory(row)">回看</el-button>
            <el-button link type="danger" size="small" @click="handleDeleteHistory(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <span class="weekly-review__empty">暂无历史周复盘记录</span>
        </template>
      </el-table>
      <div v-if="historyTotal > historyPageSize" class="weekly-review__pager">
        <el-pagination
          v-model:current-page="historyPage"
          :page-size="historyPageSize"
          :total="historyTotal"
          layout="total, prev, pager, next"
          @current-change="loadHistory"
        />
      </div>
    </BaseCard>

    <!-- 周分析报告（并入首页「周分析」，作为投资方向参考） -->
    <BaseCard title="周分析报告（市场热点维度）" data-toc-key="wreview-analysis" class="weekly-review__section" body-padding="10px">
      <template #header>
        <el-button type="primary" size="small" :loading="weeklyLoading" @click="handleGenerateWeeklyAnalysis">
          {{ weeklyReportJson || weeklyReportRaw ? '重新生成' : '生成周分析' }}
        </el-button>
      </template>
      <div v-if="weeklyMeta" class="weekly-review__weekly-meta">
        <span v-if="weeklyMeta.generatedAt">生成时间：{{ formatDateTime(weeklyMeta.generatedAt) }}</span>
        <span v-if="weeklyMeta.dataFetchedAt">数据时间：{{ weeklyMeta.dataFetchedAt }}</span>
        <span v-if="weeklyMeta.usedAiMode">智能体：{{ weeklyMeta.usedAiMode.modeName }}</span>
        <span v-if="weeklyMeta.usedAiModel">模型：{{ weeklyMeta.usedAiModel.modelName }}</span>
      </div>
      <el-alert v-if="weeklyError" type="error" :closable="false" :title="weeklyError" class="weekly-review__weekly-alert" />
      <WeeklyAnalysisReport v-if="weeklyReportJson" :report="weeklyReportJson" />
      <pre v-else-if="weeklyReportRaw" class="weekly-review__weekly-raw">{{ weeklyReportRaw }}</pre>
      <el-empty
        v-else-if="!weeklyLoading && !weeklyError"
        description="暂无周分析报告，点击右上角「生成周分析」"
        :image-size="60"
      />
    </BaseCard>

    <!-- 右侧悬浮目录：4 个模块锚点（点击滚动 + 滚动高亮） -->
    <FloatingToc :items="tocItems" :scroll-delay="300" />

    <!-- 股票详情弹窗：逐只决策（保存并下一只由本页即时落库后切换） -->
    <WeeklyStockDetailDialog
      v-model="dialogVisible"
      :index="dialogIndex"
      :rows="rows"
      @confirm="handleDialogConfirm"
      @skip="handleDialogSkip"
      @nav="handleDialogNav"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewWeekly' })

import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import { BaseCard } from '@/components/base'
import FloatingToc from '@/components/FloatingToc.vue'
import WeeklyAnalysisReport from '@/views/investment/WeeklyAnalysisReport.vue'
import WeeklyStockDetailDialog from './components/WeeklyStockDetailDialog.vue'
import {
  getWeeklyWeekData,
  getWeeklyReviewByWeek,
  saveWeeklyReview,
  getWeeklyReviewList,
  deleteWeeklyReview,
  type WeeklyReviewListItem,
  type WeeklyStockRow,
  type SaveWeeklyReviewDto,
} from '@/api/weeklyReview'
import {
  getLatestWeeklyAnalysis,
  weeklyAnalysisHotspots,
  type WeeklyAnalysisReportData,
} from '@/api/hotspot'
import { formatPrice, formatMoney, formatPercent, formatDateTime } from '@/utils/format'

/** 决策选项（与后端枚举 HOLD/REDUCE/SELL 对应） */
const DECISION_OPTIONS = [
  { label: '继续持有', value: 'HOLD' },
  { label: '减仓', value: 'REDUCE' },
  { label: '卖出', value: 'SELL' },
]

/** 悬浮目录项（key 与各卡片 data-toc-key 一一对应） */
const tocItems = [
  { key: 'wreview-stocks', label: '持仓周复盘' },
  { key: 'wreview-direction', label: '投资方向' },
  { key: 'wreview-history', label: '历史周复盘' },
  { key: 'wreview-analysis', label: '周分析报告' },
]

const loading = ref(false)
const saving = ref(false)
const rows = ref<WeeklyStockRow[]>([])
const investmentDirection = ref('')
const notes = ref('')
const savedAt = ref<string | null>(null)

/** 当前周兜底数据的快照日期（null = 未兜底，使用所选周内快照） */
const fallbackDataDate = ref<string | null>(null)
/** 所选周是否包含今天（用于区分空态文案） */
const isCurrentWeek = ref(false)

/** 股票详情弹窗状态（索引与表格行一一对应） */
const dialogVisible = ref(false)
const dialogIndex = ref(0)

/** 周起始日（周一，本地时区 00:00） */
const weekStartDate = ref<Date>(getMonday(new Date()))

const weekRangeText = computed(() => {
  const start = toDateStr(weekStartDate.value)
  return `${start} ~ ${toDateStr(addDays(weekStartDate.value, 6))}`
})

/** 周末合计浮盈（有值的行求和） */
const totalWeekPnl = computed(() =>
  rows.value.reduce((sum, r) => sum + (r.weekPnl ?? 0), 0),
)

/** 历史列表 */
const historyList = ref<WeeklyReviewListItem[]>([])
const historyLoading = ref(false)
const historyPage = ref(1)
const historyPageSize = ref(10)
const historyTotal = ref(0)

/** 周分析报告状态 */
const weeklyLoading = ref(false)
const weeklyError = ref('')
const weeklyReportJson = ref<WeeklyAnalysisReportData | null>(null)
const weeklyReportRaw = ref('')
const weeklyMeta = ref<{
  dataFetchedAt?: string | null
  usedAiMode?: { id: number; modeName: string } | null
  usedAiModel?: { id: number; modelName: string } | null
  generatedAt?: string | null
} | null>(null)

/* ---------------- 日期工具（本地时区） ---------------- */

/** 取某日所在周的周一（周一为一周起点） */
function getMonday(d: Date): Date {
  const date = new Date(d)
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  date.setDate(date.getDate() + diff)
  date.setHours(0, 0, 0, 0)
  return date
}

function addDays(d: Date, days: number): Date {
  const date = new Date(d)
  date.setDate(date.getDate() + days)
  return date
}

function toDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseDateStr(s: string): Date {
  return new Date(`${s}T00:00:00`)
}

/* ---------------- 展示格式化 ---------------- */

/** 涨跌着色：正红负绿（A股惯例），0/空值不着色 */
function pctClass(v: number | null | undefined): string {
  if (v == null || v === 0) return ''
  return v > 0 ? 'rise' : 'fall'
}

/** 趋势文案：`{类型} 第{n}天`（项目惯例），无趋势显示 '-' */
function trendText(row: WeeklyStockRow): string {
  if (!row.trendType || row.trendType === '无') return '-'
  return row.trendDays ? `${row.trendType} 第${row.trendDays}天` : row.trendType
}

/* ---------------- 周数据加载 ---------------- */

/** 切周（日期选择器 change 与上一周/下一周按钮共用） */
function handleWeekChange() {
  weekStartDate.value = getMonday(weekStartDate.value)
  loadWeekData()
}

function shiftWeek(delta: number) {
  weekStartDate.value = getMonday(addDays(weekStartDate.value, delta * 7))
  loadWeekData()
}

/**
 * 加载指定周的持仓数据 + 已保存决策回显
 * 合并规则：以周数据为主；已保存但周数据缺失的股票（如快照被删）追加展示，避免决策丢失
 */
async function loadWeekData() {
  if (loading.value) return
  loading.value = true
  // 切周/刷新时关闭弹窗：避免索引指向旧数据（行列表即将整体替换）
  dialogVisible.value = false
  const start = toDateStr(weekStartDate.value)
  const end = toDateStr(addDays(weekStartDate.value, 6))
  try {
    const [weekRes, savedRes] = await Promise.all([
      getWeeklyWeekData(start, end),
      getWeeklyReviewByWeek(start),
    ])

    const weekData = weekRes.code === 0 ? weekRes.data : null
    // 当前周无快照时后端回退上一交易日快照，记录数据日期供头部标注
    isCurrentWeek.value = !!weekData?.isCurrentWeek
    fallbackDataDate.value = weekData?.fallback ? (weekData.dataDate ?? null) : null

    const saved = savedRes.code === 0 ? savedRes.data?.review : null
    const savedMap = new Map((saved?.stocks || []).map((s) => [s.stockCode, s]))

    const merged: WeeklyStockRow[] = (weekData?.stocks || []).map((s) => {
      const sv = savedMap.get(s.stockCode)
      return {
        stockCode: s.stockCode,
        stockName: s.stockName,
        weekStartPrice: s.weekStartPrice,
        weekEndPrice: s.weekEndPrice,
        costPrice: s.costPrice,
        weekChangePct: s.weekChangePct,
        weekPnl: s.weekPnl,
        weekPnlRatio: s.weekPnlRatio,
        quantity: s.quantity,
        trendType: s.trendType,
        trendDays: s.trendDays,
        dataDate: s.dataDate ?? null,
        decision: sv?.decision || '',
        reason: sv?.reason || '',
      }
    })

    if (saved?.stocks?.length) {
      for (const sv of saved.stocks) {
        if (merged.some((r) => r.stockCode === sv.stockCode)) continue
        merged.push({
          stockCode: sv.stockCode,
          stockName: sv.stockName,
          weekStartPrice: sv.weekStartPrice ?? null,
          weekEndPrice: sv.weekEndPrice ?? null,
          costPrice: null,
          weekChangePct: sv.weekChangePct ?? null,
          weekPnl: sv.weekPnl ?? null,
          weekPnlRatio: null,
          quantity: null,
          trendType: null,
          trendDays: null,
          dataDate: null,
          decision: sv.decision,
          reason: sv.reason || '',
        })
      }
    }

    rows.value = merged
    investmentDirection.value = saved?.investmentDirection || ''
    notes.value = saved?.notes || ''
    savedAt.value = saved?.updatedAt || null
  } catch (e) {
    console.error('加载周持仓数据失败', e)
  } finally {
    loading.value = false
  }
}

/* ---------------- 保存 ---------------- */

/** 组装保存载荷：仅提交已决策行（未决策的股不落库；后端为替换式写入，重复提交幂等） */
function buildSavePayload(): SaveWeeklyReviewDto {
  return {
    weekStartDate: toDateStr(weekStartDate.value),
    weekEndDate: toDateStr(addDays(weekStartDate.value, 6)),
    investmentDirection: investmentDirection.value,
    notes: notes.value,
    stocks: rows.value
      .filter((r) => r.decision)
      .map((r) => ({
        stockCode: r.stockCode,
        stockName: r.stockName,
        decision: r.decision as 'HOLD' | 'REDUCE' | 'SELL',
        reason: r.reason,
        weekStartPrice: r.weekStartPrice,
        weekEndPrice: r.weekEndPrice,
        weekChangePct: r.weekChangePct,
        weekPnl: r.weekPnl,
      })),
  }
}

/**
 * 落库周复盘（顶部按钮与弹窗逐只保存共用）
 * @param showSuccess 是否弹成功提示（弹窗逐只保存不弹，避免连续打扰）
 * @returns 是否保存成功（弹窗据此决定是否切换下一只）
 */
async function doSave(showSuccess = true): Promise<boolean> {
  if (saving.value) return false
  saving.value = true
  try {
    const res = await saveWeeklyReview(buildSavePayload())
    if (res.code === 0) {
      if (showSuccess) ElMessage.success('周复盘已保存')
      savedAt.value = res.data?.updatedAt || new Date().toISOString()
      return true
    }
    // 业务失败（HTTP 200 + code!==0）：拦截器不提示，这里补提示
    ElMessage.error(res.message || '保存失败')
    return false
  } catch (e) {
    // HTTP 错误已由 request 拦截器提示
    console.error('保存周复盘失败', e)
    return false
  } finally {
    saving.value = false
  }
}

/** 顶部「保存周复盘」：附未决策提示 + 刷新历史 */
async function handleSave() {
  const undecidedWithReason = rows.value.filter((r) => !r.decision && r.reason?.trim()).length
  if (undecidedWithReason > 0) {
    ElMessage.warning(`${undecidedWithReason} 只股票填写了理由但未选择决策，该部分未保存`)
  }
  if (await doSave()) loadHistory()
}

/* ---------------- 股票详情弹窗（逐只决策） ---------------- */

/** 点击股票名：定位该行并打开弹窗 */
function handleOpenStockDetail(index: number) {
  if (!rows.value[index]) return
  dialogIndex.value = index
  dialogVisible.value = true
}

/** 弹窗主按钮（已选决策）：写回行数据 → 即时保存 → 成功后切下一只（失败不切换） */
async function handleDialogConfirm(payload: { index: number; decision: string; reason: string }) {
  const row = rows.value[payload.index]
  if (!row) return
  row.decision = payload.decision
  row.reason = payload.reason
  const ok = await doSave(false)
  if (!ok) return
  advanceDialog(payload.index)
}

/** 弹窗主按钮（未选决策）：仅切换，不落库 */
function handleDialogSkip(payload: { index: number }) {
  advanceDialog(payload.index)
}

/** 推进到下一只：末只则关闭弹窗并刷新历史（提示方向/备注可继续补充后保存） */
function advanceDialog(index: number) {
  if (index >= rows.value.length - 1) {
    dialogVisible.value = false
    loadHistory()
    ElMessage.success('已完成全部股票决策，可继续补充投资方向后点「保存周复盘」')
    return
  }
  dialogIndex.value = index + 1
}

/** 弹窗内导航（上一只 / 键盘 ← →）：仅同步索引，不触发保存 */
function handleDialogNav(delta: number) {
  const next = dialogIndex.value + delta
  if (next < 0 || next >= rows.value.length) return
  dialogIndex.value = next
}

/* ---------------- 历史 ---------------- */

async function loadHistory() {
  historyLoading.value = true
  try {
    const res = await getWeeklyReviewList(historyPage.value, historyPageSize.value)
    if (res.code === 0) {
      historyList.value = res.data.list
      historyTotal.value = res.data.total
    }
  } catch (e) {
    console.error('加载历史周复盘失败', e)
  } finally {
    historyLoading.value = false
  }
}

/** 回看历史：切到对应周并回显决策/投资方向 */
function handleViewHistory(row: WeeklyReviewListItem) {
  weekStartDate.value = getMonday(parseDateStr(row.weekStartDate))
  loadWeekData()
}

async function handleDeleteHistory(row: WeeklyReviewListItem) {
  try {
    await ElMessageBox.confirm(`确定删除 ${row.weekStartDate} ~ ${row.weekEndDate} 的周复盘吗？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const res = await deleteWeeklyReview(row.id)
    if (res.code === 0) {
      ElMessage.success('删除成功')
      // 删除的是当前查看周时，清空已保存状态并重新加载
      if (toDateStr(weekStartDate.value) === row.weekStartDate) {
        loadWeekData()
      }
      loadHistory()
    }
  } catch (e) {
    if (e !== 'cancel') console.error('删除周复盘失败', e)
  }
}

/* ---------------- 周分析报告 ---------------- */

/** 加载最近一次定时/手动生成的周分析报告 */
async function loadLatestWeeklyAnalysis() {
  try {
    const res = await getLatestWeeklyAnalysis()
    const run = res.code === 0 ? res.data?.run : null
    if (run) {
      weeklyReportJson.value = run.report || null
      weeklyReportRaw.value = run.report ? '' : (run.rawResult || '')
      weeklyMeta.value = {
        dataFetchedAt: run.dataFetchedAt,
        usedAiMode: run.usedAiMode || null,
        usedAiModel: run.usedAiModel || null,
        generatedAt: run.generatedAt,
      }
      if (run.status === 'ERROR' && !run.report && !run.rawResult) {
        weeklyError.value = run.errorMessage || '最近一次周分析生成失败'
      }
    }
  } catch (e: any) {
    // 加载失败静默，保持空态可手动生成
    console.warn('加载最近周分析报告失败:', e?.message || e)
  }
}

/** 生成周分析（同步等待，后端落库 source=MANUAL；交互与首页周分析卡一致） */
async function handleGenerateWeeklyAnalysis() {
  if (weeklyLoading.value) return
  weeklyLoading.value = true
  weeklyError.value = ''
  weeklyReportJson.value = null
  weeklyReportRaw.value = ''
  try {
    const res = await weeklyAnalysisHotspots({})
    const data = res.data
    const run = data.result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      weeklyError.value = run?.errorMessage || '周分析生成失败'
    } else {
      weeklyReportJson.value = (data.result?.parseResult as WeeklyAnalysisReportData | null) || null
      weeklyReportRaw.value = data.result?.responseLog || ''
      weeklyMeta.value = {
        dataFetchedAt: data.dataFetchedAt,
        usedAiMode: data.usedAiMode,
        usedAiModel: data.usedAiModel,
        generatedAt: new Date().toISOString(),
      }
    }
  } catch (e: any) {
    weeklyError.value = e?.message || '周分析生成失败'
    ElMessage.error(e?.message || '周分析生成失败')
  } finally {
    weeklyLoading.value = false
  }
}

onMounted(() => {
  loadWeekData()
  loadHistory()
  loadLatestWeeklyAnalysis()
})
</script>

<style scoped>
.weekly-review .weekly-review__section {
  margin-top: var(--space-section);
}

.weekly-review__toolbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.weekly-review__week-picker {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.weekly-review__range {
  font-size: 12px;
  color: var(--text-secondary);
}

.weekly-review__toolbar-actions {
  display: flex;
  gap: 8px;
}

.weekly-review__summary {
  font-size: 12px;
  color: var(--text-secondary);
}

.weekly-review__empty {
  color: var(--text-tertiary);
}

.weekly-review__fallback-tip {
  margin: 8px 8px 0;
}

.weekly-review__notes {
  margin-top: 8px;
}

.weekly-review__pager {
  display: flex;
  justify-content: flex-end;
  padding: 8px;
}

.weekly-review__weekly-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.weekly-review__weekly-alert {
  margin-bottom: 8px;
}

.weekly-review__weekly-raw {
  margin: 0;
  padding: 8px;
  background: var(--bg-main);
  border-radius: var(--radius);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 420px;
  overflow-y: auto;
}
</style>