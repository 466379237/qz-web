<!--
 * 板块38战法评分面板（全部板块网格）
 * 个人复盘「先板块后个股」：进入复盘即加载全部概念板块的38指标与评分并展示。
 * 平铺单一网格，不区分持有/其他分组；全部板块按38总分降序，无评分排后。
 * 点击卡片弹出K线弹窗（弹窗内展示38总分/各评分项/现价/MA3/MA8 + K线图）。
 * 得分来源：后端读库优先（getStoredIndicators）或权威计算；「下一步」时由父组件调用 saveScores 显式落库。
-->

<script setup lang="ts">
defineOptions({ name: 'SectorMa38ScorePanel' })

import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getSectorMa38Indicators, saveSectorMa38Scores, retrySectorMa38Scores } from '@/api/monthlySector'
import type { SectorMa38IndicatorItem } from '@/types'
import SectorMa38KlineDialog from './SectorMa38KlineDialog.vue'

const props = defineProps({
  /** 当前复盘的全部股票（用于取 quantity>0 的当前持仓代码，供给后端用以补充持仓板块） */
  holdings: { type: Array as () => Array<{ stockCode?: string; quantity?: number }>, default: () => [] },
  /** 复盘日期（YYYY-MM-DD）：板块评分与K线均按该日期取数，无数据时后端自动重算到该日 */
  reviewDate: { type: String, default: '' },
})

const loading = ref(false)
const list = ref<SectorMa38IndicatorItem[]>([])
/** 正在重试的板块ID（per-board 独立 loading） */
const retryingId = ref<number | null>(null)

/** 板块K线弹窗状态：visible 控制显隐，activeList 为当前模块列表，currentIndex 为当前卡片下标 */
const klineDialogVisible = ref(false)
const activeList = ref<SectorMa38IndicatorItem[]>([])
const klineCurrentIndex = ref(0)

/** 请求级缓存：同一次复盘（同样的持仓代码串）内复用拉取结果，避免重复查询 */
let cached: { key: string; data: SectorMa38IndicatorItem[] } | null = null

/** 取当前持仓股票代码（quantity>0），随请求传给后端用于补充持仓真实板块 */
function holdingCodes(): string[] {
  return (props.holdings || [])
    .filter((h) => Number(h.quantity) > 0 && h.stockCode)
    .map((h) => h.stockCode as string)
    .filter(Boolean)
}

/** 点击卡片打开K线弹窗，绑定到全部板块列表（键盘左右切换在该列表内循环） */
function openKline(list: SectorMa38IndicatorItem[], row: SectorMa38IndicatorItem) {
  const idx = list.findIndex((it) => it.conceptId === row.conceptId)
  activeList.value = list
  klineCurrentIndex.value = idx >= 0 ? idx : 0
  klineDialogVisible.value = true
}

/** 全部板块排序列表（平铺展示）：有评分（indicators.scores）按38总分降序在前，
 * 无评分排后（38分显示 -）。不丢弃任何板块，保证板块齐全。 */
const scoredList = computed(() => {
  const scored: SectorMa38IndicatorItem[] = []
  for (const it of list.value || []) {
    if (it.dataStatus !== 'no_data') scored.push(it)
  }
  scored.sort((a, b) => (b.indicators?.scores?.total || 0) - (a.indicators?.scores?.total || 0))
  return scored
})

/** 无法获取K线/评分的板块（data_status='no_data'）：独立模块展示，允许手动重试 */
const retryList = computed(() => {
  return (list.value || []).filter((it) => it.dataStatus === 'no_data')
})

/** 单块手动重试：调后端 retryScores 就地更新该板块，成功则移入主网格，仍失败则保持 */
async function retryBoard(conceptId: number) {
  if (retryingId.value != null) return
  retryingId.value = conceptId
  try {
    const res = await retrySectorMa38Scores([conceptId], props.reviewDate || undefined)
    const items = res?.data || []
    const updated = items[0]
    if (!updated) return
    const merged: SectorMa38IndicatorItem = {
      conceptId: updated.conceptId,
      name: updated.name,
      boardCode: updated.boardCode,
      stockCount: updated.stockCount,
      owned: false,
      indicators: updated.indicators as SectorMa38IndicatorItem['indicators'],
      dataStatus: updated.dataStatus,
    }
    const idx = (list.value || []).findIndex((it) => it.conceptId === merged.conceptId)
    if (idx >= 0) list.value.splice(idx, 1, merged)
    else list.value.push(merged)
    // 同步请求级缓存，避免切换后旧值
    if (cached) {
      cached.data = cached.data
        .filter((it) => it.conceptId !== merged.conceptId)
        .concat(merged)
    }
  } catch {
    ElMessage.error('重试失败，请稍后再试')
  } finally {
    retryingId.value = null
  }
}

/** 展示数字：null 显 '-' */
function fmt(v: number | null | undefined, digits = 2): string {
  if (v == null || !Number.isFinite(Number(v))) return '-'
  const num = Number(v).toFixed(digits)
  return v > 0 ? `+${num}` : num
}

/** 分值着色：正红、负绿、0 灰（A股红涨绿跌） */
function scoreCls(v: number | null | undefined): string {
  if (v == null) return 'score-none'
  if (v > 0) return 'score-up'
  if (v < 0) return 'score-down'
  return 'score-flat'
}

async function load() {
  const codes = holdingCodes()
  // 缓存键带复盘日期：切换复盘（不同日期）时不得复用上一份结果
  const cacheKey = `${props.reviewDate}|${codes.join(',')}`
  if (cached?.key === cacheKey) {
    list.value = cached.data
    loading.value = false
    return
  }
  loading.value = true
  try {
    const res = await getSectorMa38Indicators(codes, false, props.reviewDate)
    const data = res.data || []
    // 仅在拿到有效数据时缓存，避免缓存空结果导致后续无法重试
    if (data.length) cached = { key: cacheKey, data }
    list.value = data
  } catch {
    list.value = []
  } finally {
    loading.value = false
  }
}

/** 手动查询：强制后端重算（force=1 绕过后端读库优先，从数据源重新并发计算并落库）。
 * 耗时较长，成功后覆写请求级缓存；失败保留旧数据不中断。 */
async function manualQuery() {
  const codes = holdingCodes()
  // 与 load() 保持同一缓存键口径（含复盘日期）
  const cacheKey = `${props.reviewDate}|${codes.join(',')}`
  loading.value = true
  try {
    const res = await getSectorMa38Indicators(codes, true, props.reviewDate)
    const data = res.data || []
    if (data.length) cached = { key: cacheKey, data }
    list.value = data
  } catch {
    // 强制重算失败：保留当前展示，不置空
  } finally {
    loading.value = false
  }
}

/**
 * 页面打开即预加载：holdings/reviewDate 就绪后立即拉取板块38评分（不等进入环节2才发起分析），
 * 用户在环节1（渠道商确认）期间分析已在后台完成，进入环节2直接展示；
 * 请求级缓存按 reviewDate|codes 去重，数据重复触发不会重复请求
 */
watch(
  () => [props.holdings?.length, props.reviewDate],
  () => {
    if (props.reviewDate && (props.holdings?.length ?? 0) > 0) load()
  },
  { immediate: true },
)

/** 组装落库 payload（与后端 saveScores 字段口径一致；仅取有评分的板块） */
function buildSavePayload() {
  const items: Array<{
    conceptId: number
    conceptName: string
    conceptCode?: string | null
    totalScore: number
    goldenCross?: number | null
    trend?: number | null
    trendScope?: number | null
    newHighLow?: number | null
    highLow?: number | null
    closePrice?: number | null
    ma3?: number | null
    ma8?: number | null
    diffPct?: number | null
  }> = []
  // 落库日期与读取口径一致：优先复盘日期，保证「下一步」回存不另建一批无K线的日期行
  let tradeDate: string | null = props.reviewDate || null
  for (const it of list.value || []) {
    const s = it.indicators?.scores
    if (!s) continue
    if (!tradeDate && it.indicators?.tradeDate) tradeDate = it.indicators.tradeDate
    items.push({
      conceptId: it.conceptId,
      conceptName: it.name,
      conceptCode: it.boardCode ?? null,
      totalScore: s.total,
      goldenCross: s.goldenCross,
      trend: s.trend,
      trendScope: s.trendScope,
      newHighLow: s.newHighLow,
      highLow: s.highLow,
      closePrice: it.indicators?.close,
      ma3: it.indicators?.ma3,
      ma8: it.indicators?.ma8,
      diffPct: it.indicators?.diffPct,
    })
  }
  if (!tradeDate || !items.length) return null
  return { tradeDate, items }
}

/** 显式落库（best-effort）：由父组件「下一步」调用；失败静默，后端计算路径落库为兜底 */
async function saveScores() {
  const payload = buildSavePayload()
  if (!payload) return
  try {
    await saveSectorMa38Scores(payload)
  } catch {
    /* 落库失败不阻断复盘流程（后端已有兜底落库） */
  }
}

defineExpose({ saveScores })
</script>

<template>
  <div class="sector-ma38-panel">
    <!-- 工具条：标题 + 「手动查询」（强制重算绕过读库优先） -->
    <div class="sector-ma38-toolbar">
      <span class="sector-ma38-title">全部板块 38 评分</span>
      <el-button size="small" :loading="loading" @click="manualQuery">
        手动查询
      </el-button>
    </div>

    <!-- 全部板块：平铺单一网格，按38总分降序 -->
    <div v-loading="loading" class="panel-body">
      <!-- 计算中的提示：避免进入板块分析长时间无提示死转 -->
      <div v-if="loading" class="sector-loading-tip">
        板块数据计算中，通常需几十秒，请稍候…
      </div>

      <div v-if="scoredList.length" class="sector-grid">
        <div
          v-for="row in scoredList"
          :key="row.conceptId"
          class="sector-card"
          @click="openKline(scoredList, row)"
        >
          <div class="sector-card__name">{{ row.name }}</div>
          <div class="sector-card__meta">
            <span v-if="row.boardCode" class="sector-card__code">{{ row.boardCode }}</span>
            <span class="sector-card__count">{{ row.stockCount }} 只成分</span>
            <span class="sector-card__score" :class="scoreCls(row.indicators?.scores?.total)">
              38分 {{ fmt(row.indicators?.scores?.total, 1) }}
            </span>
          </div>
        </div>
      </div>
      <el-empty v-else-if="!loading && !retryList.length" description="暂无板块38评分数据（板块日K拉取失败或无评分）" :image-size="60" />

      <!-- 无法获取数据的板块：独立模块展示，允许单块手动重试 -->
      <div v-if="retryList.length" class="sector-retry">
        <div class="sector-retry__title">无法获取数据，可手动重试</div>
        <div class="sector-retry__list">
          <div v-for="row in retryList" :key="row.conceptId" class="sector-retry__row">
            <span class="sector-retry__name">{{ row.name }}</span>
            <el-button
              size="small"
              :loading="retryingId === row.conceptId"
              :disabled="retryingId != null && retryingId !== row.conceptId"
              @click="retryBoard(row.conceptId)"
            >
              重试
            </el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- 点击卡片弹出的K线弹窗：按「板块列表+索引」驱动，支持键盘左右切换（在全部板块内循环） -->
    <SectorMa38KlineDialog
      v-model="klineDialogVisible"
      :sectors="activeList"
      v-model:index="klineCurrentIndex"
      :review-date="reviewDate"
    />
  </div>
</template>

<style scoped>
.sector-ma38-panel {
  margin-bottom: 6px;
}
/* 工具条：标题居左、按钮居右 */
.sector-ma38-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.sector-ma38-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}
.panel-body {
  padding: 2px 0;
}

/* 板块卡片网格（参考 views/investment/MonthSectors.vue 的 sector-card 样式） */
.sector-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 6px;
}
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
.sector-card__name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: 6px;
}
.sector-card__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
.sector-card__code {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--bg-fill, #f5f7fa);
  font-family: monospace;
}
.sector-card__count {
  color: var(--text-secondary);
}
.sector-card__score {
  margin-left: auto;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--bg-fill, #f5f7fa);
  font-weight: 600;
  cursor: default;
  font-variant-numeric: tabular-nums;
}
/* 38分着色：A股红涨绿跌 */
.sector-card__score.score-up {
  color: var(--danger, #f56c6c);
}
.sector-card__score.score-down {
  color: var(--success, #67c23a);
}
.sector-card__score.score-flat {
  color: var(--text-secondary);
}
.sector-card__score.score-none {
  color: var(--text-placeholder, #c0c4cc);
  font-weight: 400;
}
/* 计算中的提示：进入板块分析时避免无提示死转 */
.sector-loading-tip {
  padding: 6px 2px;
  font-size: 13px;
  color: var(--text-secondary);
}
/* 无法获取数据板块（可手动重试）独立模块 */
.sector-retry {
  margin-top: 10px;
  border-top: 1px dashed var(--border);
  padding-top: 8px;
}
.sector-retry__title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-secondary);
  margin-bottom: 6px;
}
.sector-retry__list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sector-retry__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 6px;
  border-radius: 6px;
  background: var(--bg-fill, #f5f7fa);
}
.sector-retry__name {
  font-size: 13px;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>