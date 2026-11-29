<!--
 * 投资板块页
 * 板块评分主场：展示全部板块的热度评分与三八评分，按综合分排序（热度优先）：
 *  - 进页自动查询（读库优先；登录后已由后端预热，通常秒回），工具条「手动查询」可强制全量重算
 *  - 已选投资板块在页面顶部单独展示，其余板块在下方「全部板块」区域
 *  - 每个板块展示热度评分 + 三八评分（取不到时默认0）+ 综合分（热度分+38总分，等权同量纲±7）
 *  - 热度分为后端归一化口径：窗口内累计涨跌幅每5个百分点记1分、±7封顶（与38评分总分同量纲）
 *  - 排序方式可切换：综合排序（默认，热度+38总分）/ 按38评分排序 / 热点排序，
 *    均为主键降序、同分综合分优先、再同分热度优先；已选与全部两块同步跟随
 *  - 评分有效期9天，过期评分视为0
 *  - 点「添加」进入编辑态后可多选 1~5 个投资板块（保存/取消，草稿存 localStorage）
 *  - 取不到数据的板块38分显示「0」，由工具条「重试失败板块」按钮一次性批量重试
-->
<template>
  <div class="sectors">
    <!-- 顶部工具栏：添加/保存取消 + 已选统计 + 排序 + 手动查询 + 批量重试 -->
    <div class="sectors__toolbar">
      <div class="sectors__actions">
        <el-tooltip v-if="!editing" :disabled="!selectionFull" content="最多只能选择 5 个投资板块" placement="top">
          <span>
            <el-button :disabled="selectionFull" type="primary" @click="enterEdit">
              <el-icon><Plus /></el-icon>
              添加
            </el-button>
          </span>
        </el-tooltip>
        <template v-else>
          <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
          <el-button @click="handleCancel">取消</el-button>
        </template>
        <el-button :loading="querying" @click="manualQuery">手动查询</el-button>
        <!-- 无数据板块的统一重试入口：仅存在失败板块时出现，一次重试全部 -->
        <el-button v-if="failedIds.length" :loading="retrying" @click="retryFailed">
          重试失败板块 ({{ failedIds.length }})
        </el-button>
      </div>
      <!-- 排序方式：三选一，两个板块区域同步跟随 -->
      <div class="sectors__sort">
        <span class="sectors__sort-label">排序</span>
        <el-select v-model="sortMode" size="small" class="sectors__sort-select">
          <el-option label="综合排序" value="composite" />
          <el-option label="按38评分排序" value="ma38" />
          <el-option label="热点排序" value="heat" />
        </el-select>
      </div>
      <div class="sectors__count">
        已选 <span class="sectors__count-num">{{ editing ? draftIds.length : selectedIds.length }}</span> / {{ MAX_SELECTIONS }} 个板块
      </div>
    </div>

    <!-- 未保存草稿提示：可继续编辑或放弃 -->
    <el-alert
      v-if="hasDraft && !editing"
      type="info"
      show-icon
      :closable="false"
      title="检测到未保存的板块选择草稿"
      class="sectors__draft-alert"
    >
      <template #default>
        <div class="sectors__draft-body">
          <span>上次编辑未保存，可继续编辑或放弃</span>
          <span class="sectors__draft-btns">
            <el-button link type="primary" @click="enterEdit">继续编辑</el-button>
            <el-button link @click="discardDraft">放弃</el-button>
          </span>
        </div>
      </template>
    </el-alert>

    <!-- 编辑态恢复草稿提示 -->
    <el-alert
      v-if="editing && draftRestored"
      type="info"
      show-icon
      :closable="true"
      title="已恢复未保存的草稿选择，请确认后保存"
      class="sectors__draft-alert"
    />

    <!-- 未设置任何投资板块的轻提示（网格仍展示全部板块供对比） -->
    <el-alert
      v-if="!editing && !selectedIds.length && indicators.length"
      type="info"
      show-icon
      :closable="false"
      title="尚未设置投资板块，点「添加」选择投资方向（最多 5 个）"
      class="sectors__draft-alert"
    />

    <!-- 后台增量重算进行中：页面已返回快照，正在后台逐步补全，自动轮询刷新 -->
    <el-alert
      v-if="recomputeActive && !loading && failedIds.length"
      type="warning"
      show-icon
      :closable="false"
      title="后台增量重算中（2板块/批、批间30秒），正在逐步补全板块评分，页面会自动刷新…"
      class="sectors__draft-alert"
    />

    <!-- 板块卡片：已选投资板块单独展示 + 全部板块 -->
    <div v-loading="loading">
      <!-- 计算中的提示：避免长时间无提示死转 -->
      <div v-if="loading" class="sectors__loading-tip">
        板块数据计算中（2板/批、批间10s，通常需数十秒起步），请稍候…
      </div>

      <!-- 已选投资板块区域 -->
      <div v-if="!loading && selectedList.length" class="sectors__selected">
        <div class="sectors__section-title">已选投资板块</div>
        <div class="sectors__grid">
          <div
            v-for="row in selectedList"
            :key="row.conceptId"
            class="sector-card"
            :class="{
              'sector-card--readonly': !editing,
              'sector-card--selected': isChecked(row.conceptId),
            }"
            @click="handleCardClick(row)"
          >
            <!-- 第一行：板块名称（点击弹窗）、板块code、选择器（编辑态才显示） -->
            <div class="sector-card__row sector-card__row--head">
              <span class="sector-card__name" @click.stop="openScoreDetail(row)">{{ row.name }}</span>
              <span v-if="row.boardCode" class="sector-card__code">{{ row.boardCode }}</span>
              <div v-if="editing" class="sector-card__check">
                <el-icon v-if="isChecked(row.conceptId)"><Check /></el-icon>
              </div>
            </div>
            <!-- 第二行：38评分、热度评分、成分数 -->
            <div class="sector-card__row sector-card__row--meta">
              <el-tooltip
                :disabled="!editing"
                :content="scoreTooltip(row)"
                placement="top"
              >
                <span
                  class="sector-card__score"
                  :class="scoreClass(row.indicators?.scores?.total)"
                  @click.stop="hasScore(row) && openKline(row)"
                >38分 {{ formatScore(row.indicators?.scores?.total) }}</span>
              </el-tooltip>
              <span
                class="sector-card__heat"
                :class="heatClass(heatMap.get(row.conceptId))"
                :title="heatTitle(heatMap.get(row.conceptId))"
              >{{ formatHeat(heatMap.get(row.conceptId)) }}</span>
              <span class="sector-card__count">{{ row.stockCount }} 只成分</span>
            </div>
            <!-- 第三行：综合分、更新时间 -->
            <div class="sector-card__row sector-card__row--foot">
              <span class="sector-card__composite-label">综合</span>
              <span
                class="sector-card__composite-value"
                :class="scoreClass(compositeScore(row.conceptId))"
              >{{ formatComposite(compositeScore(row.conceptId)) }}</span>
              <span v-if="row.indicators?.tradeDate" class="sector-card__score-date">{{ row.indicators?.tradeDate }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 全部板块区域 -->
      <div v-if="!loading && unselectedList.length" class="sectors__all">
        <div class="sectors__section-title">全部板块</div>
        <div class="sectors__grid">
          <div
            v-for="row in unselectedList"
            :key="row.conceptId"
            class="sector-card"
            :class="{
              'sector-card--readonly': !editing,
              'sector-card--selected': isChecked(row.conceptId),
              'sector-card--disabled': editing && !draftIds.includes(row.conceptId) && selectionFull,
            }"
            @click="handleCardClick(row)"
          >
            <!-- 第一行：板块名称（点击弹窗）、板块code、选择器（编辑态才显示） -->
            <div class="sector-card__row sector-card__row--head">
              <span class="sector-card__name" @click.stop="openScoreDetail(row)">{{ row.name }}</span>
              <span v-if="row.boardCode" class="sector-card__code">{{ row.boardCode }}</span>
              <div v-if="editing" class="sector-card__check">
                <el-icon v-if="isChecked(row.conceptId)"><Check /></el-icon>
              </div>
            </div>
            <!-- 第二行：38评分、热度评分、成分数 -->
            <div class="sector-card__row sector-card__row--meta">
              <el-tooltip
                :disabled="!editing"
                :content="scoreTooltip(row)"
                placement="top"
              >
                <span
                  class="sector-card__score"
                  :class="scoreClass(row.indicators?.scores?.total)"
                  @click.stop="hasScore(row) && openKline(row)"
                >38分 {{ formatScore(row.indicators?.scores?.total) }}</span>
              </el-tooltip>
              <span
                class="sector-card__heat"
                :class="heatClass(heatMap.get(row.conceptId))"
                :title="heatTitle(heatMap.get(row.conceptId))"
              >{{ formatHeat(heatMap.get(row.conceptId)) }}</span>
              <span class="sector-card__count">{{ row.stockCount }} 只成分</span>
            </div>
            <!-- 第三行：综合分、更新时间 -->
            <div class="sector-card__row sector-card__row--foot">
              <span class="sector-card__composite-label">综合</span>
              <span
                class="sector-card__composite-value"
                :class="scoreClass(compositeScore(row.conceptId))"
              >{{ formatComposite(compositeScore(row.conceptId)) }}</span>
              <span v-if="row.indicators?.tradeDate" class="sector-card__score-date">{{ row.indicators?.tradeDate }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <el-empty
      v-if="!loading && !indicators.length"
      description="暂无板块数据（板块日K拉取失败或无评分）"
    />

    <!-- 板块加分项详情弹窗：点击板块名称弹出，展示该板块已落库的评分记录（交易日/38评分/热度评分/删除） -->
    <el-dialog
      v-model="scoreDetailVisible"
      :title="scoreDetailTitle"
      width="720px"
      destroy-on-close
    >
      <div v-loading="scoreDetailLoading" class="score-detail">
        <div v-if="scoreDetailRow" class="score-detail__meta">
          <span class="score-detail__meta-item">板块代码：{{ scoreDetailRow.boardCode || '-' }}</span>
          <span class="score-detail__meta-item">成分股：{{ scoreDetailRow.stockCount }} 只</span>
          <span class="score-detail__meta-item">
            热度评分：<b :class="heatClass(scoreDetailHeat ?? undefined)">{{ formatHeat(scoreDetailHeat ?? undefined) }}</b>
            <span v-if="scoreDetailHeatDate" class="score-detail__date">（{{ scoreDetailHeatDate }}）</span>
          </span>
          <span class="score-detail__meta-item">
            评分有效期：<b>{{ scoreDetailValidFrom }}</b> 至 <b>{{ scoreDetailValidTo }}</b>（近{{ SECTOR_VALID_DAYS }}天）
          </span>
        </div>

        <el-table
          v-if="scoreDetailRows.length"
          :data="scoreDetailRows"
          size="small"
          border
          stripe
          height="420"
        >
          <el-table-column prop="tradeDate" label="交易日" width="110" fixed />
          <!-- 38评分：悬停显示当天数据（收盘/MA3/MA8 + 5 项评分明细 + 数据来源） -->
          <el-table-column label="38评分" width="130" align="center">
            <template #default="{ row }">
              <el-tooltip placement="top">
                <template #content>
                  <div class="score-tip__line">
                    收盘 {{ fmt3(row.closePrice) }} ／ MA3 {{ fmt3(row.ma3) }} ／ MA8 {{ fmt3(row.ma8) }}
                  </div>
                  <div class="score-tip__line">
                    金叉 {{ fmt3(row.goldenCross, true) }}，趋势 {{ fmt3(row.trend, true) }}，趋势涨缩 {{ fmt3(row.trendScope, true) }}，创新高/低 {{ fmt3(row.newHighLow, true) }}，高低点 {{ fmt3(row.highLow, true) }}
                  </div>
                  <div class="score-tip__line">来源：{{ dataSourceText(row.dataSource) }}</div>
                </template>
                <span class="score-detail__score" :class="scoreClass(row.totalScore)">
                  <b>{{ fmt3(row.totalScore, true) }}</b>
                </span>
              </el-tooltip>
            </template>
          </el-table-column>
          <!-- 热度评分：该交易日板块热度分值（涨正跌负），无记录显示 - -->
          <el-table-column label="热度评分" width="120" align="center">
            <template #default="{ row }">
              <span class="score-detail__heat" :class="heatClass(row.heat ?? undefined)">{{ fmt3(row.heat, true) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="90" align="center">
            <template #default="{ row }">
              <el-button
                link
                type="danger"
                :loading="deletingDate === row.tradeDate"
                @click="handleDeleteRecord(row)"
              >
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-empty v-else-if="!scoreDetailLoading" description="暂无评分记录" />

        <div class="score-detail__tip">
          评分权重：金叉 ±2 ／ 趋势 ±2 ／ 趋势涨缩 ±1 ／ 创新高低 ±1 ／ 高低点 ±1；红涨绿跌<br />
          热度分口径：窗口内累计涨跌幅每 5% 记 1 分（±7 封顶），与38评分同量纲
        </div>
      </div>
    </el-dialog>

    <!-- 板块K线弹窗：38分明细 + 日K/MA3/MA8，键盘 ← → 切换板块 -->
    <SectorMa38KlineDialog
      v-model="klineDialogVisible"
      v-model:index="klineCurrentIndex"
      :sectors="activeList"
      review-date=""
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentSectors' })

import { ref, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check, Plus } from '@element-plus/icons-vue'
import { getHoldings } from '@/api/holding'
import {
  getMonthlySectorSelections,
  saveMonthlySectorSelections,
  getMonthlySectorHeat,
  getSectorMa38Indicators,
  getSectorMa38ScoreHistory,
  deleteSectorMa38ScoreRecord,
  retrySectorMa38Scores,
} from '@/api/monthlySector'
import SectorMa38KlineDialog from '@/components/reviews/SectorMa38KlineDialog.vue'
import type { SectorMa38IndicatorItem, SectorMa38ScoreHistoryItem } from '@/types'

/** 最多可选板块数 */
const MAX_SELECTIONS = 5
/** 评分有效期天数（与后端 38评分 MA38_VALID_DAYS 及热度窗口 sector_heat_valid_days 对齐） */
const SECTOR_VALID_DAYS = 9
/** 草稿 localStorage key（用户级单一选择，无月份后缀） */
const DRAFT_KEY = 'investment-sector-draft'

/** 后台增量重算进度轮询：间隔与最大轮数（因全量重算为 2板块/10s 后台累积，页面需轮询刷新读库快照） */
const POLL_INTERVAL_MS = 30_000
const POLL_MAX = 20

/** 板块38指标列表（自动查询结果，含评分与K线状态） */
const indicators = ref<SectorMa38IndicatorItem[]>([])
/** 已保存的选中概念 id（只读态选择依据） */
const selectedIds = ref<number[]>([])
/** 编辑态临时选中概念 id */
const draftIds = ref<number[]>([])
/** 是否处于编辑态（只有编辑态卡片才可点选改动） */
const editing = ref(false)
/** 是否存在未保存草稿 */
const hasDraft = ref(false)
/** 进入编辑态时是否恢复了草稿 */
const draftRestored = ref(false)
/** 加载状态（自动查询/手动查询共用） */
const loading = ref(false)
/** 手动查询中（按钮 loading） */
const querying = ref(false)
/** 保存状态 */
const saving = ref(false)
/** 批量重试中（工具条「重试失败板块」按钮 loading） */
const retrying = ref(false)
/** 板块热度映射（conceptId -> 有效期内积分，可为负） */
const heatMap = ref<Map<number, number>>(new Map())
/** 板块热度对应最近打分日（conceptId -> YYYY-MM-DD） */
const heatDateMap = ref<Map<number, string>>(new Map())
/** 排序方式：综合（热度+38总分）/ 仅38总分 / 仅热度；不持久化，进页默认综合排序 */
type SortMode = 'composite' | 'ma38' | 'heat'
const sortMode = ref<SortMode>('composite')
/** 板块K线弹窗状态 */
const klineDialogVisible = ref(false)
const activeList = ref<SectorMa38IndicatorItem[]>([])
const klineCurrentIndex = ref(0)
/** 板块加分项详情弹窗状态：点击板块名称弹出，展示该板块已落库的评分记录（按交易日倒序） */
const scoreDetailVisible = ref(false)
const scoreDetailLoading = ref(false)
const scoreDetailRow = ref<SectorMa38IndicatorItem | null>(null)
const scoreDetailRows = ref<SectorMa38ScoreHistoryItem[]>([])
/** 正在删除的交易日（行级 loading，防重复点击） */
const deletingDate = ref<string | null>(null)
/** 后台增量重算进度轮询状态：是否在轮询、已轮次数 */
const recomputeActive = ref(false)
let pollTimer: ReturnType<typeof setInterval> | null = null

/** 加分项弹窗标题 */
const scoreDetailTitle = computed(() =>
  scoreDetailRow.value ? `${scoreDetailRow.value.name} · 38战法加分项明细` : '板块加分项明细',
)
/** 当前板块的热度评分（从 heatMap 取） */
const scoreDetailHeat = computed(() =>
  scoreDetailRow.value ? (heatMap.value.get(scoreDetailRow.value.conceptId) ?? null) : null,
)
/** 当前板块热度对应的最近打分日 */
const scoreDetailHeatDate = computed(() =>
  scoreDetailRow.value ? (heatDateMap.value.get(scoreDetailRow.value.conceptId) ?? null) : null,
)
/** 评分对应交易日（最新落库评分日，用于参考） */
const scoreDetailTradeDate = computed(() => scoreDetailRow.value?.indicators?.tradeDate ?? '-')
/** 有效期窗口：今天往前 9 天 至 今天（与后端 trade_date > CURDATE() - 9 DAY 对齐） */
const scoreDetailValidFrom = computed(() => {
  const d = new Date()
  d.setDate(d.getDate() - SECTOR_VALID_DAYS)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
})
const scoreDetailValidTo = computed(() => {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
})

/** 是否有38评分：no_data 板块 indicators 为 null；无评分板块同样以卡片展示，38分显示「-」 */
function hasScore(row: SectorMa38IndicatorItem) {
  return row.indicators?.scores != null
}

/** 无数据板块的ID列表：工具条「重试失败板块」按钮的显隐与批量重试的入参 */
const failedIds = computed(() =>
  indicators.value.filter((it) => it.dataStatus === 'no_data').map((it) => it.conceptId),
)
/** 38总分映射（conceptId -> totalScore），供综合分排序与展示复用，避免逐卡线性查找 */
const totalScoreMap = computed(() => {
  const map = new Map<number, number>()
  for (const it of indicators.value) {
    const total = it.indicators?.scores?.total
    if (total != null) map.set(it.conceptId, Number(total))
  }
  return map
})

/** 综合排序分 = 热度 + 38总分 */
function compositeScore(conceptId: number): number {
  const heat = heatMap.value.get(conceptId) ?? 0
  return heat + (totalScoreMap.value.get(conceptId) ?? 0)
}

/** 排序主键值：按当前排序方式取对应分值，缺失按 0（与卡片展示口径一致） */
function sortValue(conceptId: number): number {
  if (sortMode.value === 'ma38') return totalScoreMap.value.get(conceptId) ?? 0
  if (sortMode.value === 'heat') return heatMap.value.get(conceptId) ?? 0
  return compositeScore(conceptId)
}

/** 统一排序：主键降序 → 综合分降序 → 热度降序
 *  （综合排序时主键即综合分，等价于原有「综合分优先、同分热度优先」） */
function compareRows(a: SectorMa38IndicatorItem, b: SectorMa38IndicatorItem): number {
  const byMain = sortValue(b.conceptId) - sortValue(a.conceptId)
  if (byMain !== 0) return byMain
  const byComposite = compositeScore(b.conceptId) - compositeScore(a.conceptId)
  if (byComposite !== 0) return byComposite
  const ha = heatMap.value.get(a.conceptId) ?? 0
  const hb = heatMap.value.get(b.conceptId) ?? 0
  return hb - ha
}

/** 有9天内有效数据的板块：有热度分 或 有38评分（后端均已按9天有效期过滤） */
function hasValidData(row: SectorMa38IndicatorItem) {
  return heatMap.value.has(row.conceptId) || hasScore(row)
}

const sortedList = computed(() => {
  // 仅展示9天内有热度或38评分的板块（已选板块不受此限，见 selectedList）
  return indicators.value.filter(hasValidData).sort(compareRows)
})

/** 已选板块列表：直接从 indicators 取，保证用户已选板块始终展示（即使暂无有效数据） */
const selectedList = computed(() => {
  const ids = editing.value ? draftIds.value : selectedIds.value
  return indicators.value.filter((row) => ids.includes(row.conceptId)).sort(compareRows)
})

/** 未选板块列表（从 sortedList 中排除已选中板块） */
const unselectedList = computed(() => {
  const ids = editing.value ? draftIds.value : selectedIds.value
  return sortedList.value.filter((row) => !ids.includes(row.conceptId))
})

/** 编辑态选择是否已满（满则其余卡片禁点） */
const selectionFull = computed(() => draftIds.value.length >= MAX_SELECTIONS)

/** 卡片是否处于选中态：编辑态以草稿为准，只读态以已保存选择为准 */
function isChecked(conceptId: number) {
  return editing.value ? draftIds.value.includes(conceptId) : selectedIds.value.includes(conceptId)
}

/** 热度显示：正值红、负值绿（A股红涨绿跌），保留1位小数带符号；无匹配显示 - */
function formatHeat(heat?: number) {
  if (heat == null) return '-'
  const v = heat.toFixed(1)
  return heat > 0 ? `+${v}` : v
}

function heatClass(heat?: number) {
  if (heat == null) return 'heat-none'
  if (heat > 0) return 'heat-up'
  if (heat < 0) return 'heat-down'
  return 'heat-flat'
}

function heatTitle(heat?: number) {
  return heat == null ? '暂无热度数据' : `有效期内热度分 ${heat.toFixed(1)}（累计涨跌幅每5%记1分、±7封顶）`
}

/** 38分显示：null 显示 0，正红负绿 */
function formatScore(score?: number | null) {
  if (score == null) return '0'
  const v = Number(score)
  if (!Number.isFinite(v)) return '0'
  return v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)
}

/** 综合分显示（热度+38分） */
function formatComposite(v: number) {
  return v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)
}

/** 分值着色：正红、负绿、0 灰 */
function scoreClass(v: number | null | undefined) {
  if (v == null || !Number.isFinite(Number(v))) return 'score-none'
  const num = Number(v)
  if (num > 0) return 'score-up'
  if (num < 0) return 'score-down'
  return 'score-flat'
}

/** hover 提示单列各项评分（编辑态由 tooltip 接管，只读态点击直接弹窗） */
function scoreTooltip(row: SectorMa38IndicatorItem) {
  const s = row.indicators?.scores
  if (!s) return '暂无38战法评分'
  const signed = (v: number | null | undefined) => (v == null ? '' : ` ${v > 0 ? '+' : ''}${v.toFixed(0)}`)
  const parts = [
    `金叉${signed(s.goldenCross)}`,
    `趋势${signed(s.trend)}`,
    `趋势涨缩${signed(s.trendScope)}`,
    `创新高/低${signed(s.newHighLow)}`,
    `高低点${signed(s.highLow)}`,
  ]
  return `38战法评分（${parts.join('，')}）总计 ${Number(s.total).toFixed(1)}`
}

/** 点击卡片：编辑态=切换选中；只读态不响应（点「38分」另走弹窗） */
function handleCardClick(row: SectorMa38IndicatorItem) {
  if (!editing.value) return
  handleToggle(row)
}

/** 打开板块K线弹窗（仅只读态，且有38评分）：以当前展示顺序驱动，支持键盘左右切换 */
function openKline(row: SectorMa38IndicatorItem) {
  if (editing.value) return
  const list = sortedList.value
  const idx = list.findIndex((it) => it.conceptId === row.conceptId)
  activeList.value = list
  klineCurrentIndex.value = idx >= 0 ? idx : 0
  klineDialogVisible.value = true
}

/** 打开板块加分项详情弹窗：拉取该板块已落库的评分记录（按交易日倒序，含每日热度分值） */
async function openScoreDetail(row: SectorMa38IndicatorItem) {
  scoreDetailRow.value = row
  scoreDetailRows.value = []
  scoreDetailVisible.value = true
  scoreDetailLoading.value = true
  try {
    const res = await getSectorMa38ScoreHistory(row.conceptId)
    scoreDetailRows.value = res?.data || []
  } catch {
    scoreDetailRows.value = []
  } finally {
    scoreDetailLoading.value = false
  }
}

/** 最多保留 3 位小数（四舍五入去尾零），空/非法值显示 '-'；signed=true 时正数带 + 号（评分用，价格不带） */
function fmt3(v: number | null | undefined, signed = false): string {
  if (v == null || !Number.isFinite(Number(v))) return '-'
  const n = Number(Number(v).toFixed(3))
  return signed && n > 0 ? `+${n}` : String(n)
}

/** 数据来源文案（悬停明细展示用） */
function dataSourceText(v: string | null | undefined): string {
  if (v === 'mx') return '妙想'
  if (v === 'eastmoney') return '东财板块日K'
  if (v === 'no_data') return '无数据'
  return '-'
}

/** 删除某交易日记录：二次确认后删除该板块该日的38评分与热度分值记录，并移除列表行 */
async function handleDeleteRecord(row: SectorMa38ScoreHistoryItem) {
  if (deletingDate.value) return
  const name = scoreDetailRow.value?.name || ''
  try {
    await ElMessageBox.confirm(
      `确认删除「${name}」${row.tradeDate} 的38评分与热度记录？删除后不可恢复。`,
      '删除确认',
      { type: 'warning' },
    )
  } catch {
    return // 用户取消
  }
  const conceptId = scoreDetailRow.value?.conceptId
  if (!conceptId) return
  deletingDate.value = row.tradeDate
  try {
    const res = await deleteSectorMa38ScoreRecord(conceptId, row.tradeDate)
    const scoreDeleted = Number(res?.data?.scoreDeleted ?? 0)
    const heatDeleted = Number(res?.data?.heatDeleted ?? 0)
    if (!scoreDeleted && !heatDeleted) {
      ElMessage.warning('未找到可删除的记录')
    } else {
      ElMessage.success(`已删除（评分 ${scoreDeleted} 条 / 热度 ${heatDeleted} 条）`)
    }
    scoreDetailRows.value = scoreDetailRows.value.filter((r) => r.tradeDate !== row.tradeDate)
  } catch {
    ElMessage.error('删除失败，请稍后再试')
  } finally {
    deletingDate.value = null
  }
}

/** 当前持仓股票代码（quantity>0），随请求传给后端用于补充持仓真实板块；失败不阻断 */
async function holdingCodes(): Promise<string[] | undefined> {
  try {
    const res = await getHoldings()
    const codes = (res.data || [])
      .filter((h: any) => Number(h.quantity) > 0 && h.stockCode)
      .map((h: any) => String(h.stockCode))
    return codes.length ? codes : undefined
  } catch {
    return undefined
  }
}

/** 拉取板块热度（失败不阻断页面） */
async function fetchHeat() {
  try {
    const res = await getMonthlySectorHeat()
    const heat = new Map<number, number>()
    const heatDate = new Map<number, string>()
    for (const item of res.data || []) {
      if (item.heat != null) {
        heat.set(item.conceptId, item.heat)
        if (item.heatTradeDate) heatDate.set(item.conceptId, item.heatTradeDate)
      }
    }
    heatMap.value = heat
    heatDateMap.value = heatDate
  } catch {
    heatMap.value = new Map()
    heatDateMap.value = new Map()
  }
}

/** 自动查询：读库优先（force=false），登录后已预热时秒回 */
async function fetchIndicators() {
  loading.value = true
  try {
    const codes = await holdingCodes()
    const res = await getSectorMa38Indicators(codes, false)
    indicators.value = res.data || []
  } catch {
    indicators.value = []
  } finally {
    loading.value = false
    startPollingIfNeeded()
  }
}

/** 手动查询：强制后端全量重算（force=1），失败保留旧数据不中断 */
async function manualQuery() {
  querying.value = true
  loading.value = true
  try {
    const codes = await holdingCodes()
    const res = await getSectorMa38Indicators(codes, true)
    indicators.value = res.data || []
  } catch {
    /* 强制重算失败：保留当前展示 */
  } finally {
    loading.value = false
    querying.value = false
    // force 已转后台增量重算（2板/10s），返回当前快照后开启轮询等待补全
    startPollingIfNeeded()
  }
}

/** 批量重试全部无数据板块（工具条唯一重试入口）：一次传给后端，返回后逐块就地更新；
 *  成功的板块恢复为有评分卡片（38分有值、日期出现），仍失败的维持「-」 */
async function retryFailed() {
  if (retrying.value || !failedIds.value.length) return
  retrying.value = true
  try {
    const res = await retrySectorMa38Scores([...failedIds.value])
    for (const updated of res?.data || []) {
      const merged: SectorMa38IndicatorItem = {
        conceptId: updated.conceptId,
        name: updated.name,
        boardCode: updated.boardCode,
        stockCount: updated.stockCount,
        owned: false,
        indicators: updated.indicators as SectorMa38IndicatorItem['indicators'],
        dataStatus: updated.dataStatus,
        dataSource: updated.dataSource as SectorMa38IndicatorItem['dataSource'],
      }
      const idx = indicators.value.findIndex((it) => it.conceptId === merged.conceptId)
      if (idx >= 0) indicators.value.splice(idx, 1, merged)
      else indicators.value.push(merged)
    }
  } catch {
    ElMessage.error('重试失败，请稍后再试')
  } finally {
    retrying.value = false
    startPollingIfNeeded()
  }
}

/** 后台重算进度轮询：仅读库快照（force=false），不弹 loading、不中断其它交互；
 *  直到无 no_data 板块或达到轮数上限即停止。触发于无评分板块存在时（后台增量累积正在补全）。 */
async function pollSnapshot() {
  try {
    const codes = await holdingCodes()
    const res = await getSectorMa38Indicators(codes, false)
    indicators.value = res.data || []
  } catch {
    /* 轮询失败静默，等下周期再试 */
  }
}

function startPollingIfNeeded() {
  if (pollTimer || !failedIds.value.length || recomputeActive.value) return
  let polled = 0
  recomputeActive.value = true
  pollTimer = setInterval(async () => {
    polled += 1
    await pollSnapshot()
    if (!failedIds.value.length || polled >= POLL_MAX) {
      stopPolling()
    }
  }, POLL_INTERVAL_MS)
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  recomputeActive.value = false
}

/** 读取草稿（非法或空返回 null） */
function readDraft(): number[] | null {
  const raw = localStorage.getItem(DRAFT_KEY)
  if (!raw) return null
  try {
    const ids = JSON.parse(raw)
    return Array.isArray(ids) && ids.length ? ids : null
  } catch {
    return null
  }
}

/** 加载已保存的选中板块 */
async function loadSelection() {
  try {
    const res = await getMonthlySectorSelections()
    selectedIds.value = (res.data || []).map((item) => item.conceptId)
  } catch {
    selectedIds.value = []
  }
}

/** 进入编辑态：有草稿则载入草稿，否则以已保存选择为起点 */
function enterEdit() {
  const draft = readDraft()
  draftIds.value = draft ? [...draft] : [...selectedIds.value]
  draftRestored.value = !!draft
  editing.value = true
}

/** 放弃草稿（只读态提示条按钮） */
function discardDraft() {
  localStorage.removeItem(DRAFT_KEY)
  hasDraft.value = false
}

/** 切换选择（仅编辑态生效，含数量上限校验 + 草稿暂存） */
function handleToggle(row: SectorMa38IndicatorItem) {
  if (!editing.value) return
  if (draftIds.value.includes(row.conceptId)) {
    draftIds.value = draftIds.value.filter((id) => id !== row.conceptId)
  } else {
    if (draftIds.value.length >= MAX_SELECTIONS) {
      ElMessage.warning(`最多只能选择 ${MAX_SELECTIONS} 个投资板块`)
      return
    }
    draftIds.value = [...draftIds.value, row.conceptId]
  }
  saveDraft()
}

/** 草稿暂存到 localStorage（每次选择变化即保存） */
function saveDraft() {
  if (draftIds.value.length) {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draftIds.value))
    hasDraft.value = true
  } else {
    localStorage.removeItem(DRAFT_KEY)
    hasDraft.value = false
  }
}

/** 取消编辑：丢弃草稿并回到已保存状态 */
function handleCancel() {
  discardDraft()
  draftIds.value = []
  draftRestored.value = false
  editing.value = false
}

/** 保存选择（替换式，含 1~5 个校验）；保存成功后留在本页并退出编辑态 */
async function handleSave() {
  if (!draftIds.value.length) {
    ElMessage.warning('请至少选择 1 个投资板块')
    return
  }
  if (draftIds.value.length > MAX_SELECTIONS) {
    ElMessage.warning(`最多只能选择 ${MAX_SELECTIONS} 个投资板块`)
    return
  }
  saving.value = true
  try {
    const res = await saveMonthlySectorSelections({ conceptIds: draftIds.value })
    selectedIds.value = (res.data || []).map((item) => item.conceptId)
    discardDraft()
    draftRestored.value = false
    editing.value = false
    ElMessage.success('保存成功')
  } catch {
    /* 错误已由 request 拦截器提示，保留编辑态便于重试 */
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  // 用户级单一选择，无需初始化月份；草稿存在时由提示条提供「继续编辑 / 放弃」
  hasDraft.value = !!readDraft()
  loadSelection()
  fetchHeat()
  fetchIndicators()
})

onUnmounted(() => {
  stopPolling()
})
</script>

<style scoped>
.sectors {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sectors__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sectors__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sectors__count {
  font-size: 13px;
  color: var(--text-secondary);
}

.sectors__count-num {
  font-size: 16px;
  font-weight: 600;
  color: var(--info);
}

.sectors__sort {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.sectors__sort-label {
  font-size: 13px;
  color: var(--text-secondary);
}

.sectors__sort-select {
  width: 132px;
}

.sectors__draft-alert {
  margin-bottom: 0;
}

.sectors__selected {
  margin-bottom: 12px;
}

.sectors__section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 6px;
  padding-left: 2px;
}

.sectors__draft-body {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.sectors__draft-btns {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sectors__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 6px;
  min-height: 120px;
}

.sectors__loading-tip {
  font-size: 12px;
  color: var(--text-secondary);
  padding: 8px 0;
}

/* 概念板块卡片 */
.sector-card {
  position: relative;
  padding: 7px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-card, #fff);
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.sector-card:hover {
  border-color: var(--info);
}

/* 只读态：不可点选改动，避免误操作 */
.sector-card--readonly {
  cursor: default;
}

.sector-card--readonly:hover {
  border-color: var(--border);
}

.sector-card--selected {
  border-color: var(--info);
  box-shadow: 0 0 0 1px var(--info) inset;
  background: rgba(var(--primary-rgb), 0.06);
}

.sector-card--disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.sector-card__check {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 11px;
  flex-shrink: 0;
}

.sector-card--selected .sector-card__check {
  background: var(--info);
  border-color: var(--info);
}

/* 卡片三行通用行容器 */
.sector-card__row {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* 第一行：板块名称（可点击） + 板块code + 选择器 */
.sector-card__row--head {
  margin-bottom: 5px;
}

.sector-card__name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  cursor: pointer;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sector-card__name:hover {
  color: var(--info);
  text-decoration: underline;
}

.sector-card__code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--bg-fill, #f5f7fa);
  font-family: monospace;
  font-size: 11px;
  flex-shrink: 0;
}

/* 第二行：38分 + 热度 + 成分数 */
.sector-card__row--meta {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--text-secondary);
}

.sector-card__score {
  padding: 0 4px;
  border-radius: 4px;
  background: var(--bg-fill, #f5f7fa);
  font-weight: 600;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.sector-card--readonly .sector-card__score:hover {
  color: var(--info);
}

/* 板块热度：A股红涨绿跌，有效期内积分（可为负） */
.sector-card__heat {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.sector-card__heat.heat-up {
  color: var(--danger, #f56c6c);
}

.sector-card__heat.heat-down {
  color: var(--success, #67c23a);
}

.sector-card__heat.heat-flat {
  color: var(--text-secondary);
}

.sector-card__heat.heat-none {
  color: var(--text-placeholder, #c0c4cc);
  font-weight: 400;
}

.sector-card__count {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-placeholder, #c0c4cc);
  flex-shrink: 0;
}

/* 第三行：综合分 + 更新时间 */
.sector-card__row--foot {
  font-size: 12px;
  color: var(--text-secondary);
}

.sector-card__composite-label {
  color: var(--text-secondary);
}

.sector-card__composite-value {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.sector-card__score-date {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-placeholder, #c0c4cc);
}

.sector-card__score.score-up,
.sector-card__composite-value.score-up {
  color: var(--danger, #f56c6c);
}

.sector-card__score.score-down,
.sector-card__composite-value.score-down {
  color: var(--success, #67c23a);
}

.sector-card__score.score-flat,
.sector-card__composite-value.score-flat {
  color: var(--text-secondary);
}

.sector-card__score.score-none {
  color: var(--text-placeholder, #c0c4cc);
  font-weight: 400;
  cursor: default;
}

/* 无38分板块：38分不可点弹窗，只读态 hover 不按「可点」变蓝 */
.sector-card--readonly .sector-card__score.score-none:hover {
  color: var(--text-placeholder, #c0c4cc);
}

/* 加分项详情弹窗 */
.score-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.score-detail__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 13px;
  color: var(--text-secondary);
}

.score-detail__meta b {
  color: var(--text-primary);
}

.score-detail__date {
  font-size: 12px;
  color: var(--text-placeholder, #c0c4cc);
  margin-left: 2px;
}

.score-detail__tip {
  font-size: 12px;
  color: var(--text-placeholder, #c0c4cc);
  text-align: center;
  margin-top: 6px;
}

/* 表格内 38评分 / 热度评分数值：等宽数字 + 加粗 */
.score-detail__score,
.score-detail__heat {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

/* 分值着色：正红、负绿、0 灰、无值浅灰 */
.score-detail__score.score-up,
.score-detail__heat.heat-up {
  color: var(--danger, #f56c6c);
}

.score-detail__score.score-down,
.score-detail__heat.heat-down {
  color: var(--success, #67c23a);
}

.score-detail__score.score-flat,
.score-detail__heat.heat-flat {
  color: var(--text-secondary);
}

.score-detail__score.score-none,
.score-detail__heat.heat-none {
  color: var(--text-placeholder, #c0c4cc);
  font-weight: 400;
}

/* 38评分悬停明细行（收盘/MA3/MA8 + 5 项评分 + 来源） */
.score-tip__line {
  line-height: 1.6;
  white-space: nowrap;
}

</style>