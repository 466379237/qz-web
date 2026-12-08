<script setup lang="ts">
/**
 * 关注股票购入检查面板
 * 个人复盘末尾：AI 建议展示，AI 分析完成后自动确认放行（无需人工确认）
 */
import { computed } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { formatPrice } from '@/utils/format'
import { WATCHLIST_SUGGEST_TAG } from '@/utils/reviewCheckGroup'
import StockAiAssessment from './StockAiAssessment.vue'
import WatchlistTrendTags from './WatchlistTrendTags.vue'
import type { WatchlistPurchaseCheck } from '@/types'

const props = defineProps<{
  check: WatchlistPurchaseCheck | null
  loading?: boolean
  aiLoading?: boolean
}>()

const emit = defineEmits<{
  'run-ai': []
  /** 添加计划：以选中股票打开计划表单弹窗 */
  'add-plan': [payload: { stockCode: string; stockName: string }]
}>()

const items = computed(() => props.check?.items || [])
const status = computed(() => props.check?.status || 'PENDING')
const isEmpty = computed(() => !props.loading && items.value.length === 0)
const aiDone = computed(() => status.value === 'AI_DONE' || status.value === 'CONFIRMED')
const confirmed = computed(() => status.value === 'CONFIRMED')
/** 仍需 AI 分析的项：无建议或明确失败（用于只重试失败项） */
const failedCount = computed(() => items.value.filter((item) => {
  if (!String(item.aiSuggest || '').trim()) return true
  return item.aiOutcome?.status === 'FAILED'
}).length)
/** 有失败项时优先提示「只重试失败项」，避免用户误以为要全部重跑 */
const runButtonText = computed(() => {
  if (failedCount.value > 0) return `重试失败项（${failedCount.value}）`
  return aiDone.value ? '重新跑 AI' : '开始 AI 分析'
})

/** 今日清零提醒列表（后端动态生成，仅当天显示；数组为空或 undefined 时不渲染横幅） */
const todayClearedReminders = computed(() => {
  const list = props.check?.todayClearedReminders
  return Array.isArray(list) ? list.filter(Boolean) : []
})

/** 本次确认后达标被自动退出的关注股（仅确认响应返回，展示退出横幅） */
const exitedStocks = computed(() => {
  const list = props.check?.exitedStocks
  return Array.isArray(list) ? list.filter(Boolean) : []
})

/** 积分文案（含正/负号） */
function formatScore(score?: number | null) {
  if (score == null || !Number.isFinite(Number(score))) return ''
  const n = Number(score)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n}`
}

function formatChange(val: number | null | undefined) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  const n = Number(val)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}

/** AI 建议标签配色：统一走 reviewCheckGroup 的关注股枚举映射（与渠道商面板同一维护口径） */
function suggestTagType(suggest: string | null | undefined) {
  return (suggest && WATCHLIST_SUGGEST_TAG[suggest]) || 'info'
}

</script>

<template>
  <div class="watchlist-purchase-check" v-loading="loading">
    <div class="wpc-header">
      <div class="wpc-title-row">
        <span class="wpc-title">关注股票购入检查</span>
        <el-tag v-if="confirmed" type="success" size="small">已确认</el-tag>
        <el-tag v-else-if="status === 'AI_RUNNING'" type="warning" size="small">AI 分析中</el-tag>
        <el-tag v-else-if="aiDone" type="primary" size="small">AI 分析完成</el-tag>
        <el-tag v-else type="info" size="small">待 AI 分析</el-tag>
      </div>
      <p class="wpc-desc">对关注列表中尚未持仓的股票，评估当前是否有购入必要（AI 建议自动确认）</p>
      <!-- 参数预刷新摘要：先刷参数、再按趋势筛选，让用户知道候选为什么变少 -->
      <p v-if="check?.paramSummary" class="wpc-param-summary">
        本轮已刷新 {{ check.paramSummary.totalWatch }} 只关注股参数<template v-if="check.paramSummary.tradeDate">（数据日 {{ check.paramSummary.tradeDate }}）</template>，命中趋势 {{ check.paramSummary.trendCount }} 只，其余跳过 AI
      </p>
    </div>

    <!-- 今日清零提醒横幅：仅当天显示，后端从 cleared_holdings_history 动态生成；次日自动消失 -->
    <el-alert
      v-if="todayClearedReminders.length > 0"
      class="wpc-reminders"
      type="success"
      :closable="true"
      show-icon
      title="今日清仓提醒"
    >
      <div class="wpc-reminders-list">
        <div v-for="(text, idx) in todayClearedReminders" :key="idx" class="wpc-reminders-item">
          • {{ text }}
        </div>
      </div>
    </el-alert>

    <!-- 本次确认后自动退出关注列表的股票提示：累计积分 ≤ -5，已自动软删除退出 -->
    <el-alert
      v-if="exitedStocks.length > 0"
      class="wpc-reminders"
      type="warning"
      show-icon
      title="以下关注股已自动退出"
    >
      <div class="wpc-reminders-list">
        <div v-for="(it, idx) in exitedStocks" :key="idx" class="wpc-reminders-item">
          {{ it.stockName }}（{{ it.stockCode }}）累计分 {{ it.score }} 已达 -5，已自动退出关注列表
        </div>
      </div>
    </el-alert>

    <el-empty v-if="isEmpty" description="当前没有待检查的关注股票，可直接完成个人复盘" :image-size="64" />

    <template v-else>
      <div class="wpc-toolbar">
        <el-button
          type="primary"
          :loading="aiLoading"
          :disabled="status === 'AI_RUNNING'"
          @click="emit('run-ai')"
        >
          {{ runButtonText }}
        </el-button>
      </div>

      <!-- 部分失败：只补跑失败项，已成功结果不会重复调用模型 -->
      <el-alert
        v-if="failedCount > 0 && status !== 'AI_RUNNING'"
        class="wpc-reminders"
        type="warning"
        :closable="false"
        show-icon
        :title="`上次 AI 未全部完成，可仅重试 ${failedCount} 项失败项`"
      />

      <div class="wpc-list">
        <!-- data-toc-key：供右侧悬浮目录的股票子项滚动定位（key 与目录子项一一对应） -->
        <div
          v-for="item in items"
          :key="item.watchlistId"
          :data-toc-key="`wpc-stock-${item.watchlistId}`"
          class="wpc-item"
        >
          <div class="wpc-item-head">
            <span class="wpc-name">{{ item.stockName }}</span>
            <el-tag size="small" type="info">{{ item.stockCode }}</el-tag>
            <!-- 累计积分：关注级别已从产品移除，只保留积分 -->
            <span v-if="item.watchScore != null" class="wpc-score">{{ formatScore(item.watchScore) }}分</span>
            <span class="wpc-quote">
              {{ formatPrice(item.price, item.stockCode) }}
              <span :class="['wpc-chg', Number(item.changePct) >= 0 ? 'up' : 'down']">
                {{ formatChange(item.changePct) }}
              </span>
              <span class="wpc-date" v-if="item.dataDate">{{ item.dataDate }}</span>
            </span>
            <!-- 添加计划：以该股票打开计划表单弹窗 -->
            <el-button
              v-if="item.stockCode"
              size="small"
              type="primary"
              plain
              class="wpc-add-plan"
              @click="emit('add-plan', { stockCode: item.stockCode, stockName: item.stockName || '' })"
            >
              <el-icon style="margin-right: 2px;"><Plus /></el-icon>
              添加计划
            </el-button>
          </div>

          <!-- 趋势筛选依据：换手率 vs 20 日均值、命中的近期热门板块 -->
          <WatchlistTrendTags :item="item" />

          <!-- 单股 AI 分析统一模块：建议 + 理由 + 多维智库三维度（与渠道商持仓检查同构） -->
          <StockAiAssessment
            :suggest="item.aiSuggest"
            :suggest-tag-type="suggestTagType(item.aiSuggest)"
            :reason="item.aiReason"
            :assessment="item.aiAssessment"
            :analyzing="aiLoading || status === 'AI_RUNNING'"
            :outcome="item.aiOutcome"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.watchlist-purchase-check {
  margin: 8px 0;
  padding: 8px 9px;
  background: var(--el-fill-color-blank, #fff);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.wpc-header {
  margin-bottom: 6px;
}
.wpc-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.wpc-title {
  font-size: 16px;
  font-weight: 600;
}
.wpc-desc {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
/* 参数预刷新摘要：说明本轮刷新多少只、命中多少只趋势 */
.wpc-param-summary {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.wpc-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 7px;
}
.wpc-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.wpc-item {
  padding: 6px 7px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
.wpc-item-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
.wpc-name {
  font-weight: 600;
  font-size: 15px;
}
.wpc-quote {
  margin-left: auto;
  font-size: 13px;
  color: var(--el-text-color-regular);
  display: flex;
  align-items: center;
  gap: 6px;
}
/* 关注股累计积分展示 */
.wpc-score {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}
.wpc-chg.up { color: var(--rise); }
.wpc-chg.down { color: var(--fall); }
.wpc-date {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
/* 添加计划按钮：行尾展示，与行情信息保持间距 */
.wpc-add-plan {
  margin-left: 4px;
}
/* 今日清零提醒横幅样式 */
.wpc-reminders {
  margin: 6px 0 4px;
}
.wpc-reminders-list {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.wpc-reminders-item {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}
</style>
