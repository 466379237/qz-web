<template>
  <!-- 持仓指标网格：收盘价/成交量/成本/警戒撤离价/数量/回跌率/最高盈利/档位/趋势 -->
  <div class="holding-metrics">
    <!-- 收盘价：来自接口日K，副文案为复盘/交易日 -->
    <div class="metric-item">
      <span class="metric-label">收盘价</span>
      <span class="metric-value">{{ formatClosePrice(currentHolding.latestPrice) }}</span>
      <span v-if="currentReviewDate" class="metric-sub">收盘 {{ currentReviewDate }}</span>
    </div>
    <!-- 成交量：来自权威日K（与收盘价同源），副文案为对应交易日 -->
    <div class="metric-item">
      <span class="metric-label">成交量</span>
      <span class="metric-value">{{ currentVolume }}</span>
      <span v-if="currentReviewDate" class="metric-sub">{{ currentReviewDate }}</span>
    </div>
    <!-- 成本卡片：主显成本价；右上角悬停提示持有股价成本 / 持有成本 -->
    <div class="metric-item cost-metric">
      <el-tooltip placement="top" effect="dark">
        <template #content>
          <div class="cost-tip-lines">
            <div>持有股价成本：{{ brokerCostText }}</div>
            <div>持有成本：{{ holdingCostText }}</div>
          </div>
        </template>
        <el-icon class="cost-tip-icon"><QuestionFilled /></el-icon>
      </el-tooltip>
      <span class="metric-label">成本价</span>
      <span class="metric-value">
        {{ costPriceText }}
        <span v-if="amountLockText" class="lock-tip-text">{{ amountLockText }}</span>
      </span>
    </div>
    <div class="metric-item">
      <span class="metric-label">警戒价格</span>
      <span class="metric-value warning-price">{{ currentWarningPrice != null ? currentWarningPrice.toFixed(3) : '-' }}</span>
    </div>
    <div class="metric-item">
      <span class="metric-label">撤离价格</span>
      <span class="metric-value withdrawal-price">{{ currentWithdrawalPrice != null ? currentWithdrawalPrice.toFixed(3) : '-' }}</span>
    </div>
    <div class="metric-item">
      <span class="metric-label">持仓数量</span>
      <span class="metric-value">
        {{ currentHolding.quantity || '-' }}
        <span v-if="stockLockText" class="lock-tip-text">{{ stockLockText }}</span>
      </span>
    </div>
    <div class="metric-item">
      <span class="metric-label">回跌率</span>
      <span class="metric-value" :class="currentDrawdownFormatted !== '0.00%' ? 'down' : ''">
        {{ currentDrawdownFormatted }}
      </span>
    </div>
    <!-- 本轮最高盈利：系统单调累积值，用户可手动调整锚点（错过警戒线/新一轮买入场景） -->
    <div class="metric-item highest-profit-metric">
      <span class="metric-label">本轮最高盈利</span>
      <div class="metric-value-with-action">
        <span class="metric-value" :class="formatPnlClass(currentHighestProfit)">
          {{ formatHighestProfit(currentHighestProfit) }}
        </span>
        <el-button
          link
          type="primary"
          size="small"
          class="adjust-btn"
          @click="emit('adjust-profit')"
          :disabled="!currentHolding?.stockCode"
        >
          <el-icon><Edit /></el-icon>
          调整
        </el-button>
      </div>
    </div>
    <!-- 档位卡片：推荐档位 + 实际档位合并双行显示 -->
    <div class="metric-item grid-tier-metric">
      <span class="metric-label">档位</span>
      <div class="metric-value-multi">
        <div class="tier-row">
          <span class="tier-tag">推荐</span>
          <span class="tier-value">{{ currentGridTier || '-' }}</span>
        </div>
        <div class="tier-row">
          <span class="tier-tag">实际</span>
          <span class="tier-value">{{ currentGridTradingLabel || '-' }}</span>
        </div>
      </div>
    </div>

    <div class="metric-item">
      <span class="metric-label">股价趋势</span>
      <span class="metric-value" :class="trendClass">{{ trendText }}</span>
    </div>
    <div class="metric-item trend-rule-metric" v-if="matchedTrendRule">
      <span class="metric-label">趋势参考</span>
      <span class="metric-value trend-rule-desc" :class="trendClass">
        {{ matchedTrendRule.description || matchedTrendRule.label }}
      </span>
      <span v-if="matchedTrendRule.description" class="trend-rule-label">
        {{ matchedTrendRule.label }}
      </span>
    </div>
  </div>
</template>

<script setup>
defineOptions({ name: 'HoldingMetricsGrid' })

import { computed } from 'vue'
import { QuestionFilled, Edit } from '@element-plus/icons-vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import {
  formatClosePrice, formatHighestProfit, formatPnlClass, formatVolumeText,
} from '../reviewFormatters'

/** 点击「调整」按钮：由父页面打开调整最高盈利弹窗 */
const emit = defineEmits(['adjust-profit'])

/** 个人复盘共享上下文 */
const {
  currentHolding, currentReviewDate, officialQuote,
  currentRiskStatus,
  costPriceText, brokerCostText, holdingCostText, stockLockText, amountLockText,
  currentWarningPrice, currentWithdrawalPrice, currentDrawdownFormatted,
  currentHighestProfit, currentGridTier, currentGridTradingLabel, matchedTrendRule,
  indicatorForm,
} = usePersonalReviewContext()

/** 当前股票成交量（来自权威日K，与收盘价同源） */
const currentVolume = computed(() => formatVolumeText(officialQuote.value?.volume))

/** 股价趋势文案（统一格式："连涨 第3天" / "连跌 第2天" / "横盘 第5天"） */
const trendText = computed(() => {
  const t = currentHolding.value?.trendType
  if (!t || t === '无') return '无'
  return `${t} 第${currentHolding.value?.trendDays}天`
})

/**
 * 趋势颜色：红涨绿跌（A股惯例），横盘灰色
 * 优先使用当前选择的 DK 状态颜色（用户在策略配置中保存后立即反映在 UI 上）
 * 未设置 DK 状态时，回退到基于 trendType（后端基于价格序列计算）的颜色
 */
const trendClass = computed(() => {
  // 优先：表单当前选择的 DK 状态（D=红 / K=绿），未选时再看股池缓存
  const dk = indicatorForm.dkStatus || currentRiskStatus.value?.dkStatus
  if (dk === 'D') return 'trend-profit'   // 红
  if (dk === 'K') return 'trend-loss'     // 绿

  // 回退：trendType（连涨=红 / 连跌=绿 / 横盘=灰）
  const t = currentHolding.value?.trendType
  if (t === '连涨') return 'trend-profit'   // 红
  if (t === '连跌') return 'trend-loss'     // 绿
  if (t === '横盘') return 'trend-flat'     // 灰
  return ''
})
</script>

<style scoped>
.holding-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 8px;
}

.metric-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  background: var(--bg-light, #f5f7fa);
  border-radius: 6px;
}

.metric-label {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

.metric-value {
  font-size: 16px;
  font-weight: 500;
}

.metric-sub {
  font-size: 11px;
  color: var(--text-secondary, var(--text-tertiary));
  line-height: 1.3;
}
.metric-value.warning-price { color: var(--warning); }
.metric-value.withdrawal-price { color: var(--rise); }
/* 股价趋势颜色：红涨绿跌，横盘灰色（A股惯例） */
.metric-value.trend-profit { color: var(--rise); }
.metric-value.trend-loss { color: var(--success); }
.metric-value.trend-flat { color: var(--text-tertiary); }

/* 趋势参考：横跨两列，直接展示 description */
.metric-item.trend-rule-metric {
  grid-column: span 2;
}
.metric-value.trend-rule-desc {
  font-size: 14px;
  line-height: 1.4;
  font-weight: 500;
}
.trend-rule-label {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  line-height: 1.3;
}

/* ========== 成本卡：右上角提示 ========== */
.cost-metric {
  position: relative;
}
.cost-tip-icon {
  position: absolute;
  top: 8px;
  right: 8px;
  font-size: 14px;
  color: var(--text-secondary, var(--text-tertiary));
  cursor: help;
}
.cost-tip-lines {
  line-height: 1.6;
  font-size: 12px;
}

/* ========== 档位卡片：双行展示 ========== */
.grid-tier-metric .metric-value-multi {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tier-row {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  line-height: 1.4;
}
.tier-tag {
  display: inline-block;
  padding: 0 4px;
  font-size: 11px;
  color: var(--el-color-info);
  background-color: var(--el-color-info-light-9);
  border-radius: 2px;
  flex-shrink: 0;
}
.tier-value {
  font-weight: 500;
}

/* ========== 锁定提示：值后追加红色文字（持仓数量/持有成本） ========== */
.lock-tip-text {
  display: inline-block;
  margin-left: 4px;
  padding: 0 4px;
  font-size: 11px;
  color: var(--el-color-danger);
  background-color: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-5);
  border-radius: 2px;
  line-height: 1.4;
}

/* ===== 最高盈利调整按钮 ===== */
.metric-value-with-action {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.adjust-btn {
  padding: 0 4px !important;
  font-size: 12px;
}

/* 盈亏颜色：红涨绿跌 */
.profit { color: var(--rise); }
.loss   { color: var(--fall); }
</style>
