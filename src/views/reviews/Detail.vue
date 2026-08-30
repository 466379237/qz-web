<template>
  <div v-loading="loading">
    <BaseCard body-padding="10px" style="margin-bottom: 8px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
        <div style="display: flex; align-items: center; gap: 6px;">
          <el-button text @click="goBack">
            <el-icon><ArrowLeft /></el-icon>
            返回
          </el-button>
          <span style="font-size: 18px; font-weight: 600;">{{ review?.title }}</span>
          <el-tag v-if="isAiRunning" type="warning" size="small">正在 AI 分析</el-tag>
          <el-tag v-else-if="review?.status === 'COMPLETED' && review?.aiReviewResult" type="success" size="small">AI复盘完成</el-tag>
          <el-tag v-else-if="review?.status === 'COMPLETED'" type="warning" size="small">已复盘，AI待重试</el-tag>
          <el-tag v-else-if="review?.status === 'PERSONAL_REVIEWED'" type="primary" size="small">待AI复盘</el-tag>
          <el-tag v-else-if="review?.status === 'PENDING'" type="warning" size="small">待个人复盘</el-tag>
          <el-tag v-else type="danger" size="small">失败</el-tag>
        </div>
        <div style="display: flex; gap: 8px; align-items: center;">
          <!-- AI 运行中：展示实时进度（由轮询驱动），避免误以为已完成 -->
          <template v-if="isAiRunning">
            <el-tooltip :content="aiProgressMessage" placement="top">
              <div style="display: flex; align-items: center; gap: 6px;">
                <el-progress
                  :percentage="aiProgressPercent"
                  :stroke-width="6"
                  :show-text="false"
                  style="width: 120px;"
                />
                <span style="font-size: 12px; color: var(--el-color-warning); font-weight: 600;">{{ aiProgressPercent }}%</span>
              </div>
            </el-tooltip>
          </template>
          <el-button v-if="review?.status === 'PENDING'" type="warning" size="small" @click="goPersonalReview">
            开始/继续个人复盘
          </el-button>
          <el-button v-if="review?.status === 'PERSONAL_REVIEWED'" type="primary" size="small" @click="handleAiReview" :loading="aiLoading" :disabled="isAiRunning">
            <el-icon><MagicStick /></el-icon>
            触发AI复盘
          </el-button>
          <el-button v-if="review?.status === 'COMPLETED'" type="primary" size="small" @click="handleAiReview" :loading="aiLoading" :disabled="isAiRunning">
            <el-icon><Refresh /></el-icon>
            重新生成AI复盘
          </el-button>
          <el-button type="danger" size="small" @click="handleDelete">
            删除
          </el-button>
        </div>
      </div>

      <el-descriptions :column="2" border>
        <el-descriptions-item label="复盘时间">
          {{ review ? formatDateTime(review.reviewTime) : '' }}
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">
          {{ review ? formatDateTime(review.createdAt) : '' }}
        </el-descriptions-item>
        <el-descriptions-item label="持股数量" :span="2">
          {{ review?.holdings?.length || 0 }} 只
        </el-descriptions-item>
        <el-descriptions-item v-if="review?.overallFeeling" label="今天总体感受" :span="2">
          {{ review.overallFeeling }}
        </el-descriptions-item>
        <el-descriptions-item v-if="review?.positionPercent !== undefined && review?.positionPercent !== null" label="今日持仓(%)">
          {{ review.positionPercent }}%
        </el-descriptions-item>
        <el-descriptions-item v-if="review?.content" label="复盘总结" :span="2">
          {{ review.content }}
        </el-descriptions-item>
        <el-descriptions-item v-if="review?.note" label="备注" :span="2">
          {{ review.note }}
        </el-descriptions-item>
      </el-descriptions>
    </BaseCard>

    <!-- 关注股购入检查（只读） -->
    <BaseCard
      body-padding="10px"
      style="margin-bottom: 8px;"
      v-if="purchaseCheckItems.length"
    >
      <div class="section-title">
        <span>关注股票购入检查</span>
        <el-tag size="small" type="success">已确认</el-tag>
      </div>
      <div class="purchase-check-list">
        <div
          v-for="item in purchaseCheckItems"
          :key="item.watchlistId"
          class="purchase-check-item"
        >
          <div class="purchase-check-head">
            <span class="stock-name">{{ item.stockName }}</span>
            <span class="stock-code">{{ item.stockCode }}</span>
            <el-tag
              v-if="item.aiSuggest"
              size="small"
              :type="purchaseSuggestType(item.aiSuggest)"
            >AI：{{ item.aiSuggest }}</el-tag>
            <el-tag
              v-if="item.manualDecision"
              size="small"
              effect="dark"
              :type="purchaseSuggestType(item.manualDecision)"
            >人工：{{ item.manualDecision }}</el-tag>
          </div>
          <div v-if="item.aiReason" class="purchase-check-reason">
            <span class="label">AI 理由</span>
            <span>{{ item.aiReason }}</span>
          </div>
          <div v-if="item.manualNote" class="purchase-check-reason">
            <span class="label">备注</span>
            <span>{{ item.manualNote }}</span>
          </div>
        </div>
      </div>
    </BaseCard>

    <BaseCard body-padding="10px" v-if="review?.holdings?.length">
      <div class="section-title">
        <span>逐股复盘详情</span>
        <el-tag v-if="review?.status === 'PERSONAL_REVIEWED'" type="info" size="small">个人复盘已完成，可触发AI复盘获取分析建议</el-tag>
      </div>
      <div class="holding-list">
        <!-- 渠道商推荐分组 -->
        <template v-if="groupedHoldings.channel.length">
          <div class="holding-group channel-group">
            <div class="group-header" :data-toc-key="'channel-group'">
              <span class="group-title">🏷️ 渠道商推荐</span>
              <el-tag size="small">{{ channelTotalCount }} 只</el-tag>
            </div>
            <div v-for="group in groupedHoldings.channel" :key="group.channelId" class="channel-subgroup">
              <div class="subgroup-header" :data-toc-key="`channel-${group.channelId}`">
                <el-tag type="warning" size="small">{{ group.channelName }}</el-tag>
                <span class="subgroup-count">{{ group.holdings.length }} 只</span>
              </div>
              <div
                v-for="(holding, index) in group.holdings"
                :key="holding.id"
                class="holding-item"
                :data-toc-key="holding.stockCode"
              >
                <div class="holding-header">
                  <div style="display: flex; align-items: center; gap: 6px;">
                    <span class="stock-index">{{ index + 1 }}</span>
                    <span class="stock-name">{{ holding.stockName }}</span>
                    <span class="stock-code">{{ holding.stockCode }}</span>
                    <el-tag size="small" :type="getSecurityTypeMeta(holding.stockCode).tagType">
                      {{ getSecurityTypeMeta(holding.stockCode).label }}
                    </el-tag>
                  </div>
                  <div v-if="holding.pnlRatio !== undefined && holding.pnlRatio !== null" :class="['pnl-badge', Number(holding.pnlRatio) >= 0 ? 'profit' : 'loss']">
                    {{ Number(holding.pnlRatio) >= 0 ? '+' : '' }}{{ Number(holding.pnlRatio).toFixed(2) }}%
                  </div>
                </div>

                <!-- 渠道商特有信息 -->
                <div v-if="getChannelInfo(holding.stockCode)" class="channel-info">
                  <el-tag v-if="getChannelInfo(holding.stockCode)?.buyRange" size="small" effect="plain">调入 {{ getChannelInfo(holding.stockCode)?.buyRange }}</el-tag>
                  <el-tag v-if="getChannelInfo(holding.stockCode)?.stopLossRange" size="small" effect="plain" type="danger">止损 {{ getChannelInfo(holding.stockCode)?.stopLossRange }}</el-tag>
                  <el-tag v-if="getChannelInfo(holding.stockCode)?.position" size="small" effect="plain" type="warning">仓位 {{ getChannelInfo(holding.stockCode)?.position }}</el-tag>
                  <el-tag v-if="getChannelInfo(holding.stockCode)?.aiSuggest" size="small" effect="dark" type="info">AI: {{ getChannelInfo(holding.stockCode)?.aiSuggest }}</el-tag>
                  <el-tag v-if="getChannelInfo(holding.stockCode)?.manualDecision" size="small" effect="dark" :type="getChannelInfo(holding.stockCode)?.manualDecision === '不再持有' ? 'danger' : 'success'">人工: {{ getChannelInfo(holding.stockCode)?.manualDecision }}</el-tag>
                </div>

                <div class="holding-grid">
                  <div class="info-item" v-if="holding.quantity !== undefined && holding.quantity !== null">
                    <span class="label">持仓数量</span>
                    <span class="value">{{ holding.quantity }}</span>
                  </div>
                  <div class="info-item" v-if="holding.costPrice !== undefined && holding.costPrice !== null">
                    <span class="label">成本价</span>
                    <span class="value">¥{{ Number(holding.costPrice).toFixed(3) }}</span>
                  </div>
                  <div class="info-item" v-if="holding.latestPrice !== undefined && holding.latestPrice !== null">
                    <span class="label">现价</span>
                    <span class="value">¥{{ Number(holding.latestPrice).toFixed(3) }}</span>
                  </div>
                  <div class="info-item" v-if="holding.marketValue !== undefined && holding.marketValue !== null">
                    <span class="label">市值</span>
                    <span class="value">¥{{ Number(holding.marketValue).toFixed(2) }}</span>
                  </div>
                  <div class="info-item" v-if="holding.unrealizedPnl !== undefined && holding.unrealizedPnl !== null">
                    <span class="label">盈亏</span>
                    <span :class="['value', Number(holding.unrealizedPnl) >= 0 ? 'profit-text' : 'loss-text']">
                      {{ Number(holding.unrealizedPnl) >= 0 ? '+' : '' }}¥{{ Number(holding.unrealizedPnl).toFixed(2) }}
                    </span>
                  </div>
                  <div class="info-item" v-if="holding.trendType">
                    <span class="label">股价趋势</span>
                    <span :class="['value', trendValueClass(holding.trendType)]">
                      {{ holding.trendType === '无' ? '无' : `${holding.trendType} 第${holding.trendDays}天` }}
                    </span>
                  </div>
                  <div class="info-item" v-if="holding.gridTier || getPoolField(holding.stockCode, 'gridTier')">
                    <span class="label">使用档位</span>
                    <span class="value">{{ holding.gridTier || getPoolField(holding.stockCode, 'gridTier') }}</span>
                  </div>
                  <div class="info-item" v-if="holding.warningPrice != null || getPoolField(holding.stockCode, 'warningPrice') != null">
                    <span class="label">警戒价格</span>
                    <span class="value warning-price">
                      {{ Number(holding.warningPrice ?? getPoolField(holding.stockCode, 'warningPrice')).toFixed(3) }}
                    </span>
                  </div>
                  <div class="info-item" v-if="holding.withdrawalPrice != null || getPoolField(holding.stockCode, 'withdrawalPrice') != null">
                    <span class="label">撤离价格</span>
                    <span class="value withdrawal-price">
                      {{ Number(holding.withdrawalPrice ?? getPoolField(holding.stockCode, 'withdrawalPrice')).toFixed(3) }}
                    </span>
                  </div>
                </div>

                <div class="personal-note-section">
                  <div class="section-label"><el-icon><EditPen /></el-icon> 个人复盘笔记</div>
                  <div v-if="review?.status === 'PENDING'" class="note-edit">
                    <el-input
                      v-model="holding.personalNote"
                      type="textarea"
                      :rows="2"
                      placeholder="记录你对这只股票的复盘想法..."
                      @blur="saveNote(holding)"
                    />
                  </div>
                  <div v-else class="note-view">
                    {{ holding.personalNote || '暂无笔记' }}
                  </div>
                </div>

                <AiStockAssessmentPanel
                  v-if="getAiAssessment(holding)"
                  title="AI 复盘"
                  :stock="getAiAssessment(holding)!"
                />
              </div>
            </div>
          </div>
        </template>

        <!-- 关注股票分组 -->
        <template v-if="groupedHoldings.watchlist.length">
          <div class="holding-group watchlist-group">
            <div class="group-header" :data-toc-key="'watchlist-group'">
              <span class="group-title">⭐ 关注股票</span>
              <el-tag size="small">{{ groupedHoldings.watchlist.length }} 只</el-tag>
            </div>
            <div
              v-for="(holding, index) in groupedHoldings.watchlist"
              :key="holding.id"
              class="holding-item"
              :data-toc-key="holding.stockCode"
            >
              <div class="holding-header">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span class="stock-index">{{ index + 1 }}</span>
                  <span class="stock-name">{{ holding.stockName }}</span>
                  <span class="stock-code">{{ holding.stockCode }}</span>
                  <el-tag size="small" :type="getSecurityTypeMeta(holding.stockCode).tagType">
                    {{ getSecurityTypeMeta(holding.stockCode).label }}
                  </el-tag>
                </div>
                <div v-if="holding.pnlRatio !== undefined && holding.pnlRatio !== null" :class="['pnl-badge', Number(holding.pnlRatio) >= 0 ? 'profit' : 'loss']">
                  {{ Number(holding.pnlRatio) >= 0 ? '+' : '' }}{{ Number(holding.pnlRatio).toFixed(2) }}%
                </div>
              </div>

              <!-- 关注检查信息 -->
              <div v-if="getWatchlistInfo(holding.stockCode)" class="channel-info">
                <el-tag v-if="getWatchlistInfo(holding.stockCode)?.aiSuggest" size="small" effect="dark" type="info">AI: {{ getWatchlistInfo(holding.stockCode)?.aiSuggest }}</el-tag>
                <el-tag v-if="getWatchlistInfo(holding.stockCode)?.manualDecision" size="small" effect="dark" :type="getWatchlistInfo(holding.stockCode)?.manualDecision === '不购入' ? 'danger' : getWatchlistInfo(holding.stockCode)?.manualDecision === '观望' ? 'warning' : 'success'">人工: {{ getWatchlistInfo(holding.stockCode)?.manualDecision }}</el-tag>
              </div>

              <div class="holding-grid">
                <div class="info-item" v-if="holding.quantity !== undefined && holding.quantity !== null">
                  <span class="label">持仓数量</span>
                  <span class="value">{{ holding.quantity }}</span>
                </div>
                <div class="info-item" v-if="holding.costPrice !== undefined && holding.costPrice !== null">
                  <span class="label">成本价</span>
                  <span class="value">¥{{ Number(holding.costPrice).toFixed(3) }}</span>
                </div>
                <div class="info-item" v-if="holding.latestPrice !== undefined && holding.latestPrice !== null">
                  <span class="label">现价</span>
                  <span class="value">¥{{ Number(holding.latestPrice).toFixed(3) }}</span>
                </div>
                <div class="info-item" v-if="holding.marketValue !== undefined && holding.marketValue !== null">
                  <span class="label">市值</span>
                  <span class="value">¥{{ Number(holding.marketValue).toFixed(2) }}</span>
                </div>
                <div class="info-item" v-if="holding.unrealizedPnl !== undefined && holding.unrealizedPnl !== null">
                  <span class="label">盈亏</span>
                  <span :class="['value', Number(holding.unrealizedPnl) >= 0 ? 'profit-text' : 'loss-text']">
                    {{ Number(holding.unrealizedPnl) >= 0 ? '+' : '' }}¥{{ Number(holding.unrealizedPnl).toFixed(2) }}
                  </span>
                </div>
                <div class="info-item" v-if="holding.trendType">
                  <span class="label">股价趋势</span>
                  <span :class="['value', trendValueClass(holding.trendType)]">
                    {{ holding.trendType === '无' ? '无' : `${holding.trendType} 第${holding.trendDays}天` }}
                  </span>
                </div>
                <div class="info-item" v-if="holding.gridTier || getPoolField(holding.stockCode, 'gridTier')">
                  <span class="label">使用档位</span>
                  <span class="value">{{ holding.gridTier || getPoolField(holding.stockCode, 'gridTier') }}</span>
                </div>
                <div class="info-item" v-if="holding.warningPrice != null || getPoolField(holding.stockCode, 'warningPrice') != null">
                  <span class="label">警戒价格</span>
                  <span class="value warning-price">
                    {{ Number(holding.warningPrice ?? getPoolField(holding.stockCode, 'warningPrice')).toFixed(3) }}
                  </span>
                </div>
                <div class="info-item" v-if="holding.withdrawalPrice != null || getPoolField(holding.stockCode, 'withdrawalPrice') != null">
                  <span class="label">撤离价格</span>
                  <span class="value withdrawal-price">
                    {{ Number(holding.withdrawalPrice ?? getPoolField(holding.stockCode, 'withdrawalPrice')).toFixed(3) }}
                  </span>
                </div>
              </div>

              <div class="personal-note-section">
                <div class="section-label"><el-icon><EditPen /></el-icon> 个人复盘笔记</div>
                <div v-if="review?.status === 'PENDING'" class="note-edit">
                  <el-input
                    v-model="holding.personalNote"
                    type="textarea"
                    :rows="2"
                    placeholder="记录你对这只股票的复盘想法..."
                    @blur="saveNote(holding)"
                  />
                </div>
                <div v-else class="note-view">
                  {{ holding.personalNote || '暂无笔记' }}
                </div>
              </div>

              <AiStockAssessmentPanel
                v-if="getAiAssessment(holding)"
                title="AI 复盘"
                :stock="getAiAssessment(holding)!"
              />
            </div>
          </div>
        </template>

        <!-- 普通持仓分组 -->
        <template v-if="groupedHoldings.normal.length">
          <div class="holding-group normal-group">
            <div class="group-header" :data-toc-key="'normal-group'">
              <span class="group-title">📈 普通持仓</span>
              <el-tag size="small">{{ groupedHoldings.normal.length }} 只</el-tag>
            </div>
            <div
              v-for="(holding, index) in groupedHoldings.normal"
              :key="holding.id"
              class="holding-item"
              :data-toc-key="holding.stockCode"
            >
              <div class="holding-header">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span class="stock-index">{{ index + 1 }}</span>
                  <span class="stock-name">{{ holding.stockName }}</span>
                  <span class="stock-code">{{ holding.stockCode }}</span>
                  <el-tag size="small" :type="getSecurityTypeMeta(holding.stockCode).tagType">
                    {{ getSecurityTypeMeta(holding.stockCode).label }}
                  </el-tag>
                </div>
                <div v-if="holding.pnlRatio !== undefined && holding.pnlRatio !== null" :class="['pnl-badge', Number(holding.pnlRatio) >= 0 ? 'profit' : 'loss']">
                  {{ Number(holding.pnlRatio) >= 0 ? '+' : '' }}{{ Number(holding.pnlRatio).toFixed(2) }}%
                </div>
              </div>

              <div class="holding-grid">
                <div class="info-item" v-if="holding.quantity !== undefined && holding.quantity !== null">
                  <span class="label">持仓数量</span>
                  <span class="value">{{ holding.quantity }}</span>
                </div>
                <div class="info-item" v-if="holding.costPrice !== undefined && holding.costPrice !== null">
                  <span class="label">成本价</span>
                  <span class="value">¥{{ Number(holding.costPrice).toFixed(3) }}</span>
                </div>
                <div class="info-item" v-if="holding.latestPrice !== undefined && holding.latestPrice !== null">
                  <span class="label">现价</span>
                  <span class="value">¥{{ Number(holding.latestPrice).toFixed(3) }}</span>
                </div>
                <div class="info-item" v-if="holding.marketValue !== undefined && holding.marketValue !== null">
                  <span class="label">市值</span>
                  <span class="value">¥{{ Number(holding.marketValue).toFixed(2) }}</span>
                </div>
                <div class="info-item" v-if="holding.unrealizedPnl !== undefined && holding.unrealizedPnl !== null">
                  <span class="label">盈亏</span>
                  <span :class="['value', Number(holding.unrealizedPnl) >= 0 ? 'profit-text' : 'loss-text']">
                    {{ Number(holding.unrealizedPnl) >= 0 ? '+' : '' }}¥{{ Number(holding.unrealizedPnl).toFixed(2) }}
                  </span>
                </div>
                <div class="info-item" v-if="holding.trendType">
                  <span class="label">股价趋势</span>
                  <span :class="['value', trendValueClass(holding.trendType)]">
                    {{ holding.trendType === '无' ? '无' : `${holding.trendType} 第${holding.trendDays}天` }}
                  </span>
                </div>
                <div class="info-item" v-if="holding.gridTier || getPoolField(holding.stockCode, 'gridTier')">
                  <span class="label">使用档位</span>
                  <span class="value">{{ holding.gridTier || getPoolField(holding.stockCode, 'gridTier') }}</span>
                </div>
                <div class="info-item" v-if="holding.warningPrice != null || getPoolField(holding.stockCode, 'warningPrice') != null">
                  <span class="label">警戒价格</span>
                  <span class="value warning-price">
                    {{ Number(holding.warningPrice ?? getPoolField(holding.stockCode, 'warningPrice')).toFixed(3) }}
                  </span>
                </div>
                <div class="info-item" v-if="holding.withdrawalPrice != null || getPoolField(holding.stockCode, 'withdrawalPrice') != null">
                  <span class="label">撤离价格</span>
                  <span class="value withdrawal-price">
                    {{ Number(holding.withdrawalPrice ?? getPoolField(holding.stockCode, 'withdrawalPrice')).toFixed(3) }}
                  </span>
                </div>
              </div>

              <div class="personal-note-section">
                <div class="section-label"><el-icon><EditPen /></el-icon> 个人复盘笔记</div>
                <div v-if="review?.status === 'PENDING'" class="note-edit">
                  <el-input
                    v-model="holding.personalNote"
                    type="textarea"
                    :rows="2"
                    placeholder="记录你对这只股票的复盘想法..."
                    @blur="saveNote(holding)"
                  />
                </div>
                <div v-else class="note-view">
                  {{ holding.personalNote || '暂无笔记' }}
                </div>
              </div>

              <AiStockAssessmentPanel
                v-if="getAiAssessment(holding)"
                title="AI 复盘"
                :stock="getAiAssessment(holding)!"
              />
            </div>
          </div>
        </template>
      </div>
    </BaseCard>

    <BaseCard body-padding="10px" v-else-if="!loading">
      <el-empty description="暂无持股明细" />
    </BaseCard>

    <!-- 右侧股票目录：点击跳转到对应持股卡片 -->
    <FloatingToc
      v-if="review?.holdings?.length"
      :items="stockTocItems"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewDetail' })

import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, EditPen, MagicStick, Refresh } from '@element-plus/icons-vue'
import { BaseCard } from '@/components/base'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import { getReviewDetail, deleteReview, completeReview, updateHoldingNote } from '@/api/review'
import { getStockPoolByCode } from '@/api/stockPool'
import type { ReviewRecord, ReviewHolding } from '@/types'
import { formatDateTime } from '@/utils/format'
import { getSecurityTypeMeta } from '@/utils/securityType'
import { mapToStockAiAssessment, type StockAiAssessmentStock } from '@/types/stockAi'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const aiLoading = ref(false)
const review = ref<ReviewRecord | null>(null)

/** 关注股购入检查条目（有数据才展示） */
const purchaseCheckItems = computed(() => {
  const items = review.value?.watchlistPurchaseCheck?.items
  return Array.isArray(items) ? items : []
})

function purchaseSuggestType(suggest: string | null | undefined) {
  if (suggest === '建议购入') return 'success'
  if (suggest === '不购入') return 'danger'
  if (suggest === '观望') return 'warning'
  return 'info'
}

/** 渠道商股票代码集合 */
const channelStockCodes = computed(() => {
  const items = review.value?.channelHoldingCheck?.items || []
  return new Set(items.map(item => item.stockCode))
})

/** 关注股票代码集合 */
const watchlistStockCodes = computed(() => {
  const items = review.value?.watchlistPurchaseCheck?.items || []
  return new Set(items.map(item => item.stockCode))
})

/** 渠道商股票详情映射（stockCode -> channel 信息） */
const channelStockMap = computed(() => {
  const items = review.value?.channelHoldingCheck?.items || []
  const map: Record<string, any> = {}
  for (const item of items) {
    map[item.stockCode] = item
  }
  return map
})

/** 关注股票详情映射（stockCode -> watchlist 信息） */
const watchlistStockMap = computed(() => {
  const items = review.value?.watchlistPurchaseCheck?.items || []
  const map: Record<string, any> = {}
  for (const item of items) {
    map[item.stockCode] = item
  }
  return map
})

/** 按类型分组的持股 */
const groupedHoldings = computed(() => {
  const holdings = review.value?.holdings || []
  const channelGroups: Record<string, { channelName: string; holdings: ReviewHolding[] }> = {}
  const watchlistHoldings: ReviewHolding[] = []
  const normalHoldings: ReviewHolding[] = []

  for (const h of holdings) {
    if (channelStockCodes.value.has(h.stockCode)) {
      const channelItem = channelStockMap.value[h.stockCode]
      const channelId = String(channelItem?.channelId || 'unknown')
      const channelName = channelItem?.channelName || '未知渠道'
      if (!channelGroups[channelId]) {
        channelGroups[channelId] = { channelName, holdings: [] }
      }
      channelGroups[channelId].holdings.push(h)
    } else if (watchlistStockCodes.value.has(h.stockCode)) {
      watchlistHoldings.push(h)
    } else {
      normalHoldings.push(h)
    }
  }

  return {
    channel: Object.entries(channelGroups).map(([id, data]) => ({
      channelId: id,
      channelName: data.channelName,
      holdings: data.holdings,
    })),
    watchlist: watchlistHoldings,
    normal: normalHoldings,
  }
})

/** 渠道商分组总数 */
const channelTotalCount = computed(() =>
  groupedHoldings.value.channel.reduce((sum, g) => sum + g.holdings.length, 0)
)

/** 股票目录项：按分组结构组织 */
const stockTocItems = computed(() => {
  const items: Array<{ key: string; label: string; indent?: number }> = []
  // 渠道商分组
  for (const group of groupedHoldings.value.channel) {
    items.push({ key: `channel-${group.channelId}`, label: `🏷️ ${group.channelName}` })
    for (const h of group.holdings) {
      items.push({ key: h.stockCode, label: h.stockName, indent: 1 })
    }
  }
  // 关注股票
  if (groupedHoldings.value.watchlist.length) {
    items.push({ key: 'watchlist-group', label: '⭐ 关注股票' })
    for (const h of groupedHoldings.value.watchlist) {
      items.push({ key: h.stockCode, label: h.stockName, indent: 1 })
    }
  }
  // 普通持仓
  if (groupedHoldings.value.normal.length) {
    items.push({ key: 'normal-group', label: '📈 普通持仓' })
    for (const h of groupedHoldings.value.normal) {
      items.push({ key: h.stockCode, label: h.stockName, indent: 1 })
    }
  }
  return items
})

/** 获取持股对应的渠道商信息 */
function getChannelInfo(stockCode: string) {
  return channelStockMap.value[stockCode]
}

/** 获取持股对应的关注检查信息 */
function getWatchlistInfo(stockCode: string) {
  return watchlistStockMap.value[stockCode]
}

/** 股池数据映射：stockCode -> 股池数据（用于显示使用档位、警戒价格、撤离价格等实时字段） */
const stockPoolDataMap = ref<Record<string, any>>({})

/** 从 aiReviewResult.stocks 合并为统一 AI 评估结构 */
function getAiAssessment(holding: ReviewHolding): StockAiAssessmentStock | null {
  const stocks = review.value?.aiReviewResult?.stocks
  const matched = Array.isArray(stocks)
    ? stocks.find((s: any) => String(s.code) === String(holding.stockCode))
    : null
  return mapToStockAiAssessment(matched, holding)
}

/** 获取股池字段值 */
function getPoolField(stockCode: string, field: string) {
  const data = stockPoolDataMap.value[stockCode]
  if (!data) return undefined
  return data[field]
}

/** 加载所有持股的股池数据（并行查询） */
async function loadStockPoolData(holdings: ReviewHolding[]) {
  const codeList = holdings.map(h => h.stockCode)
  if (codeList.length === 0) return
  const results = await Promise.allSettled(
    codeList.map(code => getStockPoolByCode(code))
  )
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      stockPoolDataMap.value[codeList[i]] = result.value.data || {}
    }
  })
}

async function fetchDetail() {
  const uuid = route.query.uuid as string | undefined
  const id = uuid || Number(route.query.id)
  if (!id) return
  loading.value = true
  try {
    const res = await getReviewDetail(id)
    if (res.code === 0) {
      review.value = res.data
      // 加载股池数据，用于显示使用档位、警戒价格、撤离价格等
      if (res.data.holdings?.length) {
        await loadStockPoolData(res.data.holdings)
      }
    }
  } catch (e) {
    console.error('获取复盘详情失败', e)
    ElMessage.error('获取复盘详情失败，请重试')
  } finally {
    loading.value = false
  }
}

function goBack() {
  router.back()
}

/** 股价趋势颜色：红涨绿跌，横盘灰色（A股惯例） */
function trendValueClass(trendType: string) {
  if (trendType === '连涨') return 'profit-text'
  if (trendType === '连跌') return 'loss-text'
  if (trendType === '横盘') return 'flat-text'
  return ''
}

function goPersonalReview() {
  if (!review.value) return
  router.push({ path: '/reviews/personal', query: { uuid: review.value.uuid } })
}

async function handleAiReview() {
  if (!review.value) return
  try {
    await ElMessageBox.confirm(
      review.value.status === 'COMPLETED' ? '确定要重新生成AI复盘吗？这将覆盖之前的AI分析结果。' : '确定要触发AI复盘吗？AI将基于你的个人笔记进行分析。',
      '提示',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      }
    )
    aiLoading.value = true
    const res = await completeReview(review.value.id)
    if (res.code === 0) {
      // 后端异步执行：返回的仅是"总览进行中"初始态，真正完成由轮询确认，不能直接提示已完成
      review.value = res.data
      ElMessage.success('AI复盘已启动，进度将在上方实时展示')
      startAiPolling()
    }
  } catch (e) {
    if (e !== 'cancel') {
      console.error('AI复盘失败', e)
      ElMessage.error('AI复盘失败，请重试')
    }
  } finally {
    aiLoading.value = false
  }
}

// ---------- AI 复盘进度轮询（setTimeout 链 + 在途守卫，避免请求叠加/乱序） ----------
/** 轮询间隔（毫秒） */
const AI_POLL_INTERVAL = 3000
/** 轮询次数上限（约 20 分钟）：防后端进程重启后进度停留中间态导致死轮询 */
const AI_POLL_MAX_COUNT = 400
let aiPollTimer: ReturnType<typeof setTimeout> | null = null
let aiPollCount = 0

/** AI 分析运行中（后端 progress 的 overall/stock 阶段） */
const isAiRunning = computed(() => {
  const phase = review.value?.aiReviewResult?.progress?.phase
  return phase === 'overall' || phase === 'stock'
})

/** AI 进度百分比：stock 阶段按 currentIndex/total 计算，overall 显示 0% */
const aiProgressPercent = computed(() => {
  const p = review.value?.aiReviewResult?.progress
  if (!p) return 0
  const totalCount = Number(p.total) || 0
  if (p.phase === 'stock' && totalCount > 0) {
    const idx = Number(p.currentIndex) || 0
    return Math.max(0, Math.min(100, Math.round((idx / totalCount) * 100)))
  }
  return 0
})

const aiProgressMessage = computed(() => review.value?.aiReviewResult?.progress?.message || '')

function stopAiPolling() {
  if (aiPollTimer) {
    clearTimeout(aiPollTimer)
    aiPollTimer = null
  }
}

/** 每轮请求结束后再排下一轮；完成/失败/超限时停止并给出终态提示 */
function startAiPolling() {
  stopAiPolling()
  aiPollCount = 0
  const tick = async () => {
    aiPollCount++
    if (aiPollCount > AI_POLL_MAX_COUNT) {
      aiPollTimer = null
      ElMessage.warning('AI 分析时间过长，请稍后刷新页面或重新生成')
      return
    }
    if (!isAiRunning.value) {
      aiPollTimer = null
      return
    }
    try {
      const res = await getReviewDetail(review.value!.uuid || review.value!.id)
      if (res.code === 0 && res.data) {
        // 保留用户正在编辑的笔记（PENDING 下可 blur 编辑），避免轮询覆盖输入
        const editingNotes: Record<number, string> = {}
        for (const h of review.value?.holdings || []) {
          if (h.id) editingNotes[h.id] = h.personalNote || ''
        }
        review.value = res.data
        for (const h of review.value.holdings || []) {
          if (h.id && editingNotes[h.id] !== undefined) h.personalNote = editingNotes[h.id]
        }
      }
    } catch { /* 单次失败静默，等待下一轮 */ }
    const phase = review.value?.aiReviewResult?.progress?.phase
    if (phase === 'done') {
      aiPollTimer = null
      ElMessage.success('AI复盘已完成')
      return
    }
    if (phase === 'failed') {
      aiPollTimer = null
      ElMessage.error('AI复盘失败，可点击重新生成重试')
      return
    }
    aiPollTimer = setTimeout(tick, AI_POLL_INTERVAL)
  }
  aiPollTimer = setTimeout(tick, AI_POLL_INTERVAL)
}

// 进入页面时若 AI 已在跑（从创建/个人复盘页跳转过来），立即开始轮询
watch(isAiRunning, (running) => {
  if (running && !aiPollTimer) startAiPolling()
}, { immediate: true })

onUnmounted(stopAiPolling)

async function handleDelete() {
  if (!review.value) return
  try {
    await ElMessageBox.confirm('确定要删除这条复盘记录吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const res = await deleteReview(review.value.id)
    if (res.code === 0) {
      ElMessage.success('删除成功')
      goBack()
    }
  } catch (e) {
    if (e !== 'cancel') {
      console.error('删除失败', e)
      ElMessage.error('删除失败，请重试')
    }
  }
}

async function saveNote(holding: ReviewHolding) {
  if (!holding.id) return
  try {
    await updateHoldingNote(holding.id, { personalNote: holding.personalNote || '' })
  } catch (e) {
    console.error('保存笔记失败', e)
  }
}

onMounted(() => {
  fetchDetail()
})
</script>

<style scoped>
/* 目录锚点滚动时预留顶部间距，避免贴顶 */
[data-toc-key] {
  scroll-margin-top: 16px;
}

.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 16px;
  font-weight: 500;
  margin-bottom: 8px;
}

/* 分组列表容器：三个分组之间留间距 */
.holding-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 分组容器：顶部渐变色背景区分分组类型 */
.holding-group {
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--border);
}

.channel-group {
  background: linear-gradient(180deg, #ecf5ff 0%, white 56px);
}

.watchlist-group {
  background: linear-gradient(180deg, #fdf6ec 0%, white 56px);
}

.normal-group {
  background: linear-gradient(180deg, #f0f9eb 0%, white 56px);
}

/* 分组标题栏：渠道蓝 / 关注橙 / 普通绿 */
.group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 8px;
}

.channel-group .group-header {
  background: var(--info);
}

.watchlist-group .group-header {
  background: var(--warning);
}

.normal-group .group-header {
  background: var(--success);
}

.group-title {
  font-size: 15px;
  font-weight: 600;
  color: white;
}

/* 渠道商二级子分组 */
.channel-subgroup {
  padding: 6px 8px;
  border-bottom: 1px dashed var(--border);
}

.channel-subgroup:last-child {
  border-bottom: none;
}

.subgroup-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.subgroup-count {
  font-size: 13px;
  color: var(--text-secondary);
}

/* 渠道商/关注 特有信息标签区 */
.channel-info {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
  padding: 8px 6px;
  background: #ecf5ff;
  border-radius: 6px;
}

.watchlist-group .channel-info {
  background: #fdf6ec;
}

.holding-item {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 8px;
  margin-bottom: 8px;
  background: white;
}

.holding-item:last-child {
  margin-bottom: 0;
}

.holding-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border);
}

.stock-index {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--info-light);
  color: var(--info);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
}

.stock-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.stock-code {
  font-size: 13px;
  color: var(--text-secondary);
}

.pnl-badge {
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 500;
}

.pnl-badge.profit {
  background: var(--danger-light);
  color: var(--danger);
}

.pnl-badge.loss {
  background: var(--success-light);
  color: var(--success);
}

.holding-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 6px;
  margin-bottom: 8px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-item .label {
  font-size: 12px;
  color: var(--text-secondary);
}

.info-item .value {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}

.profit-text {
  color: var(--danger);
}

.loss-text {
  color: var(--success);
}

.flat-text {
  color: var(--text-tertiary);
}

/* 警戒价格：黄色警示 */
.value.warning-price {
  color: var(--warning);
  font-weight: 600;
}

/* 撤离价格：红色强警示 */
.value.withdrawal-price {
  color: var(--rise);
  font-weight: 600;
}

.personal-note-section {
  margin-bottom: 6px;
  padding: 6px;
  background: #fef9e7;
  border-radius: var(--radius);
}

.personal-note-section .section-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--warning);
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.note-view {
  font-size: 13px;
  color: var(--text-primary);
  line-height: 1.6;
  white-space: pre-wrap;
}

.ai-section {
  background: #f0f9ff;
  border-radius: var(--radius);
  padding: 6px;
  margin-bottom: 0;
}

.ai-role-block {
  margin-bottom: 10px;
}

.ai-role-block .section-label {
  margin-bottom: 4px;
}

.ai-analysis,
.ai-suggestion {
  margin-bottom: 10px;
}

.ai-analysis:last-child,
.ai-suggestion:last-child {
  margin-bottom: 0;
}

.section-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: 6px;
}

.section-content {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.section-content.suggestion {
  color: var(--info);
}

.purchase-check-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.purchase-check-item {
  padding: 6px 7px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary, #fafafa);
}

.purchase-check-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
}

.purchase-check-reason {
  display: flex;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
  margin-top: 4px;
}

.purchase-check-reason .label {
  flex-shrink: 0;
  color: var(--text-primary);
  font-weight: 500;
}
</style>
