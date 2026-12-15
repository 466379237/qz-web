<template>
  <!-- AI 复盘总览（上传后后端先执行 AI 复盘的结果展示） -->
  <div class="collapse-card ai-review-card" data-toc-key="aiReview">
    <div class="collapse-card__header" @click="toggleSection('aiReview')">
      <span class="collapse-card__title">
        <el-icon class="ai-review-title-icon"><DataAnalysis /></el-icon>
        AI 复盘总览
      </span>
      <div class="collapse-card__actions" @click.stop>
        <el-tag v-if="isAiRunning" size="small" type="warning">AI 分析中</el-tag>
        <el-tag v-else-if="aiFullyDone" size="small" type="success">AI分析已完成</el-tag>
        <el-tag v-else-if="canPersonalReview" size="small" type="warning">总览已完成</el-tag>
        <el-tag v-else size="small" type="danger">待生成总览</el-tag>
        <el-button
          v-if="needAiRetry"
          type="primary"
          size="small"
          :loading="aiRetryLoading"
          @click="retryAiAnalysis"
        >
          {{ canPersonalReview ? '继续生成 AI 分析' : '重新生成 AI 分析' }}
        </el-button>
        <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.aiReview }" @click="toggleSection('aiReview')">
          <ArrowDown />
        </el-icon>
      </div>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.aiReview" class="collapse-card__body">
        <div v-if="aiProgressText" class="ai-progress-tip">
          <!-- 整条链路失败：progress.phase=failed 时用错误态 + 人话标签，避免配额拦截被当成普通提示 -->
          <el-alert v-if="aiFailed" type="error" :closable="false" show-icon>
            <template #title>
              <span class="ai-progress-tip__title">
                <el-tag size="small" type="danger" effect="dark">{{ aiFailureLabel }}</el-tag>
                <span>{{ aiProgressText }}</span>
              </span>
            </template>
          </el-alert>
          <el-alert v-else :title="aiProgressText" :type="isAiRunning ? 'warning' : 'info'" :closable="false" show-icon />
        </div>
        <!-- AI 运行中：展示实时进度条（每 3 秒轮询后端 progress） -->
        <div v-if="isAiRunning" class="ai-progress-bar">
          <el-progress :percentage="aiProgressPercent" :stroke-width="6" :show-text="false" />
          <span class="ai-progress-num">{{ aiProgressPercent }}%</span>
        </div>
        <!-- 无总览：提供重试（对接 POST /reviews/:id/complete） -->
        <div v-if="!canPersonalReview" class="ai-review-empty">
          <el-empty description="请先完成 AI 总览复盘，完成后即可开始个人复盘" :image-size="60">
            <el-button type="primary" :loading="aiRetryLoading" @click="retryAiAnalysis">
              重新生成 AI 分析
            </el-button>
          </el-empty>
        </div>
        <template v-else>
          <!-- summary 概览 -->
          <div v-if="aiReviewResult.summary" class="ai-summary-grid">
            <div class="ai-summary-item">
              <span class="ai-summary-label">复盘日期</span>
              <span class="ai-summary-value">{{ aiReviewResult.summary.date || '-' }}</span>
            </div>
            <div class="ai-summary-item">
              <span class="ai-summary-label">持仓股票</span>
              <span class="ai-summary-value">{{ aiReviewResult.summary.totalStocks ?? '-' }} 只</span>
            </div>
            <div class="ai-summary-item">
              <span class="ai-summary-label">总市值</span>
              <span class="ai-summary-value">{{ formatMoney(aiReviewResult.summary.totalMarketValue) }}</span>
            </div>
            <div class="ai-summary-item">
              <span class="ai-summary-label">总盈亏率</span>
              <span class="ai-summary-value" :class="pnlClass(aiReviewResult.summary.totalPnlRatio)">
                {{ formatPnl(aiReviewResult.summary.totalPnlRatio) }}
              </span>
            </div>
            <div v-if="aiReviewResult.summary.riskStats" class="ai-summary-item">
              <span class="ai-summary-label">风险统计</span>
              <span class="ai-summary-value ai-risk-stats">
                <el-tag size="small" type="danger">{{ aiReviewResult.summary.riskStats.danger ?? 0 }} 危险</el-tag>
                <el-tag size="small" type="warning">{{ aiReviewResult.summary.riskStats.warning ?? 0 }} 注意</el-tag>
                <el-tag size="small" type="success">{{ aiReviewResult.summary.riskStats.safe ?? 0 }} 安全</el-tag>
              </span>
            </div>
          </div>

          <!-- 整体分析 -->
          <div v-if="aiReviewResult.overallAnalysis" class="ai-overall">
            <div class="section-label"><el-icon><DataAnalysis /></el-icon> 整体分析</div>
            <div class="ai-overall-text hover-zoom-text">{{ aiReviewResult.overallAnalysis }}</div>
          </div>

          <!-- 操作建议列表 -->
          <div v-if="aiReviewResult.suggestions?.length" class="ai-suggestions">
            <div class="section-label"><el-icon><ChatDotRound /></el-icon> 操作建议</div>
            <ol class="ai-suggestions-list">
              <li v-for="(item, index) in aiReviewResult.suggestions" :key="index" class="hover-zoom-text">{{ item }}</li>
            </ol>
          </div>

          <!-- 关注事件复盘：AI 对用户关注中事件的逐条复盘评估 -->
          <div v-if="aiReviewResult.eventReview?.length" class="ai-event-review">
            <div class="section-label"><el-icon><Bell /></el-icon> 关注事件复盘</div>
            <div
              v-for="(item, index) in aiReviewResult.eventReview"
              :key="index"
              class="ai-event-review__item"
            >
              <span class="ai-event-review__title">{{ item.title }}</span>
              <span class="ai-event-review__text hover-zoom-text">{{ item.review }}</span>
            </div>
          </div>

          <!-- 本次参考备忘录：后端按复盘日期 + 持仓标的筛选后注入智能体的备忘 -->
          <div v-if="aiReviewResult.memoRefs?.length" class="ai-memo-refs">
            <div class="section-label"><el-icon><Bell /></el-icon> 本次参考备忘录</div>
            <div
              v-for="item in aiReviewResult.memoRefs"
              :key="item.id"
              class="ai-memo-refs__item"
            >
              <span class="ai-memo-refs__title">{{ item.title }}</span>
              <el-tag
                v-if="item.impactDirection"
                size="small"
                :type="memoImpactTagType(item.impactDirection)"
              >
                {{ memoImpactLabel(item.impactDirection) }}
              </el-tag>
              <span v-if="item.targets" class="ai-memo-refs__meta">{{ item.targets }}</span>
              <span v-if="item.eventPeriod" class="ai-memo-refs__meta">{{ item.eventPeriod }}</span>
            </div>
          </div>

          <!-- 本次参考事件：复盘事件筛选快照的纳入事件（AS_OF/LATEST） -->
          <div v-if="eventContext" class="ai-events">
            <div class="section-label">
              <el-icon><Bell /></el-icon> 本次参考事件
              <el-tag size="small" :type="eventContext.view === 'LATEST' ? 'warning' : 'success'" effect="plain" class="view-tag">
                {{ eventContext.view === 'LATEST' ? '最新进展（含复盘日后信息）' : '截至复盘日' }}
              </el-tag>
            </div>
            <el-alert
              v-if="eventContext.view === 'LATEST'"
              type="warning"
              :closable="false"
              show-icon
              title="包含复盘日之后的信息，不能用于验证当时判断"
              class="view-alert"
            />
            <el-alert
              v-if="eventContext.screening?.warning"
              type="warning"
              :closable="false"
              show-icon
              :title="eventContext.screening.warning"
              class="view-alert"
            />
            <el-alert
              v-if="eventContext.screening?.truncated"
              type="info"
              :closable="false"
              show-icon
              :title="`候选事件共 ${eventContext.screening.candidateTotal} 条，仅优先筛选前 50 条`"
              class="view-alert"
            />
            <template v-if="eventContext.included?.length">
              <div v-for="evt in eventContext.included" :key="`ctx-${evt.eventId}`" class="ai-events__item">
                <span class="ai-events__title">{{ evt.title }}</span>
                <el-tag size="small" :type="factStatusTagType(evt.factStatus)" effect="plain">
                  {{ factStatusLabel(evt.factStatus) }}
                </el-tag>
                <el-tag size="small" :type="impactDirectionTagType(evt.impactDirection)">
                  {{ impactDirectionLabel(evt.impactDirection) }}
                </el-tag>
                <el-tag size="small" type="info" effect="plain">
                  {{ formatImpactPeriod(evt.impactStartDate, evt.impactEndDate, evt.longTerm) }}
                </el-tag>
                <span v-if="evt.matchedSectors?.length" class="ai-events__suggest">
                  {{ evt.matchedSectors.map((s) => s.sectorName).join('、') }}
                </span>
                <span v-if="evt.reasonLabel" class="ai-events__time">{{ evt.reasonLabel }}</span>
              </div>
            </template>
            <div v-else class="event-empty">本次复盘未纳入有效事件</div>
            <div v-if="eventContext.excluded?.length" class="event-excluded-count">
              已排除 {{ eventContext.excluded.length }} 条；待确认 {{ eventContext.pending?.length || 0 }} 条（详见关联事件卡片）
            </div>
          </div>
        </template>
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'AiReviewOverview' })

import { computed } from 'vue'
import { DataAnalysis, ChatDotRound, Bell, ArrowDown } from '@element-plus/icons-vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { formatMoney, formatPnl, pnlClass, formatDateOnly } from '../reviewFormatters'
import {
  factStatusLabel,
  factStatusTagType,
  impactDirectionLabel,
  impactDirectionTagType,
  formatImpactPeriod,
} from '@/utils/investmentEvent'
import { memoImpactLabel, memoImpactTagType } from '@/constants/memo'

/** 个人复盘共享上下文（provide/inject，避免逐层透传 props） */
const {
  aiRetryLoading, sectionCollapseMap,
  aiReviewResult, canPersonalReview, aiProgress, aiProgressText, aiFullyDone, needAiRetry,
  isAiRunning, aiProgressPercent, eventContext,
  retryAiAnalysis, toggleSection,
} = usePersonalReviewContext()

/** 总览链路整体失败（单次调用，无 item 级 aiOutcome，失败由后端抛错写入 progress） */
const aiFailed = computed(() => aiProgress.value?.phase === 'failed')

/**
 * 失败归类：后端 progress 只透出 message（错误码 QUOTA_BLOCKED/QUOTA_PREFLIGHT_EXCEEDED 不随结构下传），
 * 因此按文案识别配额拦截，其余统一归为链路失败；不新造接口与状态
 */
const aiFailureLabel = computed(() => {
  const message = String(aiProgress.value?.message || aiProgressText.value || '')
  return /配额|QUOTA/i.test(message) ? '配额拦截' : '复盘链路失败'
})
</script>

<style scoped>
@import './collapseCard.css';

/* ===== AI 复盘总览卡片 ===== */
.ai-review-card {
  margin-bottom: 8px;
}

.ai-review-title-icon {
  margin-right: 4px;
  vertical-align: -2px;
  color: var(--el-color-primary);
}

.ai-summary-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin-bottom: 8px;
}

.ai-summary-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  background: var(--bg-light, #f5f7fa);
  border-radius: 6px;
}

.ai-summary-label {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

.ai-summary-value {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 14px;
  font-weight: 600;
}

/* 盈亏颜色：红盈绿亏（A股惯例） */
.ai-pnl-profit { color: var(--danger); }
.ai-pnl-loss { color: var(--success); }

.ai-risk-stats {
  font-size: 12px;
  font-weight: 400;
}

.ai-overall {
  margin-bottom: 6px;
}

.section-label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  margin-bottom: 6px;
}

.ai-overall-text {
  padding: 10px 6px;
  font-size: 13px;
  color: var(--text-regular, var(--text-secondary));
  line-height: 1.6;
  background: var(--fill-color-light, #fafafa);
  border-radius: 4px;
}

.ai-suggestions-list {
  margin: 0;
  padding-left: 9px;
  font-size: 13px;
  color: var(--text-regular, var(--text-secondary));
  line-height: 1.8;
}

.ai-review-empty {
  padding: 8px 0;
}

.ai-progress-tip {
  margin-bottom: 6px;
}

/* 链路失败标题：标签 + 原始 message 并排，长文案由 el-alert 自行换行 */
.ai-progress-tip__title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* AI 运行中的实时进度条（进度条 + 百分比数字并排展示） */
.ai-progress-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.ai-progress-bar :deep(.el-progress) {
  flex: 1;
}

.ai-progress-num {
  flex-shrink: 0;
  min-width: 36px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: right;
}

/* ===== AI 复盘总览：关注事件复盘区块 ===== */
.ai-event-review {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px dashed var(--border, #e5e7eb);
}

.ai-event-review__item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 6px 8px;
  margin-bottom: 4px;
  background: var(--fill-color-light, #fafafa);
  border-radius: 4px;
}

.ai-event-review__title {
  flex-shrink: 0;
  max-width: 260px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-event-review__text {
  font-size: 12px;
  color: var(--text-regular, var(--text-secondary));
  line-height: 1.6;
}

/* ===== AI 复盘总览：本次参考备忘录区块 ===== */
.ai-memo-refs {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px dashed var(--border, #e5e7eb);
}

.ai-memo-refs__item {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 8px;
  margin-bottom: 4px;
  background: var(--fill-color-light, #fafafa);
  border-radius: 4px;
}

.ai-memo-refs__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-memo-refs__meta {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

/* ===== AI 复盘总览：关联事件区块 ===== */
.ai-events {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px dashed var(--border, #e5e7eb);
}

.ai-events__group {
  margin-bottom: 8px;
}

.ai-events__stock {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  margin-bottom: 4px;
}

.ai-events__item {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 8px;
  margin-bottom: 4px;
  background: var(--fill-color-light, #fafafa);
  border-radius: 4px;
}

.ai-events__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-events__suggest {
  font-size: 12px;
  color: var(--text-regular, var(--text-secondary));
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

.ai-events__time {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary, var(--text-tertiary));
  white-space: nowrap;
}
</style>
