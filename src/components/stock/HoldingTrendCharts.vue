<!--
 * HoldingTrendCharts 持仓趋势图表共享组件
 * 包含「K线图（股价趋势）」和「盈亏趋势图」两个折叠卡片
 * 供 holding-detail 页面和 PersonalReview 页面共用，实现"改一处两边同步"
-->
<template>
  <!-- K线图（股价趋势，东方财富日K OHLC，红涨绿跌） -->
  <div class="collapse-card">
    <div class="collapse-card__header" @click="toggleSection('stockPriceChart')">
      <span class="collapse-card__title">K线图（股价趋势）</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.stockPriceChart }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.stockPriceChart" class="collapse-card__body">
        <div v-if="klineOption" class="stock-price-chart">
          <VChart :option="klineOption" autoresize style="height: 280px;" />
        </div>
        <el-empty v-else description="暂无K线数据" :image-size="60" />
      </div>
    </el-collapse-transition>
  </div>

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
})

/** 各折叠卡片展开/收起状态 */
const sectionCollapseMap = reactive({
  stockPriceChart: props.defaultExpanded,
  drawdownChart: props.defaultExpanded,
})

/** 切换折叠卡片展开/收起 */
function toggleSection(key) {
  sectionCollapseMap[key] = !sectionCollapseMap[key]
}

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
})
</script>

<style scoped>
/* ===== 自定义折叠卡片（与 PersonalReview 视觉一致） ===== */
.collapse-card {
  margin-top: 16px;
  border: 1px solid var(--border, #ebeef5);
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
  padding: 10px 16px;
  background: #f5f7fa;
  cursor: pointer;
  user-select: none;
}

.collapse-card__title {
  font-size: 14px;
  font-weight: 600;
}

.collapse-card__arrow {
  transition: transform 0.25s;
  font-size: 14px;
}

.collapse-card__arrow.is-expanded {
  transform: rotate(180deg);
}

.collapse-card__body {
  padding: 16px;
}

/* ===== 图表容器 ===== */
.drawdown-chart,
.stock-price-chart {
  width: 100%;
}
</style>
