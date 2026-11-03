<!--
 * HoldingTrendCharts 持仓趋势图表共享组件
 * 组合「K线图（StockPriceChart 公共组件）」「筹码峰（ChipDistributionCard）」「盈亏趋势图（ProfitDrawdownChart 公共组件）」三个折叠卡片
 * 供 holding-detail 页面使用；个人复盘页已改为直接调用三个公共组件
 * 注意：复盘页外层 KlineChartCard 卡片标题为「指标图」，本组件内部标题保持「K线图」，避免同名重复
-->
<template>
  <!-- K线图（蜡烛图+参考线，BOLL/MACD/KDJ/SKDJ/成交量按需展开，复用公共组件 StockPriceChart） -->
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
        <StockPriceChart
          :stock-code="stockCode"
          :cost-price="costPrice"
          :warning-price="warningPrice"
          :withdrawal-price="withdrawalPrice"
          :channel-stop-loss-range="channelStopLossRange"
          :chart-display-days="chartDisplayDays"
          :ma38-default="ma38Default"
        />
      </div>
    </el-collapse-transition>
  </div>

  <!-- 筹码峰（后端估算分布 + 阶段判断标签），默认展开；cost-price 传真实成本用于成本参考线 -->
  <ChipDistributionCard
    :stock-code="stockCode"
    :cost-price="costPrice"
    :default-expanded="true"
  />

  <!-- 盈亏趋势图（复用公共组件 ProfitDrawdownChart） -->
  <div class="collapse-card">
    <div class="collapse-card__header" @click="toggleSection('drawdownChart')">
      <span class="collapse-card__title">盈亏趋势</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.drawdownChart }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.drawdownChart" class="collapse-card__body">
        <ProfitDrawdownChart
          :snapshots="snapshots"
          :cost-price="costPrice"
          :quantity="quantity"
          :warning-price="warningPrice"
          :withdrawal-price="withdrawalPrice"
          :is-profit="isProfit"
          :chart-display-days="chartDisplayDays"
          :start-date="startDate"
        />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
import { reactive, computed } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import StockPriceChart from './StockPriceChart.vue'
import ProfitDrawdownChart from './ProfitDrawdownChart.vue'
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
  /** 默认是否勾选「38战法」均线（MA3/MA8 叠加 + 评分摘要）；复用方股池详情页传 true，其余保持默认关闭 */
  ma38Default: {
    type: Boolean,
    default: false,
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

/** 切换折叠卡片展开/收起 */
function toggleSection(key) {
  sectionCollapseMap[key] = !sectionCollapseMap[key]
}

/** 渠道商参考信息标签（任一值非空即展示） */
const channelInfoTags = computed(() => {
  const tags = []
  if (props.channelBuyRange) tags.push({ label: '调入', text: props.channelBuyRange, type: 'danger' })
  if (props.channelStopLossRange) tags.push({ label: '止损', text: props.channelStopLossRange, type: 'warning' })
  if (props.channelPosition) tags.push({ label: '仓位', text: props.channelPosition, type: 'info' })
  return tags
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
</style>
