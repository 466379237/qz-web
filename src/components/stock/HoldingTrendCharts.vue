<!--
 * HoldingTrendCharts 持仓趋势图表共享组件
 * 包含「K线图（股价趋势+技术指标）」「筹码峰」「盈亏趋势图」三个折叠卡片
 * 供 holding-detail 页面和 PersonalReview 页面共用，实现"改一处两边同步"
 * 注意：复盘页外层 KlineChartCard 卡片标题为「指标图」，本组件内部标题保持「K线图」，避免同名重复
-->
<template>
  <!-- K线图（蜡烛图+参考线，BOLL/MACD/KDJ/SKDJ/成交量按需展开） -->
  <div class="collapse-card">
    <div class="collapse-card__header" @click="toggleSection('stockPriceChart')">
      <div class="collapse-card__title-group">
        <span class="collapse-card__title">K线图</span>
        <el-tag size="small" type="info" effect="plain" @click.stop>技术指标仅供参考</el-tag>
        <!-- 渠道商参考信息：调入区间 / 止损区间 / 仓位（有值才展示，渠道商来源股票由策略配置录入） -->
        <div v-if="channelInfoTags.length" class="channel-info" @click.stop>
          <el-tag v-for="tag in channelInfoTags" :key="tag.label" size="small" :type="tag.type" effect="plain">
            {{ tag.label }} {{ tag.text }}
          </el-tag>
        </div>
      </div>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.stockPriceChart }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.stockPriceChart" class="collapse-card__body">
        <div v-if="klineOption" class="stock-price-chart">
          <div class="chart-toolbar" @click.stop>
            <span class="chart-toolbar__label">指标参考</span>
            <span class="chart-toolbar__hint">按需展开指标参考</span>
            <el-checkbox v-model="indicatorVisibility.volume" label="成交量" />
            <el-checkbox v-model="indicatorVisibility.boll" label="BOLL" />
            <el-checkbox v-model="indicatorVisibility.macd" label="MACD" />
            <el-checkbox v-model="indicatorVisibility.kdj" label="KDJ" />
            <el-checkbox v-model="indicatorVisibility.skdj" label="SKDJ" />
          </div>
          <VChart :option="klineOption" autoresize :style="{ height: `${klineChartHeight}px` }" />
        </div>
        <el-empty v-else description="暂无K线数据" :image-size="60" />
      </div>
    </el-collapse-transition>
  </div>

  <!-- 筹码峰（后端估算分布 + 阶段判断标签），默认展开 -->
  <ChipDistributionCard
    :stock-code="stockCode"
    :default-expanded="true"
  />

  <!-- 盈亏趋势图 -->
  <div class="collapse-card">
    <div class="collapse-card__header" @click="toggleSection('drawdownChart')">
      <span class="collapse-card__title">盈亏趋势</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.drawdownChart }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.drawdownChart" class="collapse-card__body">
        <div v-if="drawdownChartOption" class="drawdown-chart">
          <VChart :option="drawdownChartOption" autoresize style="height: 280px;" />
        </div>
        <el-empty v-else description="暂无足够盈亏数据" :image-size="60" />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
import { reactive, computed, toRef } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import VChart from 'vue-echarts'
import 'echarts'
import { useHoldingTrendCharts } from '@/composables/useHoldingTrendCharts'
import ChipDistributionCard from './ChipDistributionCard.vue'

const props = defineProps({
  /** 快照历史数组（holding_snapshots 原始数据，盈亏趋势图使用） */
  snapshots: {
    type: Array,
    default: () => [],
  },
  /** 股票代码（K线图数据源，东方财富日K OHLC） */
  stockCode: {
    type: String,
    default: '',
  },
  /** 成本价（用于参考线和盈亏换算） */
  costPrice: {
    type: [Number, null],
    default: null,
  },
  /** 持仓数量（用于盈亏金额换算） */
  quantity: {
    type: [Number, null],
    default: null,
  },
  /** 警戒价格 */
  warningPrice: {
    type: [Number, null],
    default: null,
  },
  /** 撤离价格 */
  withdrawalPrice: {
    type: [Number, null],
    default: null,
  },
  /** 是否盈利模式（null 时走兜底逻辑） */
  isProfit: {
    type: [Boolean, null],
    default: null,
  },
  /** 图表默认显示天数（常用配置统一控制） */
  chartDisplayDays: {
    type: Number,
    default: 30,
  },
  /** 折叠卡片默认是否展开 */
  defaultExpanded: {
    type: Boolean,
    default: true,
  },
  /** 渠道商调入价格区间（如 "10.50-12.80"，渠道商来源股票由策略配置录入） */
  channelBuyRange: {
    type: String,
    default: '',
  },
  /** 渠道商建议止损区间（如 "9.50-10.00"） */
  channelStopLossRange: {
    type: String,
    default: '',
  },
  /** 渠道商建议仓位（如 "30%"） */
  channelPosition: {
    type: String,
    default: '',
  },
  /** 当前轮开仓日期（YYYY-MM-DD，盈亏趋势图仅显示本轮快照；空则不过滤显示全部） */
  startDate: {
    type: String,
    default: '',
  },
})

/** 各折叠卡片展开/收起状态 */
const sectionCollapseMap = reactive({
  stockPriceChart: props.defaultExpanded,
  drawdownChart: props.defaultExpanded,
})

/** 技术指标可见性（默认均隐藏，切换股票时保持；成交量默认显示） */
const indicatorVisibility = reactive({
  volume: true,
  boll: false,
  macd: false,
  kdj: false,
  skdj: false,
})

/** K 线图动态高度：主图 360px，成交量/MACD/KDJ/SKDJ 每个副图 +110px，上限 520px */
const klineChartHeight = computed(() => {
  const subCount = (indicatorVisibility.volume ? 1 : 0)
    + (indicatorVisibility.macd ? 1 : 0)
    + (indicatorVisibility.kdj ? 1 : 0)
    + (indicatorVisibility.skdj ? 1 : 0)
  return Math.min(360 + subCount * 110, 520)
})

/** 切换折叠卡片展开/收起 */
function toggleSection(key) {
  sectionCollapseMap[key] = !sectionCollapseMap[key]
}

/**
 * 渠道商参考信息标签（任一值非空即展示）
 * 标签配色：调入=红(danger，买入语义) / 止损=橙(warning) / 仓位=蓝(info)
 */
const channelInfoTags = computed(() => {
  const tags = []
  if (props.channelBuyRange) tags.push({ label: '调入', text: props.channelBuyRange, type: 'danger' })
  if (props.channelStopLossRange) tags.push({ label: '止损', text: props.channelStopLossRange, type: 'warning' })
  if (props.channelPosition) tags.push({ label: '仓位', text: props.channelPosition, type: 'info' })
  return tags
})

/** 使用共享 composable 计算图表 option（用 toRef 保持响应式） */
const { drawdownChartOption, klineOption } = useHoldingTrendCharts({
  snapshots: toRef(props, 'snapshots'),
  stockCode: toRef(props, 'stockCode'),
  costPrice: toRef(props, 'costPrice'),
  quantity: toRef(props, 'quantity'),
  warningPrice: toRef(props, 'warningPrice'),
  withdrawalPrice: toRef(props, 'withdrawalPrice'),
  isProfit: toRef(props, 'isProfit'),
  chartDisplayDays: toRef(props, 'chartDisplayDays'),
  channelStopLossRange: toRef(props, 'channelStopLossRange'),
  startDate: toRef(props, 'startDate'),
  indicatorVisibility,
})
</script>

<style scoped>
/* ===== 自定义折叠卡片（与 PersonalReview 视觉一致） ===== */
.collapse-card {
  margin-top: 8px;
  border: 1px solid var(--border, var(--border));
  border-radius: 6px;
  overflow: hidden;
}

.collapse-card:first-child {
  margin-top: 0;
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

.collapse-card__title {
  font-size: 14px;
  font-weight: 600;
}

/* 标题 + 渠道商标签组（左对齐组合） */
.collapse-card__title-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* 渠道商参考信息标签组（调入/止损/仓位） */
.channel-info {
  display: flex;
  align-items: center;
  gap: 6px;
}

.collapse-card__arrow {
  transition: transform 0.25s;
  font-size: 14px;
}

.collapse-card__arrow.is-expanded {
  transform: rotate(180deg);
}

.collapse-card__body {
  padding: 8px;
}

/* ===== 图表容器 ===== */
.drawdown-chart,
.stock-price-chart {
  width: 100%;
}

/* 指标工具栏 */
.chart-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 8px;
  margin-bottom: 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border, var(--border));
}

.chart-toolbar__label {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary, var(--text-primary));
}

.chart-toolbar__hint {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}
</style>
