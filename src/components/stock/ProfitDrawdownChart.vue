<!--
 * ProfitDrawdownChart 盈亏趋势图公共组件
 * 基于快照历史（holding_snapshots）绘制盈亏/价格趋势 + 警戒线/撤离线
 * 计算逻辑复用 useHoldingTrendCharts（drawdownChartOption）
 * 供 holding-detail、个人复盘、股池详情等页面直接调用；不含卡片容器，由使用方自行包裹
-->
<template>
  <div class="drawdown-chart">
    <VChart v-if="drawdownChartOption" :option="drawdownChartOption" autoresize style="height: 280px;" />
    <el-empty v-else description="暂无足够盈亏数据" :image-size="60" />
  </div>
</template>

<script setup>
import { toRef } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import { useHoldingTrendCharts } from '@/composables/useHoldingTrendCharts'

defineOptions({ name: 'ProfitDrawdownChart' })

const props = defineProps({
  /** 快照历史数组（holding_snapshots 原始数据） */
  snapshots: {
    type: Array,
    default: () => [],
  },
  /** 成本价（用于盈亏换算与参考线） */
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
  /** 当前轮开仓日期（YYYY-MM-DD，仅显示本轮快照；空则不过滤显示全部） */
  startDate: {
    type: String,
    default: '',
  },
  /** 是否叠加「持有股数」右轴阶梯线（默认关闭，保持原单轴显示） */
  showQuantity: {
    type: Boolean,
    default: false,
  },
  /** 主曲线是否按盈亏分段着色（亏损绿/盈利红，默认关闭保持整条单色，避免影响其他页面） */
  profitColorSplit: {
    type: Boolean,
    default: false,
  },
})

/** 使用共享 composable 计算盈亏趋势 option（盈亏趋势不依赖 K线，不传 stockCode） */
const { drawdownChartOption } = useHoldingTrendCharts({
  snapshots: toRef(props, 'snapshots'),
  costPrice: toRef(props, 'costPrice'),
  quantity: toRef(props, 'quantity'),
  warningPrice: toRef(props, 'warningPrice'),
  withdrawalPrice: toRef(props, 'withdrawalPrice'),
  isProfit: toRef(props, 'isProfit'),
  chartDisplayDays: toRef(props, 'chartDisplayDays'),
  startDate: toRef(props, 'startDate'),
  showQuantity: toRef(props, 'showQuantity'),
  profitColorSplit: toRef(props, 'profitColorSplit'),
})
</script>

<style scoped>
.drawdown-chart {
  width: 100%;
}
</style>
