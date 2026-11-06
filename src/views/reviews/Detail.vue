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
    </BaseCard>

    <!-- 内容 Tab 切换：汇总 / 渠道商推荐 / 板块分析 / 持仓 / 关注（贴合复盘环节顺序） -->
    <BaseCard
      body-padding="10px"
      style="margin-bottom: 8px;"
      v-if="hasTabsContent"
      class="detail-tabs-card"
    >
      <el-tabs v-model="activeTab">
        <!-- 汇总：复盘信息 + 今日清仓提醒
             data-toc-key 仅激活 Tab 才挂载：隐藏面板（v-show）的锚点 rect 为 0，会干扰悬浮目录高亮计算 -->
        <el-tab-pane label="汇总" name="summary" :data-toc-key="activeTab === 'summary' ? 'tab-summary' : null">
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

          <!-- 今日清仓提醒：卖完的股票其条件交易（止盈止损/回落卖出等）已自动清空（后端仅当天返回，为空不渲染横幅） -->
          <el-alert
            v-if="todayClearedReminders.length"
            class="cleared-reminders"
            type="success"
            show-icon
            :closable="false"
            title="今日清仓提醒"
          >
            <div class="wpc-reminders-list">
              <div v-for="(text, idx) in todayClearedReminders" :key="idx" class="wpc-reminders-item">
                • {{ text }}
              </div>
            </div>
          </el-alert>
        </el-tab-pane>

        <!-- 渠道商推荐：全量推荐股票（含未持有），已持有的特别标注（复盘环节1后进入） -->
        <el-tab-pane label="渠道商推荐" name="channel" :data-toc-key="activeTab === 'channel' ? 'tab-channel' : null">
          <template v-if="channelCheckGroups.length">
            <div class="holding-list">
              <div class="holding-group channel-group">
                <div class="group-header">
                  <span class="group-title">🏷️ 渠道商推荐</span>
                  <el-tag size="small">{{ channelTotalCount }} 只</el-tag>
                </div>
                <div v-for="group in channelCheckGroups" :key="group.channelId" class="channel-subgroup">
                  <div class="subgroup-header">
                    <el-tag type="warning" size="small">{{ group.channelName }}</el-tag>
                    <span class="subgroup-count">{{ group.items.length }} 只</span>
                  </div>
                  <!-- 已持有的渠道商推荐股票：加 is-holding 高亮类特别标注 -->
                  <div
                    v-for="(item, index) in group.items"
                    :key="item.stockCode"
                    class="holding-item"
                    :class="{ 'is-holding': !!getHolding(item.stockCode) }"
                    :data-toc-key="`channel-stock-${item.stockCode}`"
                  >
                    <div class="holding-header">
                      <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="stock-index">{{ index + 1 }}</span>
                        <span class="stock-name">{{ item.stockName }}</span>
                        <span class="stock-code">{{ item.stockCode }}</span>
                        <el-tag size="small" :type="getSecurityTypeMeta(item.stockCode).tagType">
                          {{ getSecurityTypeMeta(item.stockCode).label }}
                        </el-tag>
                      </div>
                      <!-- 行情（红涨绿跌）+ 持有/未持有状态 -->
                      <div class="channel-quote">
                        <span class="num">{{ formatPrice(item.price, item.stockCode) }}</span>
                        <span :class="['channel-chg', Number(item.changePct) >= 0 ? 'up' : 'down']">
                          {{ formatChange(item.changePct) }}
                        </span>
                        <span class="channel-date" v-if="item.dataDate">{{ item.dataDate }}</span>
                        <!-- 持有的特别标注：「持有中」+ 盈亏徽章；未持有的仅显示「未持有」 -->
                        <template v-if="getHolding(item.stockCode)">
                          <el-tag size="small" type="success" effect="dark">持有中</el-tag>
                          <span
                            v-if="holdingPnlRatio(item.stockCode) !== undefined && holdingPnlRatio(item.stockCode) !== null"
                            :class="['pnl-badge', Number(holdingPnlRatio(item.stockCode)) >= 0 ? 'profit' : 'loss']"
                          >
                            {{ Number(holdingPnlRatio(item.stockCode)) >= 0 ? '+' : '' }}{{ Number(holdingPnlRatio(item.stockCode)).toFixed(2) }}%
                          </span>
                        </template>
                        <el-tag v-else type="info" size="small">未持有</el-tag>
                      </div>
                    </div>

                    <!-- 渠道商建议区间 + AI/人工 决策 -->
                    <div v-if="item.buyRange || item.stopLossRange || item.position || item.aiSuggest || item.manualDecision" class="channel-info">
                      <el-tag v-if="item.buyRange" size="small" effect="plain">调入 {{ item.buyRange }}</el-tag>
                      <el-tag v-if="item.stopLossRange" size="small" effect="plain" type="danger">止损 {{ item.stopLossRange }}</el-tag>
                      <el-tag v-if="item.position" size="small" effect="plain" type="warning">仓位 {{ item.position }}</el-tag>
                      <el-tag v-if="item.aiSuggest" size="small" effect="dark" type="info">AI: {{ item.aiSuggest }}</el-tag>
                      <el-tag v-if="item.manualDecision" size="small" effect="dark" :type="item.manualDecision === '不再持有' ? 'danger' : 'success'">人工: {{ item.manualDecision }}</el-tag>
                    </div>

                    <!-- AI 理由 -->
                    <div v-if="item.aiReason" class="channel-reason">
                      <span class="label">AI 理由</span>
                      <span>{{ item.aiReason }}</span>
                    </div>

                    <!-- AI 三维度分析（量能/战法/板块热度/缺失标注，新旧模式兼容；样式与个人复盘流程一致） -->
                    <div v-if="hasChannelDimensions(item)" class="chc-dims">
                      <div v-if="item.aiAssessment?.volumeAnalysis" class="chc-dim">
                        <span class="chc-dim-title">量能指标</span>
                        <div class="chc-dim-body">
                          <p v-if="item.aiAssessment.volumeAnalysis.trend" class="chc-dim-row"><span class="chc-dim-key">趋势</span>{{ item.aiAssessment.volumeAnalysis.trend }}</p>
                          <p v-if="item.aiAssessment.volumeAnalysis.priceVolumeRelation" class="chc-dim-row"><span class="chc-dim-key">量价</span>{{ item.aiAssessment.volumeAnalysis.priceVolumeRelation }}</p>
                          <p v-if="item.aiAssessment.volumeAnalysis.fundFlow" class="chc-dim-row"><span class="chc-dim-key">资金</span>{{ item.aiAssessment.volumeAnalysis.fundFlow }}</p>
                          <p v-if="item.aiAssessment.volumeAnalysis.evidence" class="chc-dim-evidence">{{ item.aiAssessment.volumeAnalysis.evidence }}</p>
                        </div>
                      </div>

                      <div v-if="item.aiAssessment?.strategyMatch?.length" class="chc-dim">
                        <span class="chc-dim-title">启动战法匹配度</span>
                        <div class="chc-dim-body">
                          <div v-for="(s, i) in item.aiAssessment.strategyMatch" :key="i" class="chc-dim-strategy">
                            <div class="chc-dim-shead">
                              <span class="chc-dim-sname">{{ s.strategy }}</span>
                              <el-tag v-if="s.match" size="small" :type="matchTagType(s.match)" effect="light">{{ s.match }}</el-tag>
                            </div>
                            <p v-if="s.relationship" class="chc-dim-row">{{ s.relationship }}</p>
                            <p v-if="s.reason" class="chc-dim-row">{{ s.reason }}</p>
                            <span v-if="s.dataState" class="chc-dim-state">{{ s.dataState }}</span>
                          </div>
                        </div>
                      </div>

                      <div v-if="item.aiAssessment?.sectorHeat" class="chc-dim">
                        <span class="chc-dim-title">板块热度</span>
                        <div class="chc-dim-body">
                          <p v-if="item.aiAssessment.sectorHeat.sector" class="chc-dim-row"><span class="chc-dim-key">板块</span>{{ item.aiAssessment.sectorHeat.sector }}</p>
                          <p v-if="item.aiAssessment.sectorHeat.heat" class="chc-dim-row"><span class="chc-dim-key">热度</span>{{ item.aiAssessment.sectorHeat.heat }}</p>
                          <p v-if="item.aiAssessment.sectorHeat.rotation" class="chc-dim-row"><span class="chc-dim-key">轮动</span>{{ item.aiAssessment.sectorHeat.rotation }}</p>
                          <p v-if="item.aiAssessment.sectorHeat.evidence" class="chc-dim-evidence">{{ item.aiAssessment.sectorHeat.evidence }}</p>
                        </div>
                      </div>

                      <div v-if="item.aiAssessment?.missingInfo?.length" class="chc-dim chc-dim--missing">
                        <span class="chc-dim-title">数据缺失标注</span>
                        <div class="chc-dim-body">
                          <p v-for="(m, i) in item.aiAssessment.missingInfo" :key="i" class="chc-dim-missing">{{ m }}</p>
                        </div>
                      </div>
                    </div>

                    <!-- 人工备注 -->
                    <div v-if="item.manualNote" class="channel-reason">
                      <span class="label">备注</span>
                      <span>{{ item.manualNote }}</span>
                    </div>

                    <!-- 已持有：保留持仓信息网格 + 个人复盘笔记 + AI 复盘面板 -->
                    <template v-if="getHolding(item.stockCode)">
                      <div class="holding-grid">
                        <div class="info-item" v-if="getHolding(item.stockCode)!.quantity !== undefined && getHolding(item.stockCode)!.quantity !== null">
                          <span class="label">持仓数量</span>
                          <span class="value">{{ getHolding(item.stockCode)!.quantity }}</span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.costPrice !== undefined && getHolding(item.stockCode)!.costPrice !== null">
                          <span class="label">成本价</span>
                          <span class="value">¥{{ formatPrice(getHolding(item.stockCode)!.costPrice, item.stockCode) }}</span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.latestPrice !== undefined && getHolding(item.stockCode)!.latestPrice !== null">
                          <span class="label">现价</span>
                          <span class="value">¥{{ formatPrice(getHolding(item.stockCode)!.latestPrice, item.stockCode) }}</span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.marketValue !== undefined && getHolding(item.stockCode)!.marketValue !== null">
                          <span class="label">市值</span>
                          <span class="value">¥{{ Number(getHolding(item.stockCode)!.marketValue).toFixed(2) }}</span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.unrealizedPnl !== undefined && getHolding(item.stockCode)!.unrealizedPnl !== null">
                          <span class="label">盈亏</span>
                          <span :class="['value', Number(getHolding(item.stockCode)!.unrealizedPnl) >= 0 ? 'profit-text' : 'loss-text']">
                            {{ Number(getHolding(item.stockCode)!.unrealizedPnl) >= 0 ? '+' : '' }}¥{{ Number(getHolding(item.stockCode)!.unrealizedPnl).toFixed(2) }}
                          </span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.trendType">
                          <span class="label">股价趋势</span>
                          <span :class="['value', trendValueClass(getHolding(item.stockCode)!.trendType!)]">
                            {{ getHolding(item.stockCode)!.trendType === '无' ? '无' : `${getHolding(item.stockCode)!.trendType} 第${getHolding(item.stockCode)!.trendDays}天` }}
                          </span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.gridTier || getPoolField(item.stockCode, 'gridTier')">
                          <span class="label">使用档位</span>
                          <span class="value">{{ getHolding(item.stockCode)!.gridTier || getPoolField(item.stockCode, 'gridTier') }}</span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.warningPrice != null || getPoolField(item.stockCode, 'warningPrice') != null">
                          <span class="label">警戒价格</span>
                          <span class="value warning-price">
                            {{ formatPrice(getHolding(item.stockCode)!.warningPrice ?? getPoolField(item.stockCode, 'warningPrice'), item.stockCode) }}
                          </span>
                        </div>
                        <div class="info-item" v-if="getHolding(item.stockCode)!.withdrawalPrice != null || getPoolField(item.stockCode, 'withdrawalPrice') != null">
                          <span class="label">撤离价格</span>
                          <span class="value withdrawal-price">
                            {{ formatPrice(getHolding(item.stockCode)!.withdrawalPrice ?? getPoolField(item.stockCode, 'withdrawalPrice'), item.stockCode) }}
                          </span>
                        </div>
                      </div>

                      <div class="personal-note-section">
                        <div class="section-label"><el-icon><EditPen /></el-icon> 个人复盘笔记</div>
                        <div v-if="review?.status === 'PENDING'" class="note-edit">
                          <el-input
                            v-model="getHolding(item.stockCode)!.personalNote"
                            type="textarea"
                            :rows="2"
                            placeholder="记录你对这只股票的复盘想法..."
                            @blur="saveNote(getHolding(item.stockCode)!)"
                          />
                        </div>
                        <div v-else class="note-view">
                          <ReviewNoteView :note="getHolding(item.stockCode)!.personalNote" />
                        </div>
                      </div>

                      <AiStockAssessmentPanel
                        v-if="getAiAssessment(getHolding(item.stockCode)!)"
                        title="AI 复盘"
                        :stock="getAiAssessment(getHolding(item.stockCode)!)!"
                      />
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </template>
          <el-empty v-else class="tab-empty" description="暂无渠道商推荐" :image-size="60" />
        </el-tab-pane>

        <!-- 板块分析：全部概念板块38评分（复盘环节2，按复盘日期+持仓代码取数；点击卡片看日K/MA3/MA8） -->
        <el-tab-pane label="板块分析" name="sector" :data-toc-key="activeTab === 'sector' ? 'tab-sector' : null">
          <SectorMa38ScorePanel :holdings="review?.holdings || []" :review-date="reviewDate" />
        </el-tab-pane>

        <!-- 持仓：普通持仓分组 -->
        <el-tab-pane label="持仓" name="holdings" :data-toc-key="activeTab === 'holdings' ? 'tab-holdings' : null">
          <template v-if="groupedHoldings.normal.length">
            <div class="holding-list">
              <div class="holding-group normal-group">
                <div class="group-header">
                  <span class="group-title">📈 普通持仓</span>
                  <el-tag size="small">{{ groupedHoldings.normal.length }} 只</el-tag>
                </div>
                <div
                  v-for="(holding, index) in groupedHoldings.normal"
                  :key="holding.id"
                  class="holding-item"
                  :data-toc-key="`holding-stock-${holding.stockCode}`"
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
                      <span class="value">¥{{ formatPrice(holding.costPrice, holding.stockCode) }}</span>
                    </div>
                    <div class="info-item" v-if="holding.latestPrice !== undefined && holding.latestPrice !== null">
                      <span class="label">现价</span>
                      <span class="value">¥{{ formatPrice(holding.latestPrice, holding.stockCode) }}</span>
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
                        {{ formatPrice(holding.warningPrice ?? getPoolField(holding.stockCode, 'warningPrice'), holding.stockCode) }}
                      </span>
                    </div>
                    <div class="info-item" v-if="holding.withdrawalPrice != null || getPoolField(holding.stockCode, 'withdrawalPrice') != null">
                      <span class="label">撤离价格</span>
                      <span class="value withdrawal-price">
                        {{ formatPrice(holding.withdrawalPrice ?? getPoolField(holding.stockCode, 'withdrawalPrice'), holding.stockCode) }}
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
                      <ReviewNoteView :note="holding.personalNote" />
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
          <el-empty v-else class="tab-empty" description="暂无普通持仓" :image-size="60" />
        </el-tab-pane>

        <!-- 关注：关注股票 + 关注股票购入检查 -->
        <el-tab-pane label="关注" name="watchlist" :data-toc-key="activeTab === 'watchlist' ? 'tab-watchlist' : null">
          <!-- 关注股购入检查（只读） -->
          <div v-if="purchaseCheckItems.length" class="purchase-check-section">
            <div class="section-title">
              <span>关注股票购入检查</span>
              <el-tag size="small" type="success">已确认</el-tag>
            </div>
            <div class="purchase-check-list">
              <div
                v-for="item in purchaseCheckItems"
                :key="item.watchlistId"
                class="purchase-check-item"
                :data-toc-key="`watchlist-stock-${item.watchlistId}`"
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
          </div>

          <template v-if="groupedHoldings.watchlist.length">
            <div class="holding-list">
              <div class="holding-group watchlist-group">
                <div class="group-header">
                  <span class="group-title">⭐ 关注股票</span>
                  <el-tag size="small">{{ groupedHoldings.watchlist.length }} 只</el-tag>
                </div>
                <div
                  v-for="(holding, index) in groupedHoldings.watchlist"
                  :key="holding.id"
                  class="holding-item"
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
                      <span class="value">¥{{ formatPrice(holding.costPrice, holding.stockCode) }}</span>
                    </div>
                    <div class="info-item" v-if="holding.latestPrice !== undefined && holding.latestPrice !== null">
                      <span class="label">现价</span>
                      <span class="value">¥{{ formatPrice(holding.latestPrice, holding.stockCode) }}</span>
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
                        {{ formatPrice(holding.warningPrice ?? getPoolField(holding.stockCode, 'warningPrice'), holding.stockCode) }}
                      </span>
                    </div>
                    <div class="info-item" v-if="holding.withdrawalPrice != null || getPoolField(holding.stockCode, 'withdrawalPrice') != null">
                      <span class="label">撤离价格</span>
                      <span class="value withdrawal-price">
                        {{ formatPrice(holding.withdrawalPrice ?? getPoolField(holding.stockCode, 'withdrawalPrice'), holding.stockCode) }}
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
                      <ReviewNoteView :note="holding.personalNote" />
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
          <el-empty v-else-if="!purchaseCheckItems.length" class="tab-empty" description="暂无关注股票" :image-size="60" />
        </el-tab-pane>
      </el-tabs>
    </BaseCard>

    <!-- 无任何内容时的兜底空态 -->
    <BaseCard body-padding="10px" v-else-if="!loading">
      <el-empty description="暂无持股明细" />
    </BaseCard>

    <!-- 右侧悬浮目录：5 个 Tab 模块项 + 当前 Tab 的股票子项（含 AI 建议标签），结构与个人复盘页目录一致 -->
    <FloatingToc
      ref="tocRef"
      v-if="hasTabsContent"
      :items="tocItems"
      :scroll-delay="300"
      @select="handleTocSelect"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewDetail' })

import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, EditPen, MagicStick, Refresh } from '@element-plus/icons-vue'
import { BaseCard } from '@/components/base'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import SectorMa38ScorePanel from '@/components/reviews/SectorMa38ScorePanel.vue'
import ReviewNoteView from '@/components/reviews/ReviewNoteView.vue'
import { getReviewDetail, deleteReview, completeReview, updateHoldingNote } from '@/api/review'
import { getStockPoolByCode } from '@/api/stockPool'
import type { ReviewRecord, ReviewHolding, ChannelHoldingCheckItem } from '@/types'
import { formatDateTime, formatPrice } from '@/utils/format'
import { getSecurityTypeMeta } from '@/utils/securityType'
import { CHANNEL_SUGGEST_TAG, WATCHLIST_SUGGEST_TAG } from '@/utils/reviewCheckGroup'
import { mapToStockAiAssessment, type StockAiAssessmentStock } from '@/types/stockAi'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const aiLoading = ref(false)
const review = ref<ReviewRecord | null>(null)

/** 复盘日期（YYYY-MM-DD）：板块38评分按该日期取数（reviewTime 可能是 ISO 串或 "YYYY-MM-DD HH:mm"，统一取前10位） */
const reviewDate = computed(() => {
  const t = review.value?.reviewTime
  return t ? String(t).slice(0, 10) : ''
})

/** 当前激活 Tab：summary-汇总 / channel-渠道商推荐 / sector-板块分析 / holdings-持仓 / watchlist-关注（贴合复盘环节顺序） */
const activeTab = ref('summary')

/** 关注股购入检查条目（有数据才展示） */
const purchaseCheckItems = computed(() => {
  const items = review.value?.watchlistPurchaseCheck?.items
  return Array.isArray(items) ? items : []
})

/** 今日清仓提醒（卖完的股票条件交易已自动清空，后端仅当天返回；为空时不渲染横幅） */
const todayClearedReminders = computed(() =>
  (review.value?.watchlistPurchaseCheck?.todayClearedReminders || []).filter(Boolean)
)

/** 内容 Tab 卡是否有可展示内容（Tab 卡与悬浮目录共用同一条件，避免目录指向不存在的锚点） */
const hasTabsContent = computed(() =>
  Boolean(
    review.value?.holdings?.length ||
    purchaseCheckItems.value.length ||
    todayClearedReminders.value.length,
  )
)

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

/** 渠道商推荐全量条目数（含未持有，供 Tab 头部统计展示） */
const channelTotalCount = computed(() =>
  (review.value?.channelHoldingCheck?.items || []).length
)

/** 渠道商推荐全量分组（channelHoldingCheck.items 全部条目，含未持有；按渠道商分组，维持后端顺序） */
const channelCheckGroups = computed(() => {
  const items = review.value?.channelHoldingCheck?.items || []
  const map = new Map<number, { channelId: number; channelName: string; items: ChannelHoldingCheckItem[] }>()
  for (const it of items) {
    if (!map.has(it.channelId)) map.set(it.channelId, { channelId: it.channelId, channelName: it.channelName, items: [] })
    map.get(it.channelId)!.items.push(it)
  }
  return Array.from(map.values())
})

/** 持有映射：stockCode -> 复盘持仓（用于判断渠道商推荐股票是否已持有） */
const holdingsMap = computed(() => {
  const map: Record<string, ReviewHolding> = {}
  for (const h of review.value?.holdings || []) map[h.stockCode] = h
  return map
})

/** 获取渠道商推荐股票对应的持仓记录（未持有返回 undefined） */
function getHolding(stockCode: string): ReviewHolding | undefined {
  return holdingsMap.value[stockCode]
}

/** 获取持仓盈亏比（供渠道商推荐头部盈亏徽章展示；未持有返回 undefined） */
function holdingPnlRatio(stockCode: string): number | undefined {
  return getHolding(stockCode)?.pnlRatio
}

/** 目录模块项（= 5 个内容 Tab）：key 与 el-tab-pane 的 data-toc-key 对应，tab 用于点击时切换 Tab */
const TOC_MODULES = [
  { key: 'tab-summary', label: '汇总', tab: 'summary' },
  { key: 'tab-channel', label: '渠道商推荐', tab: 'channel' },
  { key: 'tab-sector', label: '板块分析', tab: 'sector' },
  { key: 'tab-holdings', label: '持仓', tab: 'holdings' },
  { key: 'tab-watchlist', label: '关注', tab: 'watchlist' },
] as const

/** 目录子项（股票级）：key 对应页面锚点，tag 为 AI 建议标签（与个人复盘页目录同款配色） */
interface TocStockChild {
  key: string
  label: string
  tag?: { text: string; type: string }
}

/**
 * 当前 Tab 的股票子项：
 * 渠道商推荐 / 关注 分别复用个人复盘环节4/环节3的检查条目与建议标签色表，保证两页目录一致；
 * 顺序取页面实际渲染顺序（渠道商按后端分组顺序），避免目录与页面错位
 */
function buildStockTocChildren(tab: string): TocStockChild[] {
  if (tab === 'channel') {
    return channelCheckGroups.value.flatMap((group) =>
      group.items.map((item) => ({
        key: `channel-stock-${item.stockCode}`,
        label: item.stockName || item.stockCode,
        tag: item.aiSuggest
          ? { text: item.aiSuggest, type: CHANNEL_SUGGEST_TAG[item.aiSuggest] || 'info' }
          : { text: '待分析', type: 'info' },
      })),
    )
  }
  if (tab === 'holdings') {
    return groupedHoldings.value.normal.map((h) => ({
      key: `holding-stock-${h.stockCode}`,
      label: h.stockName || h.stockCode,
    }))
  }
  if (tab === 'watchlist') {
    return purchaseCheckItems.value.map((item) => ({
      key: `watchlist-stock-${item.watchlistId}`,
      label: item.stockName || item.stockCode,
      tag: item.aiSuggest
        ? { text: item.aiSuggest, type: WATCHLIST_SUGGEST_TAG[item.aiSuggest] || 'info' }
        : { text: '待分析', type: 'info' },
    }))
  }
  return []
}

/**
 * 悬浮目录项：5 个 Tab 模块项恒常展示，股票子项仅挂在当前激活 Tab 的模块下
 * （非激活 Tab 的面板被 v-show 隐藏，锚点不可测量，故不生成子项）
 */
const tocItems = computed(() =>
  TOC_MODULES.map((m) => {
    const children = m.tab === activeTab.value ? buildStockTocChildren(m.tab) : []
    return children.length
      ? { key: m.key, label: m.label, children }
      : { key: m.key, label: m.label }
  }),
)

/** 点击目录模块项：先切到对应 Tab，滚动由 FloatingToc（scrollDelay=300）等锚点渲染后再执行 */
function handleTocSelect(key: string) {
  const target = TOC_MODULES.find((m) => m.key === key)
  if (target && target.tab !== activeTab.value) activeTab.value = target.tab
}

/** 悬浮目录组件引用：切换 Tab 后旧面板转 display:none，锚点位置失效需主动刷新高亮 */
const tocRef = ref<InstanceType<typeof FloatingToc> | null>(null)

// 切换 Tab 后等 DOM 更新完成再刷新目录高亮
watch(activeTab, () => {
  nextTick(() => tocRef.value?.refresh())
})

/** 获取持股对应的渠道商信息 */
function getChannelInfo(stockCode: string) {
  return channelStockMap.value[stockCode]
}

/** 获取持股对应的关注检查信息 */
function getWatchlistInfo(stockCode: string) {
  return watchlistStockMap.value[stockCode]
}

/** 渠道商推荐行情：涨跌幅格式化（无效返回 '-'，带 +/- 号） */
function formatChange(val: number | null | undefined) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  const n = Number(val)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}

/** 战法匹配度标签颜色（高=success/中=warning/低=danger） */
function matchTagType(match: string | null | undefined) {
  const m = String(match || '').trim()
  if (m === '高') return 'success'
  if (m === '中') return 'warning'
  if (m === '低') return 'danger'
  return 'info'
}

/** 是否携带多维智库三维度结构（量能/战法/板块热度/缺失标注 任一存在即渲染），用于新旧模式兼容 */
function hasChannelDimensions(item: ChannelHoldingCheckItem) {
  const a = item?.aiAssessment
  return Boolean(
    a &&
    (a.volumeAnalysis ||
      (Array.isArray(a.strategyMatch) && a.strategyMatch.length) ||
      a.sectorHeat ||
      (Array.isArray(a.missingInfo) && a.missingInfo.length)),
  )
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

/* 今日清仓提醒横幅（汇总 Tab）：与复盘信息卡保持间距 */
.cleared-reminders {
  margin-top: 8px;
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

/* Tab 空状态 */
.tab-empty {
  padding: 24px 0;
}

/* 关注 Tab：购入检查区块与其下股票列表之间的间距 */
.purchase-check-section {
  margin-bottom: 10px;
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

/* ---------- 渠道商推荐全量展示 ---------- */

/* 已持有的渠道商推荐股票：绿色高亮边框 + 浅绿底色特别标注 */
.holding-item.is-holding {
  border-color: var(--success);
  background: var(--success-light);
}

/* 行情区：行尾展示，红涨绿跌 */
.channel-quote {
  margin-left: auto;
  font-size: 13px;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
}

.channel-quote .num {
  font-weight: 600;
}

.channel-chg.up {
  color: var(--rise);
}

.channel-chg.down {
  color: var(--fall);
}

.channel-date {
  color: var(--text-secondary);
  font-size: 12px;
}

/* AI 理由 / 人工备注：与个人复盘流程的 reason 样式保持一致 */
.channel-reason {
  display: flex;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
  margin-top: 6px;
}

.channel-reason .label {
  flex-shrink: 0;
  color: var(--text-primary);
  font-weight: 500;
}

/* AI 三维度分析卡片（量能指标/启动战法匹配度/板块热度/数据缺失标注） */
.chc-dims {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chc-dim {
  padding: 7px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary, #fff);
}

.chc-dim--missing {
  border-color: #f3d19e;
  background: #fdf6ec;
}

.chc-dim-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 5px;
}

.chc-dim-body {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.chc-dim-row {
  margin: 0 0 3px;
}

.chc-dim-key {
  display: inline-block;
  min-width: 44px;
  color: var(--text-secondary);
  margin-right: 6px;
}

.chc-dim-evidence {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.chc-dim-strategy {
  margin-bottom: 4px;
}

.chc-dim-strategy:last-child {
  margin-bottom: 0;
}

.chc-dim-shead {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
}

.chc-dim-sname {
  font-weight: 600;
  font-size: 13px;
}

.chc-dim-state {
  font-size: 12px;
  color: var(--text-secondary);
}

.chc-dim-missing {
  margin: 0;
  color: var(--warning, #e6a23c);
  font-size: 12px;
}
</style>