<template>
  <div class="personal-review-page">

    <div v-if="loading" class="loading-state">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else-if="!review" class="empty-state">
      <el-empty description="复盘记录不存在" />
    </div>

  <div v-else class="wizard-body">
      <div class="wizard-container">
      <div class="header-left">
        <el-button link @click="handleBack">
          <el-icon><ArrowLeft /></el-icon>
          返回列表
        </el-button>
      </div>
     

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
              <el-alert :title="aiProgressText" :type="isAiRunning ? 'warning' : 'info'" :closable="false" show-icon />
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
                <div class="ai-overall-text">{{ aiReviewResult.overallAnalysis }}</div>
              </div>

              <!-- 操作建议列表 -->
              <div v-if="aiReviewResult.suggestions?.length" class="ai-suggestions">
                <div class="section-label"><el-icon><ChatDotRound /></el-icon> 操作建议</div>
                <ol class="ai-suggestions-list">
                  <li v-for="(item, index) in aiReviewResult.suggestions" :key="index">{{ item }}</li>
                </ol>
              </div>

              <!-- 关联事件：本次复盘涉及的关联事件最新进展（按股票分组） -->
              <div v-if="reviewRelatedEvents.length" class="ai-events">
                <div class="section-label"><el-icon><Bell /></el-icon> 关联事件</div>
                <div
                  v-for="group in reviewRelatedEvents"
                  :key="group.stockCode"
                  class="ai-events__group"
                >
                  <div class="ai-events__stock">{{ group.stockName }}（{{ group.stockCode }}）</div>
                  <div
                    v-for="evt in group.events"
                    :key="evt.id"
                    class="ai-events__item"
                  >
                    <span class="ai-events__title">{{ evt.title }}</span>
                    <el-tag size="small" :type="evtLevelTagType(evt.level)">{{ evtLevelLabel(evt.level) }}</el-tag>
                    <el-tag size="small" :type="evtStatusTagType(evt.status)">{{ evtStatusLabel(evt.status) }}</el-tag>
                    <el-tag size="small" :type="evtAiEvalTagType(evt.aiEvalStatus)" effect="plain">
                      {{ evtAiEvalLabel(evt.aiEvalStatus) }}
                    </el-tag>
                    <el-tooltip
                      v-if="evt.aiSuggest"
                      :content="evt.aiSuggest"
                      placement="top"
                      :show-after="400"
                    >
                      <span class="ai-events__suggest">{{ evt.aiSuggest }}</span>
                    </el-tooltip>
                    <span v-if="evt.evaluatedAt" class="ai-events__time">评估 {{ formatDateOnly(evt.evaluatedAt) }}</span>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </el-collapse-transition>
    </div>

    <!-- 个人复盘向导：须等 AI 总览完成后方可操作 -->
    <div v-if="!canPersonalReview" class="personal-review-locked">
      <el-empty description="AI 总览尚未完成，完成后即可开始个人复盘" :image-size="72">
        <el-button type="primary" :loading="aiRetryLoading" @click="retryAiAnalysis">
          重新生成 AI 分析
        </el-button>
      </el-empty>
    </div>
    <template v-else>
     <el-progress
        :percentage="progress"
        :stroke-width="8"
        :format="() => `${completedCount}/${holdings.length}`"
        class="wizard-progress"
      />
   <!-- 股票切换卡片栏 -->
      <StockTabBar
        :holdings="holdings"
        :current-index="currentIndex"
        @select="handleTabClick"
      />
      <div v-if="holdings.length === 0" class="empty-holdings">
        <el-empty description="该复盘没有持股数据，请返回重新创建" />
        <el-button type="primary" @click="handleBack">返回复盘列表</el-button>
      </div>

      <div v-else-if="uneditedHoldings.length === 0 && currentIndex === 0 && !allDraft" class="empty-holdings">
        <el-empty description="所有股票已复盘完成，请点击「完成个人复盘」提交" />
      </div>

      <!-- 关注股购入检查：全部持股草稿完成后展示 -->
      <div v-else-if="allDraft" class="watchlist-purchase-phase" data-toc-key="watchlistPurchase">
        <WatchlistPurchaseCheck
          :check="watchlistPurchaseCheck"
          :loading="purchaseCheckLoading"
          :ai-loading="purchaseCheckAiLoading"
          :saving="purchaseCheckSaving"
          @run-ai="runWatchlistPurchaseAi"
          @update:item="updatePurchaseCheckItem"
          @confirm="confirmWatchlistPurchaseCheck"
        />
        <!-- 渠道商持仓检查：关注股购入检查确认后展示 -->
        <ChannelHoldingCheck
          v-if="purchaseCheckConfirmed"
          data-toc-key="channelHoldingCheck"
          :check="channelHoldingCheck"
          :loading="channelHoldingCheckLoading"
          :ai-loading="channelHoldingCheckAiLoading"
          :saving="channelHoldingCheckSaving"
          @run-ai="runChannelHoldingCheckAiMethod"
          @update:item="updateChannelHoldingCheckItem"
          @confirm="confirmChannelHoldingCheck"
          @add-stock="handleAddChannelStock"
        />
        <div class="wizard-actions">
          <el-button @click="handleBack">
            <el-icon><ArrowLeft /></el-icon>
            返回
          </el-button>
          <div class="wizard-actions-right">
            <el-button
              type="success"
              @click="handleComplete"
              :loading="submitting"
            >
              <el-icon><Check /></el-icon>
              完成个人复盘
            </el-button>
          </div>
        </div>
      </div>

      <div v-else-if="currentHolding" class="holding-card">
        <!-- 持仓信息锚点：股票头图 / 指标网格 / K线，不含 AI 复盘与后续折叠模块 -->
        <div data-toc-key="holding">
        <div class="stock-info">
        <div class="stock-info-left">
          <div class="stock-name-row">
            <span class="stock-name">{{ currentHolding.stockName }}</span>
            <el-tag size="small" :type="currentSecurityTypeMeta.tagType">{{ currentSecurityTypeMeta.label }}</el-tag>
            <el-tag size="small" type="info">{{ currentHolding.stockCode }}</el-tag>
            <el-tag v-if="currentHolding.personalReviewStatus === 'DRAFT'" size="small" type="warning">草稿</el-tag>
            <el-tag v-else-if="currentHolding.personalReviewStatus === 'COMPLETED'" size="small" type="success">已完成</el-tag>
            <el-tag v-else size="small" type="info">未编辑</el-tag>
            <!-- 当前股票风险状态标签：危险/注意/安全 三态完整显示（与 AI 复盘总览风险统计口径一致），tooltip 展示触发原因/股池状态 -->
            <el-tooltip
              v-if="currentRiskStatus?.dangerLevel"
              :content="dangerReasonText"
              placement="top"
              effect="dark"
            >
              <el-tag
                v-if="currentRiskStatus?.dangerLevel === 'danger'"
                type="danger" size="small" effect="dark"
                style="margin-left: 4px; cursor: help;"
              >危险</el-tag>
              <el-tag
                v-else-if="currentRiskStatus?.dangerLevel === 'warning'"
                type="warning" size="small"
                style="margin-left: 4px; cursor: help;"
              >注意</el-tag>
              <el-tag
                v-else-if="currentRiskStatus?.dangerLevel === 'safe'"
                type="success" size="small"
                style="margin-left: 4px; cursor: help;"
              >安全</el-tag>
            </el-tooltip>
          </div>
          <!-- 按证券类型展示的关注点提示：股票/ETF/债券关注维度不同 -->
          <div class="stock-focus-tip">
            <el-icon><ChatDotRound /></el-icon>
            <span>{{ currentSecurityTypeMeta.focus }}</span>
          </div>
        </div>
          <div v-if="pnlInfo" class="stock-pnl" :class="{ 'profit': pnlInfo.isProfit, 'loss': !pnlInfo.isProfit }">
            {{ pnlInfo.text }}
          </div>
        </div>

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
                @click="openAdjustHighestProfitDialog"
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


        <!-- K线图 + 盈亏趋势图（共享组件，与 holding-detail 页面共用） -->
        <HoldingTrendCharts
          :snapshots="holdingStore.snapshotHistory"
          :stock-code="currentHolding?.stockCode"
          :cost-price="currentHolding?.costPrice"
          :quantity="currentHolding?.quantity"
          :warning-price="currentWarningPrice"
          :withdrawal-price="currentWithdrawalPrice"
          :is-profit="currentRiskStatus?.isProfit"
          :chart-display-days="chartDisplayDays"
          :channel-buy-range="currentRiskStatus?.channelBuyRange"
          :channel-stop-loss-range="currentRiskStatus?.channelStopLossRange"
          :channel-position="currentRiskStatus?.channelPosition"
          :start-date="holdingStore.snapshotRoundStartDate || ''"
        />
        </div>

        <!-- AI 复盘结果（与股票测评共用 AiStockAssessmentPanel） -->
        <div v-if="currentAiAssessment" data-toc-key="stockAiReview">
          <AiStockAssessmentPanel
            title="AI 复盘"
            :stock="currentAiAssessment"
          />
        </div>

        <!-- 股票评估 -->
        <div class="collapse-card" data-toc-key="assessment">
          <div class="collapse-card__header" @click="toggleSection('assessment')">
            <span class="collapse-card__title">股票评估</span>
            <div class="collapse-card__actions">
              <el-button size="small" type="primary" @click.stop="showAddConditionDialog">
                添加条件
              </el-button>
              <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.assessment }">
                <ArrowDown />
              </el-icon>
            </div>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.assessment" class="collapse-card__body">
              <StockAssessment
                ref="assessmentRef"
                v-if="currentHolding?.stockCode"
                :stock-code="currentHolding.stockCode"
                @change="assessmentConditions = $event"
              />
            </div>
          </el-collapse-transition>
        </div>


        <!-- 策略配置 -->
        <div class="collapse-card" data-toc-key="strategyConfig">
          <div class="collapse-card__header" @click="toggleSection('strategyConfig')">
            <span class="collapse-card__title">策略配置</span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.strategyConfig }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.strategyConfig" class="collapse-card__body">
              <BaseForm
                ref="strategyFormRef"
                :fields="strategyFields"
                :model="strategyForm"
                :rules="strategyRules"
                :columns="4"
                label-width="100px"
                size="small"
              >
                <!-- 备注字段插槽：用户备注输入 + 后端自动生成的锁定提示追加显示（红色） -->
                <template #field-note="{ model }">
                  <el-input
                    v-model="model.note"
                    type="textarea"
                    :rows="2"
                    placeholder="备注信息"
                    :class="{ 'note-has-remark': model.remark }"
                  />
                  <div v-if="model.remark" class="lock-remark-tip">
                    <el-icon><WarningFilled /></el-icon>
                    <span>{{ model.remark }}</span>
                  </div>
                </template>
              </BaseForm>
            </div>
          </el-collapse-transition>
        </div>

        <!-- 条件交易：止盈止损/回落卖出/反弹买入 + 移入的 网格交易/股票锁定/金额锁定 -->
        <div class="collapse-card" data-toc-key="conditionTrading">
          <div class="collapse-card__header" @click="toggleSection('conditionTrading')">
            <span class="collapse-card__title">条件交易</span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.conditionTrading }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.conditionTrading" class="collapse-card__body">
              <!-- 条件交易类型多选栏：勾选 = 启动，启动类型以页签展示，避免一次性平铺全部字段 -->
              <div class="condition-type-bar">
                <span class="condition-type-bar__label">启动类型：</span>
                <el-checkbox-group v-model="conditionActiveTypes">
                  <el-checkbox-button
                    v-for="group in conditionTypeGroups"
                    :key="group.key"
                    :value="group.key"
                  >
                    {{ group.label }}
                  </el-checkbox-button>
                </el-checkbox-group>
              </div>
              <!-- 页签：每个启动类型一个 tab，tab 内展示该类型的配置字段 -->
              <el-tabs v-if="activeConditionGroups.length" v-model="activeConditionTab">
                <el-tab-pane
                  v-for="group in activeConditionGroups"
                  :key="group.key"
                  :name="group.key"
                  :label="group.label"
                >
                  <BaseForm
                    :fields="group.fields"
                    :model="strategyForm"
                    :columns="4"
                    label-width="100px"
                    size="small"
                  />
                  <!-- 网格交易-冻结点列表：换挡时记录当前价/数量/档位，价格回到该价位可一键恢复 -->
                  <div v-if="group.key === 'gridTrading'" class="freeze-points">
                    <div class="freeze-points__header">
                      <span class="freeze-points__title">冻结点</span>
                      <el-button
                        type="primary"
                        size="small"
                        plain
                        @click="recordGridFreezePoint"
                      >
                        记录当前为冻结点
                      </el-button>
                    </div>
                    <div class="freeze-points__tip">
                      换挡时记录当前基准价/买卖数量/档位，价格回到该价位可点击「恢复」整组回填；随本股「保存」动作一起落库。
                    </div>
                    <el-empty
                      v-if="!Array.isArray(strategyForm.gridFreezePoints) || !strategyForm.gridFreezePoints.length"
                      description="暂无冻结点"
                      :image-size="50"
                    />
                    <el-table
                      v-else
                      :data="strategyForm.gridFreezePoints"
                      size="small"
                      border
                    >
                      <el-table-column label="档位" width="90" align="center">
                        <template #default="{ row }">{{ row.tier || '-' }}</template>
                      </el-table-column>
                      <el-table-column prop="price" label="基准价" min-width="90" align="center" />
                      <el-table-column prop="sellQty" label="卖出量" min-width="90" align="center">
                        <template #default="{ row }">{{ row.sellQty ?? '-' }}</template>
                      </el-table-column>
                      <el-table-column prop="buyQty" label="买入量" min-width="90" align="center">
                        <template #default="{ row }">{{ row.buyQty ?? '-' }}</template>
                      </el-table-column>
                      <el-table-column label="操作" width="130" align="center">
                        <template #default="{ row, $index }">
                          <el-button
                            size="small"
                            type="primary"
                            text
                            @click="restoreGridFreezePoint(row)"
                          >恢复</el-button>
                          <el-button
                            size="small"
                            type="danger"
                            text
                            @click="removeGridFreezePoint($index)"
                          >删除</el-button>
                        </template>
                      </el-table-column>
                    </el-table>
                  </div>
                </el-tab-pane>
              </el-tabs>
              <!-- 空态：全部类型取消勾选时提示 -->
              <el-empty v-else description="请至少启动一个条件交易类型" :image-size="60" />
            </div>
          </el-collapse-transition>
        </div>

        <!-- 渠道商参考：独立卡片展示调入区间/止损区间/仓位，仅股票来源为渠道商时显示 -->
        <div
          v-if="isChannelStockSource(strategyForm.stockSource)"
          class="collapse-card"
          data-toc-key="channelRef"
        >
          <div class="collapse-card__header" @click="toggleSection('channelRef')">
            <span class="collapse-card__title">渠道商参考</span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.channelRef }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.channelRef" class="collapse-card__body">
              <BaseForm
                ref="channelFormRef"
                :fields="channelFields"
                :model="strategyForm"
                :rules="channelRules"
                :columns="4"
                label-width="100px"
                size="small"
              />
            </div>
          </el-collapse-transition>
        </div>

        <!-- 股票指标 -->
        <div class="collapse-card" data-toc-key="indicator">
          <div class="collapse-card__header" @click="toggleSection('indicator')">
            <span class="collapse-card__title">股票指标</span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.indicator }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.indicator" class="collapse-card__body">
              <BaseForm
                ref="indicatorFormRef"
                :fields="indicatorFields"
                :model="indicatorForm"
                :rules="indicatorRules"
                :columns="4"
                label-width="100px"
                size="small"
              />
              <!-- 股票评分面板：随指标表单与评估条件实时计算展示 -->
              <StockScorePanel :model="indicatorForm" :conditions="assessmentConditions" />
            </div>
          </el-collapse-transition>
        </div>

        <!-- 复盘笔记（含上一条记录 + 笔记输入） -->
        <div class="collapse-card" data-toc-key="reviewNotes">
          <div class="collapse-card__header" @click="toggleSection('reviewNotes')">
            <span class="collapse-card__title">复盘笔记<span style="color: #f56c6c; margin-left: 4px;">*</span></span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.reviewNotes }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.reviewNotes" class="collapse-card__body">
              <!-- 上一条复盘记录（该股票的历史复盘记录） -->
              <div v-if="previousRecord" class="previous-record">
                <div class="previous-record-content">
                  <div class="prev-stock-info">
                    <span class="prev-stock-name">{{ previousRecord.stockName }}</span>
                    <el-tag size="small" type="info">{{ previousRecord.stockCode }}</el-tag>
                    <span class="prev-review-title">{{ previousRecord.reviewTitle }}</span>
                    <!-- 多条历史记录时：时间可点击，下拉切换其他时间的记录 -->
                    <el-dropdown
                      v-if="previousRecordList.length > 1"
                      trigger="click"
                      class="prev-review-time prev-review-time--switchable"
                      @command="handleSwitchPreviousRecord"
                    >
                      <span class="prev-review-time__trigger">
                        {{ previousRecord.reviewTime?.slice(0, 10) }}
                        <el-icon class="prev-review-time__arrow"><ArrowDown /></el-icon>
                      </span>
                      <template #dropdown>
                        <el-dropdown-menu>
                          <el-dropdown-item
                            v-for="(record, index) in previousRecordList"
                            :key="record.reviewId ?? index"
                            :command="index"
                            :disabled="index === currentPreviousIndex"
                          >
                            {{ record.reviewTime?.slice(0, 10) }} {{ record.reviewTitle }}
                          </el-dropdown-item>
                        </el-dropdown-menu>
                      </template>
                    </el-dropdown>
                    <span v-else class="prev-review-time">{{ previousRecord.reviewTime?.slice(0, 10) }}</span>
                  </div>
                  <!-- 昨日预计（从历史笔记【预计明日】行解析，红涨绿跌配色） -->
                  <div v-if="previousPrediction" class="prev-prediction">
                    <span class="prev-prediction-label">昨日预计：</span>
                    <span class="prev-prediction-value" :class="predictionClass(previousPrediction)">
                      {{ previousPrediction }}
                    </span>
                  </div>
                  <!-- 昨日股票方案（从历史笔记【股票方案】行解析） -->
                  <div v-if="previousStockPlan" class="prev-prediction">
                    <span class="prev-prediction-label">昨日方案：</span>
                    <span class="prev-prediction-value flat">{{ previousStockPlan }}</span>
                  </div>
                  <div v-if="previousNoteContent" class="prev-note">
                    <span class="prev-note-label">笔记：</span>
                    <span class="prev-note-text">{{ previousNoteContent }}</span>
                  </div>
                  <div v-else class="prev-note empty">无笔记</div>
                </div>
              </div>
              <div v-else-if="previousRecordLoading" class="previous-record">
                <span class="prev-loading">查询中...</span>
              </div>

              <div class="review-input-section">
                <!-- 预计明天涨跌下拉框 + 今日涨跌提示（红涨绿跌配色） -->
                <div class="review-prediction-row">
                  <span class="review-prediction-label">预计明天涨跌</span>
                  <el-select
                    v-model="currentPrediction"
                    placeholder="请选择"
                    size="small"
                    clearable
                    class="review-prediction-select"
                  >
                    <el-option v-for="opt in EXPECT_OPTIONS" :key="opt" :label="opt" :value="opt" />
                  </el-select>
                  <span v-if="todayChangeText" class="review-today-change" :class="todayChangeClass">
                    今日：{{ todayChangeText }}
                  </span>
                </div>
                <!-- 股票方案：按计算模型（盈利/亏本）切换数据字典选项 -->
                <div class="review-prediction-row">
                  <span class="review-prediction-label">股票方案</span>
                  <DictSelect
                    v-model="currentStockPlan"
                    :dict-key="stockPlanDictKey"
                    placeholder="请选择"
                    size="small"
                    clearable
                    width="120px"
                    class="review-prediction-select"
                  />
                </div>
                <el-input
                  v-model="currentNote"
                  type="textarea"
                  :rows="8"
                  placeholder="请在模板基础上补充复盘内容..."
                  class="review-textarea"
                />
              </div>
            </div>
          </el-collapse-transition>
        </div>

        <!-- 关联计划卡片：放在持仓卡片末尾 -->
        <div class="collapse-card plan-review-card" data-toc-key="planReview">
          <div class="collapse-card__header" @click="toggleSection('planReview')">
            <span class="collapse-card__title">
              关联计划
              <el-badge
                v-if="pendingReviewPlans.length > 0"
                :value="pendingReviewPlans.length"
                type="danger"
                class="plan-badge"
              />
            </span>
            <div class="collapse-card__actions">
              <el-button size="small" type="primary" @click.stop="handleAddPlan">
                <el-icon><Plus /></el-icon> 添加计划
              </el-button>
              <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.planReview }">
                <ArrowDown />
              </el-icon>
            </div>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.planReview" class="collapse-card__body">
              <!-- 加载中 -->
              <div v-if="stockPlansLoading" class="plan-loading">
                <el-skeleton :rows="3" animated />
              </div>

              <!-- 空状态 -->
              <el-empty
                v-else-if="currentStockPlans.length === 0"
                description="该股票暂无关联计划"
                :image-size="60"
              >
                <el-button type="primary" size="small" @click="handleAddPlan">添加计划</el-button>
              </el-empty>

              <template v-else>
                <!-- 待复盘组 -->
                <div v-if="pendingReviewPlans.length > 0" class="plan-group">
                  <div class="plan-group__title">待复盘（{{ pendingReviewPlans.length }}）</div>
                  <div
                    v-for="plan in pendingReviewPlans"
                    :key="plan.id"
                    class="plan-item"
                  >
                    <div class="plan-item__main">
                      <div class="plan-item__header">
                        <el-tag :type="actionTagType(plan.action)" size="small" effect="light">
                          {{ actionLabel(plan.action) }}
                        </el-tag>
                        <span v-if="plan.targetPrice" class="plan-item__price">¥{{ plan.targetPrice?.toFixed(3) }} 目标价</span>
                        <span class="plan-item__date">📅 {{ normalizePlanDate(plan.planDate) }}</span>
                        <el-tag :type="planStatusTagType(plan.status)" size="small" effect="plain">
                          {{ planStatusLabel(plan.status) }}
                        </el-tag>
                      </div>
                      <div v-if="plan.content" class="plan-item__content">{{ plan.content }}</div>
                    </div>
                    <el-button size="small" type="primary" @click="handleReviewPlan(plan)">复盘</el-button>
                  </div>
                </div>

                <!-- 已复盘组（默认折叠） -->
                <div v-if="reviewedPlans.length > 0" class="plan-group plan-group--reviewed">
                  <el-collapse v-model="reviewedPlansCollapsed">
                    <el-collapse-item name="reviewed">
                      <template #title>
                        <span class="plan-group__title">已复盘（{{ reviewedPlans.length }}）</span>
                      </template>
                      <div
                        v-for="plan in reviewedPlans"
                        :key="plan.id"
                        class="plan-item plan-item--reviewed"
                      >
                        <div class="plan-item__main">
                          <div class="plan-item__header">
                            <el-tag :type="actionTagType(plan.action)" size="small" effect="light">
                              {{ actionLabel(plan.action) }}
                            </el-tag>
                            <span class="plan-item__date">📅 {{ normalizePlanDate(plan.planDate) }}</span>
                            <el-tag type="success" size="small" effect="plain">已复盘</el-tag>
                            <el-tag :type="plan.targetReached ? 'success' : 'danger'" size="small">
                              {{ plan.targetReached ? '✓ 已达标' : '✗ 未达标' }}
                            </el-tag>
                            <span
                              v-if="!plan.targetReached && plan.completionRate != null"
                              class="plan-item__completion"
                            >
                              完成度 {{ plan.completionRate }}%
                            </span>
                          </div>
                          <div v-if="plan.reviewNote" class="plan-item__content">{{ plan.reviewNote }}</div>
                        </div>
                        <el-button size="small" link @click="handleViewReviewedPlan(plan)">查看详情</el-button>
                      </div>
                    </el-collapse-item>
                  </el-collapse>
                </div>

                <!-- 引导提示：有待复盘计划时提醒先完成计划复盘 -->
                <div v-if="pendingReviewPlans.length > 0" class="plan-review-tip">
                  请先完成待复盘计划后再进入下一只
                </div>
              </template>
            </div>
          </el-collapse-transition>
        </div>

        <!-- 关联事件卡片：当前股票关联的事件及最新进展（AI建议/状态/评估时间） -->
        <div class="collapse-card event-review-card" data-toc-key="eventTracking">
          <div class="collapse-card__header" @click="toggleSection('eventTracking')">
            <span class="collapse-card__title">
              关联事件
              <el-badge
                v-if="currentStockEvents.length > 0"
                :value="currentStockEvents.length"
                type="warning"
                class="event-badge"
              />
            </span>
            <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.eventTracking }">
              <ArrowDown />
            </el-icon>
          </div>
          <el-collapse-transition>
            <div v-show="sectionCollapseMap.eventTracking" class="collapse-card__body">
              <!-- 关联事件加载骨架 -->
              <div v-if="eventsLoading && currentStockEvents.length === 0" class="event-loading">
                <el-skeleton :rows="2" animated />
              </div>
              <!-- 用户创建的关联事件列表（有则展示） -->
              <div v-else-if="currentStockEvents.length > 0" class="event-section">
                <div class="event-section__title">
                  <span>关联事件</span>
                  <el-badge
                    :value="currentStockEvents.length"
                    type="warning"
                    class="event-badge"
                  />
                </div>
                <div class="event-list">
                  <div
                    v-for="evt in currentStockEvents"
                    :key="evt.id"
                    class="event-item"
                  >
                    <div class="event-item__header">
                      <span class="event-item__title">{{ evt.title }}</span>
                      <el-tag size="small" :type="evtLevelTagType(evt.level)">{{ evtLevelLabel(evt.level) }}</el-tag>
                      <el-tag size="small" :type="evtStatusTagType(evt.status)">{{ evtStatusLabel(evt.status) }}</el-tag>
                      <el-tag size="small" :type="evtAiEvalTagType(evt.aiEvalStatus)" effect="plain">
                        {{ evtAiEvalLabel(evt.aiEvalStatus) }}
                      </el-tag>
                      <span v-if="evt.impact" class="event-item__impact" :class="evtImpactClass(evt.impact)">
                        {{ evt.impact }}
                      </span>
                      <span class="event-item__time">
                        关注 {{ formatDateOnly(evt.followedAt) }}
                        <template v-if="evt.evaluatedAt"> · 评估 {{ formatDateOnly(evt.evaluatedAt) }}</template>
                      </span>
                    </div>
                    <el-tooltip
                      v-if="evt.aiSuggest"
                      :content="evt.aiSuggest"
                      placement="top"
                      :show-after="400"
                    >
                      <div class="event-item__suggest">{{ evt.aiSuggest }}</div>
                    </el-tooltip>
                  </div>
                </div>
              </div>

              <!-- 近3天公告 / 重要资讯（妙想搜索，始终显示区块标题，内容按状态渲染） -->
              <div class="event-section news-section" :class="{ 'is-divider': currentStockEvents.length > 0 }">
                <div class="event-section__title">
                  <span>近3天公告 / 重要资讯</span>
                  <el-badge
                    v-if="currentStockRecentNews.length > 0"
                    :value="currentStockRecentNews.length"
                    type="primary"
                    class="event-badge"
                  />
                  <el-tag v-if="newsLoading" size="small" type="info" effect="plain" class="news-loading-tag">
                    <el-icon class="is-loading"><Loading /></el-icon>
                    &nbsp;妙想搜索中…
                  </el-tag>
                </div>
                <!-- 公告加载骨架 -->
                <div v-if="newsLoading && currentStockRecentNews.length === 0" class="event-loading">
                  <el-skeleton :rows="2" animated />
                </div>
                <!-- 公告空态：仅当完全无内容且非 loading 时给出文字提示 -->
                <div v-else-if="currentStockRecentNews.length === 0" class="news-empty">
                  近3天暂无公告或重要资讯
                </div>
                <!-- 公告列表 -->
                <div v-else class="news-list">
                  <div
                    v-for="(item, idx) in currentStockRecentNews"
                    :key="`${item.date}-${item.title}-${idx}`"
                    class="news-item"
                  >
                    <div class="news-item__header">
                      <el-tag size="small" :type="newsTypeTagType(item.type)" effect="light">
                        {{ newsTypeLabel(item.type) }}
                      </el-tag>
                      <el-tag v-if="item.rating" size="small" type="warning" effect="plain">
                        {{ item.rating }}
                      </el-tag>
                      <el-tag v-if="item.institution" size="small" type="info" effect="plain">
                        {{ item.institution }}
                      </el-tag>
                      <span class="news-item__date">{{ item.date }}</span>
                    </div>
                    <div class="news-item__title" :title="item.title">{{ item.title }}</div>
                    <el-tooltip
                      v-if="item.summary"
                      :content="item.summary"
                      placement="top"
                      :show-after="500"
                    >
                      <div class="news-item__summary">{{ item.summary }}</div>
                    </el-tooltip>
                    <a
                      v-if="item.sourceUrl"
                      :href="item.sourceUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="news-item__link"
                    >
                      查看原文 <el-icon><Link /></el-icon>
                    </a>
                  </div>
                </div>
              </div>

              <!-- 完全空态：用户关联事件为空 && 公告资讯也为空（且加载完成）→ 替代之前的 el-empty -->
              <el-empty
                v-if="
                  !eventsLoading &&
                  !newsLoading &&
                  currentStockEvents.length === 0 &&
                  currentStockRecentNews.length === 0
                "
                description="该股票暂无关联事件，且近3天暂无公告或重要资讯"
                :image-size="60"
              />
            </div>
          </el-collapse-transition>
        </div>


        <div class="wizard-actions">
          <el-button @click="handlePrev" :disabled="currentIndex === 0">
            <el-icon><ArrowLeft /></el-icon>
            上一只
          </el-button>
          <div class="wizard-actions-right">
            <el-button size="default" @click="handleAddPlan">
              <el-icon><Plus /></el-icon>
              添加计划
            </el-button>
            <el-button type="primary" @click="handleNext" v-if="!allDraft">
              下一只
              <el-icon><ArrowRight /></el-icon>
            </el-button>
          </div>
        </div>
      </div>
    </template>
      </div>

      <!-- 右侧悬浮目录：点击跳转各复盘模块，滚动自动高亮当前模块 -->
      <FloatingToc
        ref="floatingTocRef"
        :items="tocItems"
        :scroll-delay="300"
        @select="handleTocSelect"
      />
    </div>
  </div>

  <!-- 添加计划弹框 -->
  <PlanFormDialog
    v-model="showPlanDialog"
    :stock-code="currentHolding?.stockCode || ''"
    :stock-name="currentHolding?.stockName || ''"
    :default-date="defaultPlanDate"
    :default-content="planDefaultContent"
    :loading="planSubmitting"
    @confirm="handlePlanConfirm"
  />

  <!-- 计划复盘弹窗 -->
  <ReviewPlanDialog
    v-model="showReviewPlanDialog"
    :plan="currentReviewPlan"
    :submitting="reviewPlanSubmitting"
    @confirm="handleReviewPlanConfirm"
  />

  <!-- 渠道商新增股票弹窗：标题携带渠道商名称，明确操作对象 -->
  <ChannelStockDialog
    v-model="addStockDialogVisible"
    :channel-name="addStockChannelName"
    :loading="addStockSaving"
    @confirm="handleAddStockConfirm"
  />

  <!-- 调整最高盈利弹窗：手动修改最高盈利锚点，重新计算警戒/撤离价格 -->
  <el-dialog
    v-model="adjustDialogVisible"
    title="调整本轮最高盈利"
    width="560px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <el-form
      ref="adjustFormRef"
      :model="adjustForm"
      :rules="adjustFormRules"
      label-width="110px"
      class="adjust-highest-profit-form"
    >
      <!-- 当前最高盈利（只读） -->
      <el-form-item label="当前最高盈利">
        <span class="read-only-value" :class="formatPnlClass(currentHighestProfit)">
          {{ formatHighestProfit(currentHighestProfit) }}
        </span>
      </el-form-item>
      <!-- 当前盈亏（只读，参考） -->
      <el-form-item label="当前盈亏">
        <span class="read-only-value" :class="pnlInfo?.isProfit ? 'profit' : 'loss'">
          {{ pnlInfo?.text ?? '-' }}
        </span>
      </el-form-item>
      <!-- 输入新最高盈利 -->
      <el-form-item label="新最高盈利" prop="newHighestProfit">
        <el-input-number
          v-model="adjustForm.newHighestProfit"
          :precision="2"
          :step="100"
          :min="-10000000"
          :max="100000000"
          controls-position="right"
          style="width: 220px"
          placeholder="输入新的最高盈利（元）"
        />
        <div class="form-tip">
          支持任意数字（含负数/低于当前盈亏）。常用于：错过警戒线、新一轮买入重置。
        </div>
      </el-form-item>
    </el-form>

    <!-- 实时预览区块 -->
    <div v-if="adjustPreview" class="adjust-preview-block">
      <div class="preview-title">调整预览</div>

      <!-- 输入值低于当前盈亏：场景提示 -->
      <el-alert
        v-if="adjustPreview.belowCurrentUnrealized"
        type="warning"
        :closable="false"
        show-icon
        title="输入值低于当前实际盈亏"
        description="此操作通常用于「上午卖完下午又买入」新一轮持仓场景。后续若当日上传快照，实际盈亏超过该值时系统会自动覆盖回更高值。"
      />

      <!-- 模式切换或线%变化：醒目提示 -->
      <el-alert
        v-if="adjustPreview.lineChangedWarning.switched"
        :type="adjustPreview.mode === 'profit' ? 'success' : 'warning'"
        :closable="false"
        show-icon
      >
        <template #title>
          模式切换：{{ adjustPreview.oldMode === 'profit' ? '盈利模式' : '亏损模式' }}
          → {{ adjustPreview.mode === 'profit' ? '盈利模式' : '亏损模式' }}
        </template>
        <div class="line-change-details">
          <div>
            警戒线：{{ adjustPreview.lineChangedWarning.oldWarning.toFixed(2) }}%
            <el-icon><ArrowRight /></el-icon>
            <b>{{ adjustPreview.lineChangedWarning.newWarning.toFixed(2) }}%</b>
            <el-tag
              v-if="adjustPreview.lineChangedWarning.userPreservedWarning"
              size="small"
              type="info"
              class="preserve-tag"
            >保留用户自定义</el-tag>
            <el-tag v-else size="small" type="success" class="preserve-tag">同步字典默认</el-tag>
          </div>
          <div>
            撤离线：{{ adjustPreview.lineChangedWarning.oldWithdrawal.toFixed(2) }}%
            <el-icon><ArrowRight /></el-icon>
            <b>{{ adjustPreview.lineChangedWarning.newWithdrawal.toFixed(2) }}%</b>
            <el-tag
              v-if="adjustPreview.lineChangedWarning.userPreservedWithdrawal"
              size="small"
              type="info"
              class="preserve-tag"
            >保留用户自定义</el-tag>
            <el-tag v-else size="small" type="success" class="preserve-tag">同步字典默认</el-tag>
          </div>
        </div>
      </el-alert>

      <!-- 指标对比表：警戒/撤离价格、回撤比例 -->
      <div class="preview-grid">
        <div class="preview-row preview-row--header">
          <span>指标</span>
          <span>调整前</span>
          <span>调整后</span>
          <span>变化</span>
        </div>
        <div class="preview-row">
          <span class="row-label">警戒价格</span>
          <span>{{ adjustPreview.oldWarningPrice.toFixed(3) }}</span>
          <span class="new-val warning-price">{{ adjustPreview.warningPrice.toFixed(3) }}</span>
          <span :class="priceChangeClass(adjustPreview.warningPrice, adjustPreview.oldWarningPrice)">
            {{ formatDeltaPercent(adjustPreview.warningPrice, adjustPreview.oldWarningPrice) }}
          </span>
        </div>
        <div class="preview-row">
          <span class="row-label">撤离价格</span>
          <span>{{ adjustPreview.oldWithdrawalPrice.toFixed(3) }}</span>
          <span class="new-val withdrawal-price">{{ adjustPreview.withdrawalPrice.toFixed(3) }}</span>
          <span :class="priceChangeClass(adjustPreview.withdrawalPrice, adjustPreview.oldWithdrawalPrice)">
            {{ formatDeltaPercent(adjustPreview.withdrawalPrice, adjustPreview.oldWithdrawalPrice) }}
          </span>
        </div>
        <div class="preview-row">
          <span class="row-label">当前跌落</span>
          <span>{{ Number(adjustPreview.oldDrawdown || 0).toFixed(2) }}%</span>
          <span class="new-val">{{ adjustPreview.currentDrawdown.toFixed(2) }}%</span>
          <span :class="Number(adjustPreview.currentDrawdown) > Number(adjustPreview.oldDrawdown) ? 'down' : 'up'">
            {{ formatDeltaPercent(adjustPreview.currentDrawdown, adjustPreview.oldDrawdown, true) }}
          </span>
        </div>
      </div>

      <!-- 操作说明：明确告知用户后续快照覆盖行为 -->
      <div class="adjust-operation-tip">
        <el-icon><WarningFilled /></el-icon>
        <span>
          注意：后续上传快照时，若实际盈亏（unrealizedPnl）超过手动设置值，
          系统会自动保留更高值（符合「最高盈利」语义）。如需重置，请在快照后再次调整。
        </span>
      </div>
    </div>

    <template #footer>
      <el-button @click="adjustDialogVisible = false">取消</el-button>
      <el-button
        type="primary"
        :loading="adjustSubmittingRef"
        :disabled="!adjustPreview"
        @click="confirmAdjustHighestProfit"
      >
        确认调整
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewPersonal' })

import { ref, reactive, computed, watch, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowLeft, ArrowRight, ArrowDown, Check, Plus, WarningFilled, DataAnalysis, ChatDotRound, QuestionFilled, Bell, Loading, Link, Edit } from '@element-plus/icons-vue'
import StockAssessment from '@/components/stock/StockAssessment.vue'
import { HoldingTrendCharts, StockScorePanel } from '@/components/stock'
import { BaseForm, DictSelect } from '@/components/base'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import StockTabBar from '@/components/reviews/StockTabBar.vue'
import WatchlistPurchaseCheck from '@/components/reviews/WatchlistPurchaseCheck.vue'
import ChannelHoldingCheck from '@/components/reviews/ChannelHoldingCheck.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import ReviewPlanDialog from '@/views/plans/ReviewPlanDialog.vue'
import ChannelStockDialog from '@/components/investment/ChannelStockDialog.vue'
import type { ChannelStockFormData } from '@/components/investment/ChannelStockDialog.vue'
import { isChannelStockSource } from '@/constants/strategyConfig'
import { addChannelStock } from '@/api/channel'
import { usePersonalReview } from '@/composables/usePersonalReview'
import { mapToStockAiAssessment } from '@/types/stockAi'
// @ts-ignore - holidays.js 无类型声明
import { getNextWorkingDay } from '@/utils/holidays'
import { getSecurityTypeMeta } from '@/utils/securityType'
import {
  levelLabel as evtLevelLabel,
  levelTagType as evtLevelTagType,
  statusLabel as evtStatusLabel,
  statusTagType as evtStatusTagType,
  aiEvalLabel as evtAiEvalLabel,
  aiEvalTagType as evtAiEvalTagType,
} from '@/utils/investmentEvent'

const {
  // 状态
  loading, submitting, aiRetryLoading, review, holdings, currentIndex,
  previousRecord, previousRecordLoading, previousRecordList, currentPreviousIndex,
  sectionCollapseMap, strategyFormRef,
  assessmentRef, assessmentConditions, showPlanDialog, planSubmitting, planDefaultContent,
  // 关联计划相关状态
  stockPlansLoading,
  showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
  // 策略配置
  strategyForm, strategyFields, strategyRules,
  // 条件交易（多选栏 + 页签展示：启动类型状态 / 类型分组）
  conditionActiveTypes, conditionTypeGroups,
  // 渠道商参考（独立卡片）
  channelFields, channelRules, channelFormRef,
  // 股票指标
  indicatorForm, indicatorFields, indicatorRules, indicatorFormRef,
  // Store
  holdingStore,
  // 计算属性
  currentHolding, currentNote, currentReviewDate, aiReviewResult,
  canPersonalReview, aiProgressText, aiFullyDone, needAiRetry, isAiRunning, aiProgressPercent,
  currentPrediction, todayChangeText, officialQuote, EXPECT_OPTIONS,
  currentStockPlan, stockPlanDictKey,
  completedCount, uneditedHoldings, allDraft, progress,
  watchlistPurchaseCheck, purchaseCheckLoading, purchaseCheckAiLoading, purchaseCheckSaving,
  purchaseCheckConfirmed,
  channelHoldingCheck, channelHoldingCheckLoading, channelHoldingCheckAiLoading, channelHoldingCheckSaving,
  runWatchlistPurchaseAi, updatePurchaseCheckItem, confirmWatchlistPurchaseCheck,
  runChannelHoldingCheckAiMethod, updateChannelHoldingCheckItem, confirmChannelHoldingCheck,
  refreshChannelHoldingCheck,
  currentStockPlans, pendingReviewPlans, reviewedPlans, normalizePlanDate,
  // 关联事件（每股卡片 + 总览区）
  currentStockEvents, reviewRelatedEvents, eventsLoading,
  // 近3天公告/重要资讯（每股卡片，妙想搜索）
  currentStockRecentNews, newsLoading,
  pnlInfo, currentRiskStatus, currentDrawdownFormatted, dangerReasonText, matchedTrendRule,
  currentWarningPrice, currentWithdrawalPrice,
  currentWarningLine, currentWithdrawalLine, currentGridTier,
  currentGridTradingLabel,
  costPriceText, brokerCostText, holdingCostText, stockLockText, amountLockText,
  currentHighestProfit, adjustSubmittingRef,
  previewAdjustHighestProfit, handleAdjustHighestProfit,
  // 图表配置
  chartDisplayDays,
  // 方法
  retryAiAnalysis,
  handlePrev, handleNext, handleAddPlan, handlePlanConfirm,
  handleReviewPlan, handleReviewPlanConfirm,
  handleSwitchPreviousRecord,
  parsePrediction, stripPredictionLine, parseStockPlan, stripStructuredLines,
  handleComplete, handleBack, handleTabClick,
  toggleSection,
} = usePersonalReview()

/** 启动中的条件交易类型分组（页签渲染用，仅展示多选栏勾选的类型） */
const activeConditionGroups = computed(() =>
  conditionTypeGroups.filter((g: any) => conditionActiveTypes.value.includes(g.key))
)

/** 当前持股的证券类型元信息（股票/ETF/债券，含标签与关注点提示） */
const currentSecurityTypeMeta = computed(() =>
  getSecurityTypeMeta(currentHolding.value?.stockCode)
)

/** 当前激活的条件交易页签（默认第一个启动类型） */
const activeConditionTab = ref('')

/**
 * 条件交易类型勾选变化时，若当前激活页签被取消勾选，自动切换到剩余第一个启动类型
 * （全部取消时清空，展示空态提示）
 */
watch(activeConditionGroups, (groups) => {
  if (!groups.length) {
    activeConditionTab.value = ''
    return
  }
  if (!groups.some((g: any) => g.key === activeConditionTab.value)) {
    activeConditionTab.value = groups[0].key
  }
}, { immediate: true })

/** 是否已启动网格交易（决定是否展示冻结点区块） */
const gridTradingActive = computed(() => conditionActiveTypes.value.includes('gridTrading'))

/** 「记录当前为冻结点」：以当前表单网格参数生成一条冻结点记录 */
function recordGridFreezePoint() {
  const price = strategyForm.gridBasePrice
  if (price === undefined || price === null || price === '') {
    ElMessage.warning('请先填写网格基准价，再记录冻结点')
    return
  }
  // tier 优先取表单当前选中的网格档位（用户刚修改的值），
  // 而非 currentGridTier（读后端已保存数据，修改后未保存时仍是旧值）
  const tier = strategyForm.gridTrading || currentGridTier.value || ''
  const fpList = Array.isArray(strategyForm.gridFreezePoints) ? strategyForm.gridFreezePoints : []
  fpList.push({
    price,
    sellQty: strategyForm.gridSellQty,
    buyQty: strategyForm.gridBuyQty,
    tier,
    createdAt: new Date().toISOString(),
  })
  strategyForm.gridFreezePoints = fpList
  ElMessage.success('已记录冻结点，保存后生效')
}

/** 「恢复」某冻结点：整组回填 基准价/卖出数量/买入数量（档位仅展示不写回） */
function restoreGridFreezePoint(fp: any) {
  strategyForm.gridBasePrice = fp.price
  strategyForm.gridSellQty = fp.sellQty
  strategyForm.gridBuyQty = fp.buyQty
  ElMessage.success('已恢复该冻结点的网格参数')
}

/** 「删除」某冻结点 */
function removeGridFreezePoint(index: number) {
  const fpList = Array.isArray(strategyForm.gridFreezePoints)
    ? strategyForm.gridFreezePoints.slice()
    : []
  fpList.splice(index, 1)
  strategyForm.gridFreezePoints = fpList
}

/** 近3天公告/资讯类型中文标签 */
function newsTypeLabel(type: string) {
  switch (type) {
    case 'NOTICE': return '公告'
    case 'RESEARCH': return '研报'
    case 'INV_NEWS': return '财经资讯'
    case 'NEWS': return '新闻'
    case 'OTHER': return '其他'
    default: return String(type || '资讯')
  }
}

/** 近3天公告/资讯类型 el-tag 颜色映射 */
function newsTypeTagType(type: string): '' | 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (type) {
    case 'NOTICE': return 'danger'   // 公告：红色（重要、权威、必看）
    case 'RESEARCH': return 'success' // 研报：绿色
    case 'INV_NEWS': return 'primary' // 财经资讯：蓝色
    case 'NEWS': return 'info'        // 一般新闻：灰色
    default: return 'info'
  }
}

/** 添加计划默认日期：复盘日之后的下一个工作日（跳过周末与法定节假日） */
const defaultPlanDate = computed(() => getNextWorkingDay(currentReviewDate.value || undefined))

/** 当前持股对应的统一 AI 评估结构（与股票测评页一致） */
const currentAiAssessment = computed(() => {
  const holding = currentHolding.value
  if (!holding) return null
  const stocks = aiReviewResult.value?.stocks
  const matched = Array.isArray(stocks)
    ? stocks.find((s: any) => String(s.code) === String(holding.stockCode))
    : null
  const base = mapToStockAiAssessment(matched, holding)
  if (!base) return null
  // 与「今日涨跌」共用权威日K，覆盖收盘价/涨跌幅/数据日期
  const quote = officialQuote.value
  if (quote && Number.isFinite(Number(quote.close)) && Number(quote.close) > 0) {
    base.price = Number(quote.close)
    base.changePct = quote.changePct != null && Number.isFinite(Number(quote.changePct))
      ? Number(quote.changePct)
      : null
    base.dataDate = quote.tradeDate || base.dataDate || ''
  }
  return base
})

/**
 * 成交量格式化：股 → 万手/手（与后端 applyAuthoritativeQuotesToAiResult 的 formatVolumeText 口径一致）
 * 无有效成交量时返回 '-'（不编造数据）
 */
function formatVolumeText(volumeShares) {
  if (volumeShares == null || !Number.isFinite(Number(volumeShares)) || Number(volumeShares) <= 0) return '-'
  const v = Number(volumeShares)
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}万手`
  if (v >= 100) return `${(v / 100).toFixed(0)}手`
  return `${v}股`
}

/** 当前股票成交量（来自权威日K，与收盘价同源） */
const currentVolume = computed(() => formatVolumeText(officialQuote.value?.volume))

/** 已复盘组折叠状态（默认折叠） */
const reviewedPlansCollapsed = ref<string[]>([])

/** 上一条记录中的昨日预计（从笔记文本解析【预计明日】） */
const previousPrediction = computed(() => parsePrediction(previousRecord.value?.note))
/** 上一条记录中的昨日股票方案（从笔记文本解析【股票方案】） */
const previousStockPlan = computed(() => parseStockPlan(previousRecord.value?.note))
/** 上一条记录笔记内容（去除结构化标签行，避免与昨日预计/方案重复展示） */
const previousNoteContent = computed(() => stripStructuredLines(previousRecord.value?.note))
/** 涨跌颜色类：红涨绿跌（A股惯例），横盘灰色 */
function predictionClass(val) {
  if (val === '上涨') return 'up'
  if (val === '下跌') return 'down'
  return 'flat'
}
/** 今日涨跌颜色类（文案格式：上涨 +2.35% / 下跌 -1.20%） */
const todayChangeClass = computed(() => predictionClass(todayChangeText.value?.split(' ')[0]))

/**
 * 悬浮目录项：key 对应页面锚点 data-toc-key，label 为目录显示名
 * 渠道商参考仅渠道商来源展示；单股「AI 复盘」仅有评估结果时展示
 */
const tocItems = computed(() => {
  if (allDraft.value) {
    const items = [
      { key: 'aiReview', label: 'AI 复盘总览' },
      { key: 'watchlistPurchase', label: '关注股购入检查' },
    ]
    // 渠道商持仓检查：关注股购入检查确认后展示时加入目录
    if (purchaseCheckConfirmed.value) {
      items.push({ key: 'channelHoldingCheck', label: '渠道商持仓检查' })
    }
    return items
  }
  const items = [
    { key: 'aiReview', label: 'AI 复盘总览' },
    { key: 'holding', label: '持仓信息' },
    { key: 'stockAiReview', label: 'AI 复盘' },
    { key: 'assessment', label: '股票评估' },
    { key: 'strategyConfig', label: '策略配置' },
    { key: 'conditionTrading', label: '条件交易' },
    { key: 'channelRef', label: '渠道商参考' },
    { key: 'indicator', label: '股票指标' },
    { key: 'reviewNotes', label: '复盘笔记' },
    { key: 'planReview', label: '关联计划' },
    { key: 'eventTracking', label: '关联事件' },
  ]
  return items.filter((i) => {
    if (i.key === 'channelRef') return isChannelStockSource(strategyForm.stockSource)
    if (i.key === 'stockAiReview') return !!currentAiAssessment.value
    return true
  })
})
const floatingTocRef = ref()

/**
 * 点击目录项：折叠卡片先自动展开；滚动由 FloatingToc（scrollDelay=300）负责
 * @param key 目录项 key（即锚点 data-toc-key）
 */
function handleTocSelect(key: string) {
  // 非折叠模块无需展开（持仓信息 / 单股 AI 复盘）
  if (key === 'holding' || key === 'stockAiReview') return
  if (sectionCollapseMap[key] === false) {
    sectionCollapseMap[key] = true
  }
}

// 切换股票或目录项变化后，刷新悬浮目录高亮位置
watch(() => currentHolding.value, () => {
  floatingTocRef.value?.refresh()
})
watch(tocItems, () => {
  floatingTocRef.value?.refresh()
})

/** 操作方向标签映射（红涨绿跌，A股惯例） */
const actionLabelMap: Record<string, string> = { BUY: '买入', SELL: '卖出', WATCH: '关注' }
const actionLabel = (action: string) => actionLabelMap[action] || action
const actionTagTypeMap: Record<string, string> = { BUY: 'danger', SELL: 'success', WATCH: 'info' }
const actionTagType = (action: string) => actionTagTypeMap[action] || 'info'

/** 计划状态标签映射 */
const planStatusLabelMap: Record<string, string> = {
  PENDING: '待执行', EXECUTED: '已执行', REVIEWED: '已复盘', CANCELLED: '已取消', SKIPPED: '已跳过',
}
const planStatusLabel = (status: string) => planStatusLabelMap[status] || status
const planStatusTagTypeMap: Record<string, string> = {
  PENDING: '', EXECUTED: 'warning', REVIEWED: 'success', CANCELLED: 'info', SKIPPED: 'info',
}
const planStatusTagType = (status: string) => planStatusTagTypeMap[status] || 'info'

/** 查看已复盘计划详情（只读提示，已复盘计划不可修改） */
function handleViewReviewedPlan(plan: any) {
  const completion = plan.completionRate != null ? `，完成度 ${plan.completionRate}%` : ''
  ElMessage.info(`已复盘计划不可修改：${plan.targetReached ? '已达标' : '未达标'}${completion}`)
}

/** 收盘价格式化：无值显示 -（禁止用假数据凑数） */
function formatClosePrice(val: unknown): string {
  const num = Number(val)
  if (val == null || val === '' || isNaN(num) || num <= 0) return '-'
  return num.toFixed(3)
}

/** 日期归一为 YYYY-MM-DD（关联事件评估/关注时间展示） */
function formatDateOnly(val: unknown): string {
  if (!val) return '-'
  return String(val).slice(0, 10)
}

/** 关联事件影响方向颜色：利好红 / 利空绿 / 中性灰（A股惯例） */
function evtImpactClass(impact: string): string {
  if (impact === '利好') return 'impact-up'
  if (impact === '利空') return 'impact-down'
  return 'impact-flat'
}

/** 金额格式化：≥1万显示"xx.xx 万"，否则保留两位小数 */
function formatMoney(val: any): string {
  const num = Number(val)
  if (isNaN(num)) return '-'
  if (Math.abs(num) >= 10000) return `${(num / 10000).toFixed(2)} 万`
  return num.toFixed(2)
}

/** 盈亏率格式化：带正负号与百分号 */
function formatPnl(val: any): string {
  const num = Number(val)
  if (isNaN(num)) return '-'
  return `${num >= 0 ? '+' : ''}${num.toFixed(2)}%`
}

/** 盈亏颜色类名：红盈绿亏（A股惯例） */
function pnlClass(val: any): string {
  const num = Number(val)
  if (isNaN(num)) return ''
  return num >= 0 ? 'ai-pnl-profit' : 'ai-pnl-loss'
}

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

/** 打开添加条件弹窗（委托 StockAssessment 组件内部弹窗） */
function showAddConditionDialog() {
  assessmentRef.value?.openAddConditionDialog?.()
}

/* ===== 渠道商新增股票弹窗（渠道商持仓检查面板内） ===== */

const addStockDialogVisible = ref(false)
const addStockChannelId = ref<number | null>(null)
/** 当前正在操作的渠道商名称（弹窗标题展示，明确操作对象） */
const addStockChannelName = ref('')
const addStockSaving = ref(false)

/** 打开渠道商新增股票弹窗（记录渠道商 id 与名称） */
function handleAddChannelStock(channelId: number, channelName: string) {
  addStockChannelId.value = channelId
  addStockChannelName.value = channelName || ''
  addStockDialogVisible.value = true
}

/**
 * 提交渠道商新增股票：组件已完成妙想校验与回填，直接落库并刷新
 */
async function handleAddStockConfirm(data: ChannelStockFormData) {
  if (!addStockChannelId.value) return
  addStockSaving.value = true
  try {
    await addChannelStock(addStockChannelId.value, {
      stockCode: data.stockCode.trim(),
      stockName: data.stockName.trim(),
      buyRange: data.buyRange.trim() || undefined,
      stopLossRange: data.stopLossRange.trim() || undefined,
      position: data.position.trim() || undefined,
      note: data.note.trim() || undefined,
    })
    ElMessage.success('已添加，请对新增股票进行 AI 分析')
    addStockDialogVisible.value = false
    // 强制刷新合并：新股票立即出现在对应渠道商分组
    await refreshChannelHoldingCheck()
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    addStockSaving.value = false
  }
}

// ==================== 调整最高盈利弹窗相关 ====================

/** 调整弹窗显示控制 */
const adjustDialogVisible = ref(false)
/** 调整弹窗表单 ref（ElementPlus 校验用） */
const adjustFormRef = ref()
/** 调整弹窗表单值 */
const adjustForm = reactive({
  newHighestProfit: 0,
})
/** 调整弹窗表单校验规则 */
const adjustFormRules = {
  newHighestProfit: [
    {
      required: true,
      validator: (_rule: any, value: any, cb: any) => {
        if (value === null || value === undefined || value === '') {
          cb(new Error('请输入新最高盈利值'))
          return
        }
        if (Number.isNaN(Number(value))) {
          cb(new Error('必须是有效数字'))
          return
        }
        cb()
      },
      trigger: ['change', 'blur'],
    },
  ],
}

/** 弹窗本地预览结果（watch adjustForm.newHighestProfit 计算） */
const adjustPreview = ref<any>(null)

/** 打开调整最高盈利弹窗：默认值 = 当前最高盈利；若为空用当前盈亏兜底 */
function openAdjustHighestProfitDialog() {
  const code = currentHolding.value?.stockCode
  if (!code) {
    ElMessage.warning('请先选择一只股票')
    return
  }
  const hp = Number(currentHighestProfit.value)
  const fallback = Number(currentHolding.value?.unrealizedPnl) || 0
  adjustForm.newHighestProfit = Number.isFinite(hp) ? hp : fallback
  adjustPreview.value = previewAdjustHighestProfit(code, adjustForm.newHighestProfit)
  adjustDialogVisible.value = true
  nextTick(() => adjustFormRef.value?.clearValidate?.())
}

/** 输入变化时实时刷新预览 */
watch(
  () => adjustForm.newHighestProfit,
  (val) => {
    const code = currentHolding.value?.stockCode
    if (!code) { adjustPreview.value = null; return }
    adjustPreview.value = previewAdjustHighestProfit(code, val)
  },
  { immediate: false }
)

/** 提交确认：调用 composable 的 handleAdjustHighestProfit 并关闭弹窗 */
async function confirmAdjustHighestProfit() {
  if (!adjustFormRef.value) return
  try {
    const valid = await adjustFormRef.value.validate()
    if (!valid) return
  } catch {
    return
  }
  const code = currentHolding.value?.stockCode
  if (!code) return
  const result = await handleAdjustHighestProfit(code, adjustForm.newHighestProfit)
  if (result) {
    adjustDialogVisible.value = false
  }
}

/** 辅助：盈亏值格式化金额（与盈利格式对齐） */
function formatHighestProfit(val: any) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '-'
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)} 元`
}

/** 辅助：盈亏颜色 class（红涨绿跌，0 时黑） */
function formatPnlClass(val: any) {
  const n = Number(val)
  if (!Number.isFinite(n)) return ''
  if (n > 0) return 'profit'
  if (n < 0) return 'loss'
  return ''
}

/** 辅助：价格变化 class（涨红色、跌绿色） */
function priceChangeClass(newVal: any, oldVal: any) {
  const n = Number(newVal); const o = Number(oldVal)
  if (!Number.isFinite(n) || !Number.isFinite(o)) return ''
  if (Math.abs(n - o) < 0.0001) return ''
  return n > o ? 'profit' : 'loss'
}

/** 辅助：格式化变化幅度百分比，或百分比值的增量（isPctVal=true 时） */
function formatDeltaPercent(newVal: any, oldVal: any, isPctVal = false) {
  const n = Number(newVal); const o = Number(oldVal)
  if (!Number.isFinite(n) || !Number.isFinite(o)) return '-'
  const diff = isPctVal ? (n - o) : (o === 0 ? 0 : ((n - o) / o) * 100)
  if (Math.abs(diff) < 0.01) return '持平'
  const sign = diff > 0 ? '+' : ''
  return `${sign}${diff.toFixed(2)}${isPctVal ? 'pct' : '%'}`
}
</script>

<style scoped>
.personal-review-page {
  padding: 20px;
  margin: 0 auto;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.progress-text {
  font-size: 14px;
  color: var(--text-secondary, #909399);
}

.loading-state,
.empty-state {
  margin-top: 40px;
}

.wizard-container {
  background: var(--bg-card, #fff);
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

/* 悬浮目录跳转的模块锚点，滚动落点与容器顶部保持 16px 留白 */
[data-toc-key] {
  scroll-margin-top: 16px;
}

.wizard-progress {
  margin-bottom: 24px;
}

.empty-holdings {
  text-align: center;
  padding: 40px 0;
}

.holding-card {
  margin-top: 16px;
}

.stock-info {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
}

/* 左侧：名称行 + 类型关注点提示，右侧为盈亏文案，两端对齐 */
.stock-info-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 类型关注点提示：轻量文本行，颜色弱化避免抢视觉 */
.stock-focus-tip {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
  line-height: 1.5;
}

.stock-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stock-name {
  font-size: 24px;
  font-weight: 600;
}

.stock-pnl {
  font-size: 18px;
  font-weight: 600;
}

.stock-pnl.profit {
  color: #f56c6c;
}

.stock-pnl.loss {
  color: #67c23a;
}

.holding-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}

.metric-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  background: var(--bg-light, #f5f7fa);
  border-radius: 6px;
}

.metric-label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.metric-value {
  font-size: 16px;
  font-weight: 500;
}

.metric-sub {
  font-size: 11px;
  color: var(--text-secondary, #909399);
  line-height: 1.3;
}
.metric-value.warning-price { color: #E6A23C; }
.metric-value.withdrawal-price { color: #F56C6C; }
/* 股价趋势颜色：红涨绿跌，横盘灰色（A股惯例） */
.metric-value.trend-profit { color: #F56C6C; }
.metric-value.trend-loss { color: #67C23A; }
.metric-value.trend-flat { color: #909399; }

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
  color: var(--text-secondary, #909399);
  line-height: 1.3;
}

.review-input-section {
  margin-bottom: 0;
}

.review-textarea {
  width: 100%;
}

/* ===== 预计明天涨跌下拉框 + 今日涨跌提示 ===== */
.review-prediction-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.review-prediction-label {
  font-size: 13px;
  color: var(--text-secondary, #909399);
  flex-shrink: 0;
}
.review-prediction-select {
  width: 120px;
}
/* 今日涨跌颜色：红涨绿跌（A股惯例） */
.review-today-change { font-size: 12px; }
.review-today-change.up { color: #f56c6c; }
.review-today-change.down { color: #67c23a; }
.review-today-change.flat { color: #909399; }

.wizard-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 16px;
  border-top: 1px solid var(--border, #ebeef5);
}

.wizard-actions-right {
  display: flex;
  gap: 8px;
}

/* ===== 自定义折叠卡片 ===== */
.collapse-card {
  margin-bottom: 16px;
  border: 1px solid var(--border, #ebeef5);
  border-radius: 6px;
  overflow: hidden;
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

.collapse-card__actions {
  display: flex;
  align-items: center;
  gap: 8px;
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

/* ===== 条件交易：类型多选栏 + 页签 ===== */
.condition-type-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 16px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.condition-type-bar__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* 页签表单区留白，与多选栏视觉分层 */
.condition-type-bar + .el-tabs {
  margin-top: 4px;
}

/* ===== 网格交易-冻结点 ===== */
.freeze-points {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--el-border-color-lighter);
}

.freeze-points__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.freeze-points__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.freeze-points__tip {
  margin-bottom: 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
  padding: 6px 10px;
}

/* ===== 关联计划卡片 ===== */
.plan-review-card {
  margin-bottom: 12px;
}

.plan-badge {
  margin-left: 8px;
}

.plan-loading {
  padding: 16px;
}

.plan-group {
  margin-bottom: 12px;
}

.plan-group__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
  margin-bottom: 8px;
  padding: 4px 0;
}

.plan-group--reviewed {
  border-top: 1px dashed var(--border-lighter, #ebeef5);
  padding-top: 8px;
}

.plan-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  margin-bottom: 8px;
  background: var(--fill-color-light, #fafafa);
  border-radius: 4px;
  border: 1px solid var(--border-lighter, #ebeef5);
}

.plan-item--reviewed {
  background: var(--fill-color-lighter, #f9fafb);
  opacity: 0.85;
}

.plan-item__main {
  flex: 1;
  min-width: 0;
}

.plan-item__header {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.plan-item__price {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.plan-item__date {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.plan-item__completion {
  font-size: 12px;
  color: var(--el-color-warning, #e6a23c);
  font-weight: 600;
}

.plan-item__content {
  font-size: 12px;
  color: var(--text-regular, #606266);
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.plan-review-tip {
  margin-top: 8px;
  padding: 8px 12px;
  font-size: 12px;
  color: var(--el-color-warning, #e6a23c);
  background: var(--el-color-warning-light-9, #fdf6ec);
  border-radius: 4px;
  text-align: center;
  font-style: italic;
}

/* ===== 关联事件卡片 ===== */
.event-review-card {
  margin-bottom: 12px;
}

.event-badge {
  margin-left: 8px;
}

.event-loading {
  padding: 16px;
}

.event-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.event-item {
  padding: 10px 12px;
  background: var(--fill-color-light, #fafafa);
  border: 1px solid var(--border-lighter, #ebeef5);
  border-radius: 4px;
}

.event-item__header {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.event-item__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.event-item__impact {
  font-size: 12px;
  font-weight: 600;
  padding: 0 6px;
  border-radius: 2px;
  background: var(--el-fill-color-light);
}

.event-item__impact.impact-up {
  color: var(--el-color-danger, #f56c6c);
}

.event-item__impact.impact-down {
  color: var(--el-color-success, #67c23a);
}

.event-item__impact.impact-flat {
  color: var(--text-secondary, #909399);
}

.event-item__time {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary, #909399);
}

.event-item__suggest {
  font-size: 12px;
  color: var(--text-regular, #606266);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

/* ===== 子区块：用于拆分关联事件和公告资讯 ===== */
.event-section + .event-section {
  margin-top: 16px;
}

.event-section.is-divider {
  padding-top: 16px;
  border-top: 1px dashed var(--border-lighter, #ebeef5);
}

.event-section__title {
  display: flex;
  align-items: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
  margin-bottom: 10px;
}

.news-loading-tag {
  margin-left: 12px;
  display: inline-flex;
  align-items: center;
}

/* ===== 近3天公告 / 重要资讯 ===== */
.news-empty {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  text-align: center;
  padding: 12px 0;
  background: var(--fill-color-lighter, #fafcff);
  border-radius: 4px;
}

.news-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.news-item {
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--border-lighter, #ebeef5);
  border-left: 3px solid var(--el-color-primary, #409eff);
  border-radius: 4px;
  transition: box-shadow .15s ease, transform .15s ease;
}

.news-item:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, .06);
}

.news-item__header {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.news-item__date {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary, #909399);
}

.news-item__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  margin-bottom: 4px;
}

.news-item__summary {
  font-size: 12px;
  color: var(--text-regular, #606266);
  line-height: 1.6;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  margin-bottom: 4px;
}

.news-item__link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--el-color-primary, #409eff);
  text-decoration: none;
}

.news-item__link:hover {
  text-decoration: underline;
}

/* ===== AI 复盘总览：关联事件区块 ===== */
.ai-events {
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px dashed var(--border, #e5e7eb);
}

.ai-events__group {
  margin-bottom: 8px;
}

.ai-events__stock {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary, #303133);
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
  color: var(--text-primary, #303133);
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-events__suggest {
  font-size: 12px;
  color: var(--text-regular, #606266);
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

.ai-events__time {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary, #909399);
  white-space: nowrap;
}

/* ===== 盈亏趋势图 ===== */
.drawdown-chart {
  width: 100%;
}

/* ===== 股价趋势图 ===== */
.stock-price-chart {
  width: 100%;
}

/* ===== 上一条记录 ===== */
.previous-record {
  margin-bottom: 16px;
  padding: 12px;
  background: #fafafa;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}

.previous-record-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prev-stock-info {
  display: flex;
  align-items: center;
  gap: 6px;
}

.prev-stock-name {
  font-weight: 500;
  font-size: 14px;
}

.prev-review-title {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  margin-left: 4px;
}

.prev-review-time {
  font-size: 11px;
  color: #c0c4cc;
  margin-left: auto;
}

/* 可切换态：多条历史记录时时间可点击（下拉切换） */
.prev-review-time--switchable {
  cursor: pointer;
  color: #909399;
  transition: color 0.2s;
}
.prev-review-time--switchable:hover {
  color: var(--el-color-primary, #409eff);
}
.prev-review-time__trigger {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.prev-review-time__arrow {
  font-size: 10px;
}

.prev-loading {
  font-size: 13px;
  color: #c0c4cc;
}

.prev-note {
  font-size: 13px;
  color: var(--text-secondary, #909399);
  line-height: 1.5;
}

.prev-note.empty {
  color: #c0c4cc;
  font-style: italic;
}

.prev-note-label {
  color: var(--text-secondary, #909399);
}

/* ===== 昨日预计（从历史笔记【预计明日】行解析，红涨绿跌配色） ===== */
.prev-prediction {
  font-size: 13px;
  line-height: 1.5;
}
.prev-prediction-label {
  color: var(--text-secondary, #909399);
  font-weight: 500;
}
.prev-prediction-value { font-weight: 600; }
.prev-prediction-value.up { color: #f56c6c; }
.prev-prediction-value.down { color: #67c23a; }
.prev-prediction-value.flat { color: #909399; }

/* ========== 成本卡：右上角提示 ========== */
.cost-metric {
  position: relative;
}
.cost-tip-icon {
  position: absolute;
  top: 8px;
  right: 8px;
  font-size: 14px;
  color: var(--text-secondary, #909399);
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

/* ========== 备注字段：有自动提示时输入框边框变红 ========== */
.note-has-remark :deep(.el-textarea__inner) {
  border-color: var(--el-color-danger);
}
/* 锁定提示追加显示（红色提示框，显示后端自动生成的欠缺提示） */
.lock-remark-tip {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  padding: 4px 8px;
  background-color: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-5);
  border-radius: 4px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.4;
}
.lock-remark-tip .el-icon {
  flex-shrink: 0;
}

/* ===== AI 复盘总览卡片 ===== */
.ai-review-card {
  margin-bottom: 16px;
}

.ai-review-title-icon {
  margin-right: 4px;
  vertical-align: -2px;
  color: var(--el-color-primary);
}

.ai-summary-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
  margin-bottom: 16px;
}

.ai-summary-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  background: var(--bg-light, #f5f7fa);
  border-radius: 6px;
}

.ai-summary-label {
  font-size: 12px;
  color: var(--text-secondary, #909399);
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
.ai-pnl-profit { color: #f56c6c; }
.ai-pnl-loss { color: #67c23a; }

.ai-risk-stats {
  font-size: 12px;
  font-weight: 400;
}

.ai-overall {
  margin-bottom: 12px;
}

.section-label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
  margin-bottom: 6px;
}

.ai-overall-text {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--text-regular, #606266);
  line-height: 1.6;
  background: var(--fill-color-light, #fafafa);
  border-radius: 4px;
}

.ai-suggestions-list {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  color: var(--text-regular, #606266);
  line-height: 1.8;
}

.ai-review-empty {
  padding: 8px 0;
}

.ai-progress-tip {
  margin-bottom: 12px;
}

/* AI 运行中的实时进度条（进度条 + 百分比数字并排展示） */
.ai-progress-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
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

.personal-review-locked {
  margin-top: 16px;
  padding: 24px 0;
  background: var(--el-fill-color-blank, #fff);
  border-radius: 8px;
}

/* ===== 每股 AI 复盘区块（左侧主色竖条，与详情页 ai-section 视觉一致） ===== */
.ai-section {
  margin-bottom: 16px;
  padding: 12px 16px;
  background: linear-gradient(90deg, rgba(64, 158, 255, 0.06), rgba(64, 158, 255, 0.02));
  border-left: 3px solid var(--el-color-primary);
  border-radius: 4px;
}

.ai-section__title {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.ai-section__block {
  margin-bottom: 8px;
}

.ai-section__block:last-child {
  margin-bottom: 0;
}

.ai-section__roles {
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px dashed var(--border, #e5e7eb);
}

.ai-section__role .section-label {
  margin-bottom: 4px;
}

.section-content {
  font-size: 13px;
  color: var(--text-regular, #606266);
  line-height: 1.6;
}

.section-content.suggestion {
  color: var(--el-color-primary);
}

/* ==================== 调整最高盈利弹窗 / 指标卡片样式 ==================== */

.holding-metrics .metric-value-with-action {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.holding-metrics .adjust-btn {
  padding: 0 4px !important;
  font-size: 12px;
}

.holding-metrics .read-only-value {
  font-weight: 600;
  font-size: 14px;
}

.adjust-highest-profit-form .form-tip {
  font-size: 12px;
  color: var(--text-secondary, #909399);
  line-height: 1.6;
  margin-top: 6px;
}

.adjust-preview-block {
  margin-top: 8px;
  padding: 14px 16px;
  background: var(--el-bg-color-page, #f5f7fa);
  border-radius: 6px;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
}

.adjust-preview-block .preview-title {
  font-weight: 600;
  font-size: 14px;
  color: var(--text-primary, #303133);
  margin-bottom: 10px;
  padding-left: 6px;
  border-left: 3px solid var(--el-color-primary, #409eff);
}

.adjust-preview-block .line-change-details {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}
.adjust-preview-block .line-change-details > div {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.adjust-preview-block .preserve-tag {
  margin-left: 6px;
}

.preview-grid {
  margin-top: 12px;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
  overflow: hidden;
  background: #fff;
}
.preview-row {
  display: grid;
  grid-template-columns: 0.8fr 1fr 1fr 1fr;
  gap: 8px;
  padding: 8px 12px;
  font-size: 13px;
  align-items: center;
}
.preview-row + .preview-row {
  border-top: 1px dashed var(--el-border-color-extra-light, #f2f6fc);
}
.preview-row--header {
  background: var(--el-bg-color-page, #f5f7fa);
  color: var(--text-secondary, #909399);
  font-weight: 600;
  font-size: 12px;
}
.preview-row .row-label {
  color: var(--text-secondary, #606266);
  font-weight: 500;
}
.preview-row .new-val.warning-price {
  color: var(--el-color-warning, #e6a23c);
  font-weight: 600;
}
.preview-row .new-val.withdrawal-price {
  color: var(--el-color-danger, #f56c6c);
  font-weight: 600;
}
.preview-row .profit {
  color: var(--el-color-danger, #f56c6c);
}
.preview-row .loss {
  color: var(--el-color-success, #67c23a);
}
.preview-row .up {
  color: var(--el-color-danger, #f56c6c);
}
.preview-row .down {
  color: var(--el-color-success, #67c23a);
}

.adjust-operation-tip {
  margin-top: 14px;
  padding: 10px 12px;
  background: #fff8e6;
  color: #b88230;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.6;
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.adjust-operation-tip .el-icon {
  margin-top: 2px;
  flex-shrink: 0;
}

/* 盈亏颜色：红涨绿跌 */
.profit { color: var(--el-color-danger, #f56c6c); }
.loss   { color: var(--el-color-success, #67c23a); }

</style>