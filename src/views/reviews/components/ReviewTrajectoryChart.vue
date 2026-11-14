<!--
 * ReviewTrajectoryChart 复盘轨迹图表
 * 日K 蜡烛图 + 今日收盘原点十字轴 + 右侧 140° 明后两日预测扇形 + 历史日志点
 * 仅负责渲染与点击事件，option 构建在 useReviewTrajectory，卡片容器由使用方提供
-->
<template>
  <div v-loading="loading" class="trajectory-chart">
    <VChart
      v-if="option"
      class="trajectory-chart__canvas"
      :option="option"
      autoresize
      @click="handleChartClick"
    />
    <el-empty v-else description="暂无K线数据" :image-size="60" />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import { buildTrajectoryOption } from '@/composables/personalReview/useReviewTrajectory'

defineOptions({ name: 'ReviewTrajectoryChart' })

const props = defineProps({
  /** 升序日K（date/open/close/high/low/volume） */
  klines: {
    type: Array,
    default: () => [],
  },
  /** 明后两日预测（buildTrajectoryForecast 返回值，null 时不画扇形） */
  forecast: {
    type: Object,
    default: () => null,
  },
  /** 日志点（buildNotePoints 返回值） */
  notePoints: {
    type: Array,
    default: () => [],
  },
  /** 当前选中的日期（YYYY-MM-DD） */
  activeDate: {
    type: String,
    default: '',
  },
  /** 价格小数位（股票 2 / ETF·转债 3） */
  digits: {
    type: Number,
    default: 2,
  },
  /** 默认可见 K 线根数 */
  visibleCount: {
    type: Number,
    default: 30,
  },
  /** 加载态 */
  loading: {
    type: Boolean,
    default: false,
  },
  /** 是否历史回看态（锚点日 ≠ 复盘日）：影响「今天/今收」标注文案 */
  isHistory: {
    type: Boolean,
    default: false,
  },
  /** 锚点日（YYYY-MM-DD），历史回看时用它在图上标日期 */
  anchorDate: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['select-day'])

const option = computed(() => buildTrajectoryOption({
  klines: props.klines,
  forecast: props.forecast,
  notePoints: props.notePoints,
  activeDate: props.activeDate,
  digits: props.digits,
  visibleCount: props.visibleCount,
  isHistory: props.isHistory,
  anchorDate: props.anchorDate,
}))

/**
 * 点击图表：命中日志点所在交易日时切换选中日（其余点击忽略）
 * 注意：散点系列的 dataIndex 是「日志点数组下标」而不是交易日下标，
 * 直接用它去比对交易日永远只能命中前几根K线；所以优先取数据项上带的日期，
 * 蜡烛图（data 为数组、无日期）再退回按交易日下标匹配。
 * @param {object} params ECharts 事件参数
 */
function handleChartClick(params) {
  const date = params?.data?.date
  if (date) {
    emit('select-day', date)
    return
  }
  const index = params?.dataIndex
  if (index == null) return
  const hit = props.notePoints.find((p) => p.index === index)
  if (hit) emit('select-day', hit.date)
}
</script>

<style scoped>
.trajectory-chart {
  width: 100%;
}

.trajectory-chart__canvas {
  width: 100%;
  height: 360px;
}
</style>
