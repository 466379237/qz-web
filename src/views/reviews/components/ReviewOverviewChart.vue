<!--
 * ReviewOverviewChart 个人复盘「价格 / 盈亏」合并主图
 * 一张图同时承载日K、成本/警戒/撤离参考线、MA3/MA8/BOLL、成交量副图、右轴持有股数与3/8/20天平均持股线，
 * 并可切到盈亏维度（本轮快照盈亏 + 红绿分段着色），替代原先「K线图」与「盈亏趋势」两张独立图。
 * 左轴始终单量纲（价格 ¥ 或盈亏 ¥），右轴固定股数；option 构建在 useReviewOverviewChart，
 * 本组件只负责维度切换、图例勾选与图表容器（图例勾选状态持久化在 useReviewChartPrefs）。
-->
<template>
  <div v-loading="klineLoading" class="review-overview-chart">
    <div class="overview-toolbar" @click.stop>
      <el-radio-group v-model="modeRef" size="small">
        <el-radio-button value="price">价格 ¥</el-radio-button>
        <el-radio-button value="pnl" :disabled="!hasSnapshot">盈亏 ¥</el-radio-button>
      </el-radio-group>
      <!-- 无本轮快照时明确提示，避免用户以为按钮坏了 -->
      <span v-if="!hasSnapshot" class="overview-toolbar__hint">暂无快照</span>
      <span class="overview-toolbar__divider" />
      <!-- 成交量/MA/BOLL 只对价格模式生效，盈亏模式置灰避免误解 -->
      <el-checkbox v-model="prefs.volume" :disabled="isPnl" label="成交量" />
      <el-checkbox v-model="prefs.ma3" :disabled="isPnl" label="MA3" />
      <el-checkbox v-model="prefs.ma8" :disabled="isPnl" label="MA8" />
      <el-checkbox v-model="prefs.boll" :disabled="isPnl" label="BOLL" />
      <el-checkbox v-model="prefs.refs" label="参考线" />
      <el-checkbox v-model="prefs.quantity" label="持股数" />
      <!-- 平均周期仅在显示持股数时有意义；切换后均值线同步重算 -->
      <template v-if="prefs.quantity">
        <span class="overview-toolbar__avg-label">平均周期</span>
        <el-radio-group
          v-model="prefs.quantityAvgDays"
          size="small"
          class="overview-toolbar__avg-days"
          aria-label="平均持股周期"
        >
          <el-radio-button v-for="days in quantityAvgDayOptions" :key="days" :value="days">
            {{ days }}天
          </el-radio-button>
        </el-radio-group>
      </template>
    </div>
    <VChart
      v-if="chartOption"
      :option="chartOption"
      autoresize
      :style="{ height: `${OVERVIEW_CHART_HEIGHT}px` }"
      @datazoom="setZoom"
    />
    <el-empty v-else-if="!klineLoading" description="暂无K线数据" :image-size="60" />
  </div>
</template>

<script setup>
defineOptions({ name: 'ReviewOverviewChart' })

import { computed, toRef } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import { useReviewOverviewChart, OVERVIEW_CHART_HEIGHT } from '@/composables/useReviewOverviewChart'
import { useReviewChartPrefs } from '@/composables/useReviewChartPrefs'
import { QUANTITY_AVG_DAY_OPTIONS } from '@/constants/stockIndicator'

const props = defineProps({
  /** 股票代码（日K数据源） */
  stockCode: {
    type: String,
    default: '',
  },
  /** 快照历史（holding_snapshots） */
  snapshots: {
    type: Array,
    default: () => [],
  },
  /** 本轮开仓日期（仅保留本轮快照；空则不过滤） */
  startDate: {
    type: String,
    default: '',
  },
  // 以下价格/数量后端可能返回字符串（如 "30.830"），故同时接受 Number/String，
  // 换算前统一走 Number()，避免每次进页都刷 prop 类型告警
  /** 成本价（参考线与盈亏换算） */
  costPrice: {
    type: [Number, String],
    default: null,
  },
  /** 持仓数量（盈亏换算基准） */
  quantity: {
    type: [Number, String],
    default: null,
  },
  /** 警戒价格 */
  warningPrice: {
    type: [Number, String],
    default: null,
  },
  /** 撤离价格 */
  withdrawalPrice: {
    type: [Number, String],
    default: null,
  },
  /** 盈亏模式默认显示的快照条数（常用配置） */
  chartDisplayDays: {
    type: Number,
    default: 30,
  },
})

/** 平均持股周期选项：3/8/20 个交易日 */
const quantityAvgDayOptions = QUANTITY_AVG_DAY_OPTIONS

/** 图例/维度/副图高度偏好（localStorage 持久化） */
const { prefs } = useReviewChartPrefs()

const { chartOption, klineLoading, hasSnapshot, setZoom } = useReviewOverviewChart({
  stockCode: toRef(props, 'stockCode'),
  snapshots: toRef(props, 'snapshots'),
  startDate: toRef(props, 'startDate'),
  costPrice: toRef(props, 'costPrice'),
  quantity: toRef(props, 'quantity'),
  warningPrice: toRef(props, 'warningPrice'),
  withdrawalPrice: toRef(props, 'withdrawalPrice'),
  chartDisplayDays: toRef(props, 'chartDisplayDays'),
  prefs,
})

/**
 * 维度双向绑定：
 * - get：无本轮快照时始终显示「价格」，即使用户上次停在盈亏模式（切到有快照的股票会自动回到盈亏）
 * - set：只切维度，不清空缩放——价格/盈亏的缩放区间分别记忆，切回来仍是上次窗口
 */
const modeRef = computed({
  get: () => (prefs.mode === 'pnl' && hasSnapshot.value ? 'pnl' : 'price'),
  set: (value) => {
    prefs.mode = value
  },
})

/** 当前是否盈亏维度 */
const isPnl = computed(() => modeRef.value === 'pnl')
</script>

<style scoped>
.review-overview-chart {
  width: 100%;
}

/* 工具栏：维度切换 + 图例勾选同排，窄屏自动换行 */
.overview-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-bottom: 4px;
}

.overview-toolbar__hint {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

/* 维度与图例之间的分隔线（薄，不抢视觉） */
.overview-toolbar__divider {
  width: 1px;
  height: 16px;
  background: var(--border, #dcdfe6);
}

/* 平均持股周期：与左侧持股数勾选框成组，缩小间距避免工具栏过散 */
.overview-toolbar__avg-label {
  margin-left: 2px;
  font-size: 12px;
  color: var(--text-secondary, #606266);
}

.overview-toolbar__avg-days {
  margin-left: -4px;
}
</style>
