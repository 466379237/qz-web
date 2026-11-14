<!--
 * ChipDistributionCard 筹码峰卡片
 * 展示股票筹码分布横向条形图（获利盘红/套牢盘蓝）+ 阶段判断标签与依据
 * 支持历史回溯：日期下拉切换历史快照，展示该日筹码峰 + 阶段 + 股东户数，并对比今日关键指标
 * 数据由后端三角分布衰减估算并自动按日落库（GET /holdings/chip-distribution/:code /history/:code）
-->
<template>
  <div class="collapse-card">
    <div class="collapse-card__header" @click="expanded = !expanded">
      <div class="collapse-card__title-group">
        <span class="collapse-card__title">筹码峰</span>
        <el-tag v-if="displayStageLabel" size="small" :type="displayStageTagType" effect="dark" @click.stop>
          {{ displayStageLabel }}
        </el-tag>
        <!-- 一句话依据：超长省略，悬停看全部理由 -->
        <el-tooltip
          v-if="displayStageReasons.length"
          :content="displayStageReasons.join('；')"
          placement="top"
          :show-after="300"
        >
          <span class="chip-stage-reason" @click.stop>{{ displayStageReason }}</span>
        </el-tooltip>
      </div>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': expanded }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="expanded" class="collapse-card__body">
        <!-- 历史日期下拉 + 播放按钮（有快照时展示）+ 副图展开（仅个人复盘传入更矮高度时出现） -->
        <div v-if="historyDates.length || expandable" class="chip-toolbar">
          <template v-if="historyDates.length">
            <span class="chip-toolbar__label">回溯</span>
            <el-select
              :model-value="selectedDate"
              size="small"
              placeholder="选择历史日期"
              style="width: 180px"
              @change="handleDateChange"
            >
              <el-option :value="''" label="最新(今日)" />
              <el-option v-for="d in historyDates" :key="d" :value="d" :label="formatDate(d)" />
            </el-select>
            <!-- 播放/暂停：从最早期快照逐日推进到最新(今日) -->
            <el-button
              link
              size="small"
              :icon="isPlaying ? VideoPause : VideoPlay"
              :disabled="!canPlayBack"
              @click="togglePlay"
            >
              {{ isPlaying ? '暂停' : '播放' }}
            </el-button>
          </template>
          <!-- 展开/收起：210 ↔ 320，状态与主图图例偏好一起持久化 -->
          <el-button
            v-if="expandable"
            link
            size="small"
            class="chip-toolbar__expand"
            @click="toggleChartHeight"
          >
            {{ prefs.chipExpanded ? '收起' : '展开' }}
          </el-button>
        </div>
        <div v-if="chipOption" class="chip-chart">
          <VChart :option="displayOption" autoresize :style="{ height: `${chartHeightValue}px` }" />
          <div v-if="displayedDistribution" class="chip-metrics">
            <span>获利比例：<b :class="displayedDistribution.profitRatio >= 50 ? 'chip-metrics--profit' : 'chip-metrics--loss'">{{ displayedDistribution.profitRatio }}%</b></span>
            <span>筹码平均成本：<b>¥{{ formatPrice(displayedDistribution.avgCost, stockCode) }}</b></span>
            <span v-if="costPrice != null">我的成本：<b class="chip-metrics--cost">¥{{ formatPrice(costPrice, stockCode) }}</b></span>
            <span>主峰价位：<b>¥{{ formatPrice(displayedDistribution.peakPrice, stockCode) }}</b></span>
            <span>90%集中度：<b>{{ displayedDistribution.concentration90 }}%</b></span>
            <span v-if="displayHolderInfo">股东户数：<b>{{ formatWan(displayHolderInfo.holderNum) }}</b><span class="chip-metrics__sub" v-if="displayHolderInfo.holderDataDate">（{{ displayHolderInfo.holderDataDate }}）</span></span>
          </div>
          <!-- 历史对比行：选中历史 vs 今日/最新 -->
          <div v-if="isViewingHistory && metricDeltas.length" class="chip-compare">
            <div class="chip-compare__title">对比今日（{{ latestSnapshot ? formatDate(latestSnapshot.snapshotDate) : '最新' }}）</div>
            <div v-for="m in metricDeltas" :key="m.key" class="chip-compare__item">
              <span class="chip-compare__label">{{ m.label }}</span>
              <span class="chip-compare__val">{{ formatMetric(m) }}</span>
              <span v-if="m.diff != null" :class="diffClass(m.diff)" class="chip-compare__delta">
                {{ formatDelta(m) }}
              </span>
              <span v-else class="chip-compare__delta chip-compare__delta--none">-</span>
            </div>
          </div>
        </div>
        <el-empty v-else description="暂无筹码数据" :image-size="60" />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
import { ref, computed, toRef, onUnmounted } from 'vue'
import { ArrowDown, VideoPlay, VideoPause } from '@element-plus/icons-vue'
import VChart from 'vue-echarts'
import 'echarts'
import { useChipDistribution } from '@/composables/useChipDistribution'
import { useReviewChartPrefs } from '@/composables/useReviewChartPrefs'
import { formatPrice } from '@/utils/format'

defineOptions({ name: 'ChipDistributionCard' })

const props = defineProps({
  /** 股票代码（筹码分布数据源） */
  stockCode: {
    type: String,
    default: '',
  },
  /** 折叠卡片默认是否展开 */
  defaultExpanded: {
    type: Boolean,
    default: false,
  },
  /** 真实成本（摊入持股成本+时间成本后的每股成本），有值时图表成本线与「我的成本」指标用它
   *  后端可能返回字符串（如 "30.830"），故兼容 Number/String，内部统一 Number() 后使用 */
  costPrice: {
    type: [Number, String],
    default: null,
  },
  /** 图表高度（px）：默认 320 保持其他页面原样；个人复盘合并主图下传 210，可展开回 320 */
  chartHeight: {
    type: Number,
    default: 320,
  },
})

const expanded = ref(props.defaultExpanded)

// ===== 副图高度：只有外部传了更矮高度（个人复盘 210）才提供「展开」入口 =====
const { prefs } = useReviewChartPrefs()

/** 是否允许展开：默认 320 的页面没有可展开空间，不显示按钮，行为与改造前一致 */
const expandable = computed(() => props.chartHeight < 320)

/** 实际渲染高度：展开态固定 320，否则用调用方传入的高度 */
const chartHeightValue = computed(() => (expandable.value && prefs.chipExpanded ? 320 : props.chartHeight))

/** 展开/收起切换（写入共享偏好，刷新后保持） */
function toggleChartHeight() {
  prefs.chipExpanded = !prefs.chipExpanded
}

// 传 toRef 保持响应式：股票切换时 useChipDistribution 内 watch 可随 prop 变化重新拉取当前股票筹码数据与历史
const {
  chipOption,
  displayedDistribution,
  displayOption,
  displayStageLabel,
  displayStageTagType,
  displayStageReason,
  displayStageReasons,
  displayHolderInfo,
  historyDates,
  selectedDate,
  latestSnapshot,
  isViewingHistory,
  metricDeltas,
  selectDate,
} = useChipDistribution({ stockCode: toRef(props, 'stockCode'), userCost: toRef(props, 'costPrice') })

// ===== 播放功能：从最早期快照逐日推进到最新(今日) =====
/** 是否正在播放 */
const isPlaying = ref(false)
/** 播放定时器句柄 */
let playTimer = null
/** 每帧间隔（毫秒）：约 0.66 帧/秒，慢速播放便于观察峰形迁移 */
const PLAY_INTERVAL_MS = 1520

/** 历史日期升序（最早期→最新），播放按此推进 */
const ascendingDates = computed(() => historyDates.value.slice().sort())
/** 至少 2 个快照才支持播放，否则禁用按钮 */
const canPlayBack = computed(() => ascendingDates.value.length > 1)

/** 播放/暂停切换 */
function togglePlay() {
  if (isPlaying.value) stopPlayback()
  else startPlayback()
}

/** 开始播放：从当前选中日期之后继续，否则从最早开始 */
function startPlayback() {
  if (!canPlayBack.value) return
  const dates = ascendingDates.value
  isPlaying.value = true
  let idx = 0
  const cur = selectedDate.value
  if (cur && dates.includes(cur)) idx = dates.indexOf(cur) + 1
  if (idx >= dates.length) idx = 0 // 已在最新/结尾则回到最早重新播放
  selectDate(dates[idx]) // 立即跳到当前帧
  playTimer = setInterval(() => {
    idx += 1
    if (idx >= dates.length) {
      // 播到最新，停在今日
      stopPlayback()
      return
    }
    selectDate(dates[idx])
  }, PLAY_INTERVAL_MS)
}

/** 停止播放：清除定时器，保留当前选中日期 */
function stopPlayback() {
  if (playTimer) {
    clearInterval(playTimer)
    playTimer = null
  }
  isPlaying.value = false
}

// 组件卸载时清理定时器，避免内存泄漏
onUnmounted(stopPlayback)

/** 日期下拉切换：先停止播放再加载历史快照（'' 回到最新/今日） */
function handleDateChange(value) {
  stopPlayback()
  selectDate(value || '')
}

/** YYYY-MM-DD → MM-DD 紧凑展示 */
function formatDate(date) {
  if (!date) return '-'
  return date.length >= 10 ? date.slice(5, 10) : date
}

/** 万/亿级数字格式化 */
function formatWan(n) {
  if (n == null) return '-'
  const v = Number(n)
  if (v === 0) return '0'
  if (Math.abs(v) >= 1e8) return `${(v / 1e8).toFixed(2)}亿`
  if (Math.abs(v) >= 1e4) return `${(v / 1e4).toFixed(2)}万`
  return String(v)
}

/** 指标值展示（元/百分数/户数按定义） */
function formatMetric(m) {
  if (m.selectedValue == null) return '-'
  if (m.display === 'wan') return formatWan(m.selectedValue)
  if (m.suffix) return `${m.selectedValue.toFixed(m.decimal)}${m.suffix}`
  return `¥${m.selectedValue.toFixed(m.decimal)}`
}

/** 差值展示：带符号（红涨绿跌，负=下跌用绿） */
function formatDelta(m) {
  if (m.diff == null) return '-'
  const sign = m.diff > 0 ? '+' : ''
  let val
  if (m.display === 'wan') {
    val = `${sign}${(m.diff / 1e4).toFixed(2)}万`
  } else if (m.suffix) {
    val = `${sign}${m.diff.toFixed(m.decimal)}${m.suffix}`
  } else {
    val = `${sign}¥${m.diff.toFixed(m.decimal)}`
  }
  if (m.diffPct != null) val += `(${m.diffPct > 0 ? '+' : ''}${m.diffPct.toFixed(1)}%)`
  return val
}

/** 差值颜色：>0 红（涨）、<0 绿（跌） */
function diffClass(diff) {
  if (diff > 0) return 'chip-compare__delta--up'
  if (diff < 0) return 'chip-compare__delta--down'
  return 'chip-compare__delta--none'
}
</script>

<style scoped>
/* ===== 折叠卡片（与 HoldingTrendCharts 视觉一致） ===== */
.collapse-card {
  margin-top: 8px;
  border: 1px solid var(--border, var(--border));
  border-radius: 6px;
  overflow: hidden;
}

.collapse-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 8px;
  background: #f5f7fa;
  cursor: pointer;
  user-select: none;
}

.collapse-card__title-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.collapse-card__title {
  font-size: 14px;
  font-weight: 600;
  flex-shrink: 0;
}

.collapse-card__arrow {
  transition: transform 0.25s;
  font-size: 14px;
  flex-shrink: 0;
}

.collapse-card__arrow.is-expanded {
  transform: rotate(180deg);
}

.collapse-card__body {
  padding: 8px;
}

/* 阶段一句话依据（省略号防溢出） */
.chip-stage-reason {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.chip-chart {
  width: 100%;
}

/* 历史回溯工具栏 */
.chip-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.chip-toolbar__label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  flex-shrink: 0;
}

/* 展开按钮靠右，不与历史日期下拉/播放混在一起 */
.chip-toolbar__expand {
  margin-left: auto;
}

/* 指标行 */
.chip-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border, var(--border));
  font-size: 12px;
  color: var(--text-secondary, #606266);
}

.chip-metrics b {
  color: var(--text-primary, #303133);
}

.chip-metrics__sub {
  color: var(--text-third, #909399);
}

.chip-metrics--profit {
  color: #f56c6c;
}

.chip-metrics--loss {
  color: #409eff;
}

/* 我的成本：真实成本（含持股+时间成本），弱化蓝色以区别于筹码口径 */
.chip-metrics--cost {
  color: #e6a23c;
}

/* 历史对比行 */
.chip-compare {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--border, var(--border));
  font-size: 12px;
  color: var(--text-secondary, #606266);
}

.chip-compare__title {
  font-weight: 600;
  margin-bottom: 4px;
  color: var(--text-primary, #303133);
}

.chip-compare__item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 1px 0;
}

.chip-compare__label {
  width: 72px;
  flex-shrink: 0;
  color: var(--text-secondary, #909399);
}

.chip-compare__val {
  min-width: 64px;
}

.chip-compare__delta {
  font-variant-numeric: tabular-nums;
}

.chip-compare__delta--up {
  color: #f56c6c;
}

.chip-compare__delta--down {
  color: #409eff;
}

.chip-compare__delta--none {
  color: var(--text-third, #c0c4cc);
}
</style>