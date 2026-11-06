<script setup lang="ts">
/**
 * 渠道商持仓检查面板
 * 个人复盘末尾（关注股购入检查之后）：仅展示渠道商股票 AI 分析结果（继续持有/减仓/卖出 + 三维度分析）
 * 是否持有已在创建复盘时的第一轮「渠道商股票确认」确定，此处不再需要人工确认与确认按钮
 */
import { computed } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { groupChannelHoldingItems, CHANNEL_SUGGEST_TAG } from '@/utils/reviewCheckGroup'
import { formatPrice } from '@/utils/format'
import StockAiAssessment from './StockAiAssessment.vue'
import type { ChannelHoldingCheck } from '@/types'

const props = defineProps<{
  check: ChannelHoldingCheck | null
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

/**
 * 按渠道商分组展示（分组与排序规则抽到 utils，右侧悬浮目录复用同一实现保证顺序一致）
 */
const groups = computed(() => groupChannelHoldingItems(items.value))

function formatChange(val: number | null | undefined) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  const n = Number(val)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}

function suggestTagType(suggest: string | null | undefined) {
  return (suggest && CHANNEL_SUGGEST_TAG[suggest]) || 'info'
}
</script>

<template>
  <div class="channel-holding-check" v-loading="loading">
    <div class="chc-header">
      <div class="chc-title-row">
        <span class="chc-title">渠道商持仓检查</span>
        <el-tag v-if="status === 'AI_RUNNING'" type="warning" size="small">AI 分析中</el-tag>
        <el-tag v-else-if="aiDone" type="primary" size="small">AI 分析完成</el-tag>
        <el-tag v-else type="info" size="small">待 AI 分析</el-tag>
      </div>
      <p class="chc-desc">
        展示渠道商推荐股票是否继续持有的 AI 分析结果（是否持有已在渠道商股票确认环节确定）
      </p>
    </div>

    <el-empty v-if="isEmpty" description="当前没有启用的渠道商股票，可直接完成个人复盘" :image-size="64" />

    <template v-else>
      <div class="chc-toolbar">
        <el-button
          type="primary"
          :loading="aiLoading"
          :disabled="status === 'AI_RUNNING'"
          @click="emit('run-ai')"
        >
          {{ aiDone ? '重新跑 AI' : '开始 AI 分析' }}
        </el-button>
      </div>

      <!-- 按渠道商分组 -->
      <div v-for="group in groups" :key="group.channelId" class="chc-group">
        <div class="chc-group-head">
          <span class="chc-group-name">{{ group.channelName }}</span>
          <span class="chc-group-count">{{ group.items.length }} 只股票</span>
        </div>

        <div class="chc-list">
          <!-- data-toc-key：供右侧悬浮目录的股票子项滚动定位（key 与目录子项一一对应） -->
          <div
            v-for="item in group.items"
            :key="item.stockId"
            :data-toc-key="`chc-stock-${item.stockId}`"
            class="chc-item"
          >
            <div class="chc-item-head">
              <span class="chc-name">{{ item.stockName }}</span>
              <el-tag size="small" type="info">{{ item.stockCode }}</el-tag>
              <span class="chc-quote">
                {{ formatPrice(item.price, item.stockCode) }}
                <span :class="['chc-chg', Number(item.changePct) >= 0 ? 'up' : 'down']">
                  {{ formatChange(item.changePct) }}
                </span>
                <span class="chc-date" v-if="item.dataDate">{{ item.dataDate }}</span>
              </span>
              <!-- 添加计划：以该股票打开计划表单弹窗 -->
              <el-button
                v-if="item.stockCode"
                size="small"
                type="primary"
                plain
                class="chc-add-plan"
                @click="emit('add-plan', { stockCode: item.stockCode, stockName: item.stockName || '' })"
              >
                <el-icon style="margin-right: 2px;"><Plus /></el-icon>
                添加计划
              </el-button>
            </div>

            <!-- 渠道商建议区间 -->
            <div v-if="item.buyRange || item.stopLossRange || item.position" class="chc-ranges">
              <el-tag v-if="item.buyRange" size="small" effect="plain">调入 {{ item.buyRange }}</el-tag>
              <el-tag v-if="item.stopLossRange" size="small" effect="plain" type="danger">止损 {{ item.stopLossRange }}</el-tag>
              <el-tag v-if="item.position" size="small" effect="plain" type="warning">仓位 {{ item.position }}</el-tag>
            </div>

            <!-- 单股 AI 分析统一模块：建议 + 理由 + 多维智库三维度（与关注股购入检查同构） -->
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
      </div>
    </template>
  </div>
</template>

<style scoped>
.channel-holding-check {
  margin: 8px 0;
  padding: 8px 9px;
  background: var(--el-fill-color-blank, #fff);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.chc-header {
  margin-bottom: 6px;
}
.chc-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.chc-title {
  font-size: 16px;
  font-weight: 600;
}
.chc-desc {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.chc-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 7px;
}
.chc-group {
  margin-bottom: 7px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  overflow: hidden;
}
.chc-group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 6px;
  background: var(--el-fill-color-light);
}
.chc-group-name {
  font-size: 14px;
  font-weight: 600;
}
.chc-group-count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.chc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 6px;
}
.chc-item {
  padding: 6px 7px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
.chc-item-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
}
.chc-name {
  font-weight: 600;
  font-size: 15px;
}
.chc-quote {
  margin-left: auto;
  font-size: 13px;
  color: var(--el-text-color-regular);
  display: flex;
  align-items: center;
  gap: 6px;
}
.chc-chg.up { color: var(--rise); }
.chc-chg.down { color: var(--fall); }
.chc-date {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
/* 添加计划按钮：行尾展示，与行情信息保持间距 */
.chc-add-plan {
  margin-left: 4px;
}
.chc-ranges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
</style>
