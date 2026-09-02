<script setup lang="ts">
/**
 * 渠道商持仓检查面板
 * 个人复盘末尾（关注股购入检查之后）：仅展示渠道商股票 AI 分析结果（继续持有/减仓/卖出 + 三维度分析）
 * 是否持有已在创建复盘时的第一轮「渠道商股票确认」确定，此处不再需要人工确认与确认按钮
 */
import { computed } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import type { ChannelHoldingCheck, ChannelHoldingSuggest, ChannelHoldingCheckItem } from '@/types'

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

/** AI 建议标签颜色映射 */
const AI_SUGGEST_TAG: Record<string, string> = { 继续持有: 'success', 减仓: 'warning', 卖出: 'danger' }
/** AI 建议优先级：越小越靠前（继续持有 > 减仓 > 卖出 > 未分析/其他） */
const AI_SUGGEST_PRIORITY: Record<string, number> = { 继续持有: 0, 减仓: 1, 卖出: 2 }

const items = computed(() => props.check?.items || [])
const status = computed(() => props.check?.status || 'PENDING')
const isEmpty = computed(() => !props.loading && items.value.length === 0)
const aiDone = computed(() => status.value === 'AI_DONE' || status.value === 'CONFIRMED')

/** 获取 AI 建议优先级（未分析/未知建议统一按最低优先级 3 处理） */
function suggestPriority(suggest: string | null | undefined) {
  const s = String(suggest || '').trim() as ChannelHoldingSuggest
  return AI_SUGGEST_PRIORITY[s] ?? 3
}

/** 单只股票安全得分（安全优先：继续持有 2 分 > 减仓 1 分 > 卖出 0 分 > 未分析 0 分） */
function safetyScore(suggest: string | null | undefined) {
  const s = String(suggest || '').trim()
  if (s === '继续持有') return 2
  if (s === '减仓') return 1
  return 0
}

/**
 * 按渠道商分组展示；组内按 AI 建议优先级排序（继续持有 > 减仓 > 卖出 > 未分析），
 * 渠道商间按安全均分降序（安全优先：继续持有占比越高的渠道商排越前；均分相同保持原顺序）
 */
const groups = computed(() => {
  const map = new Map<number, { channelId: number; channelName: string; items: ChannelHoldingCheckItem[] }>()
  for (const it of items.value) {
    let group = map.get(it.channelId)
    if (!group) {
      group = { channelId: it.channelId, channelName: it.channelName, items: [] }
      map.set(it.channelId, group)
    }
    group.items.push(it)
  }
  const list = Array.from(map.values())
  // 组内按 AI 建议优先级排序（Array.prototype.sort 稳定，同级保持原顺序）
  for (const g of list) {
    g.items.sort((a, b) => suggestPriority(a.aiSuggest) - suggestPriority(b.aiSuggest))
  }
  // 渠道商间按安全均分降序（安全优先；均分相同保持原顺序）
  return list.sort((a, b) => {
    const scoreA = a.items.reduce((s, it) => s + safetyScore(it.aiSuggest), 0) / a.items.length
    const scoreB = b.items.reduce((s, it) => s + safetyScore(it.aiSuggest), 0) / b.items.length
    return scoreB - scoreA
  })
})

function formatPrice(val: number | null | undefined) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  return Number(val).toFixed(2)
}

function formatChange(val: number | null | undefined) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  const n = Number(val)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}

function suggestTagType(suggest: string | null | undefined) {
  return (suggest && AI_SUGGEST_TAG[suggest]) || 'info'
}

/** 战法匹配度标签颜色（高=success/中=warning/低=info/danger） */
function matchTagType(match: string | null | undefined) {
  const m = String(match || '').trim()
  if (m === '高') return 'success'
  if (m === '中') return 'warning'
  if (m === '低') return 'danger'
  return 'info'
}

/** 判断该股票是否携带多维智库三维度结构（任一命中即渲染维度卡片），用于新旧模式兼容 */
function hasDimensions(item: ChannelHoldingCheckItem) {
  const a = item?.aiAssessment
  return Boolean(
    a &&
    (a.volumeAnalysis ||
      (Array.isArray(a.strategyMatch) && a.strategyMatch.length) ||
      a.sectorHeat ||
      (Array.isArray(a.missingInfo) && a.missingInfo.length)),
  )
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
          <div v-for="item in group.items" :key="item.stockId" class="chc-item">
            <div class="chc-item-head">
              <span class="chc-name">{{ item.stockName }}</span>
              <el-tag size="small" type="info">{{ item.stockCode }}</el-tag>
              <span class="chc-quote">
                {{ formatPrice(item.price) }}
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

            <div class="chc-ai">
              <span class="chc-label">AI 建议</span>
              <el-tag
                v-if="item.aiSuggest"
                :type="suggestTagType(item.aiSuggest)"
                size="small"
                effect="dark"
              >{{ item.aiSuggest }}</el-tag>
              <span v-else class="chc-muted">{{ aiLoading || status === 'AI_RUNNING' ? '分析中…' : '尚未分析' }}</span>
              <p v-if="item.aiReason" class="chc-reason">{{ item.aiReason }}</p>

              <!-- 多维智库模式：三维度卡片（量能/战法/板块热度 + 缺失标注） -->
              <div
                v-if="hasDimensions(item)"
                class="chc-dims"
              >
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
            </div>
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
.chc-ai {
  margin-top: 8px;
}
.chc-label {
  display: inline-block;
  min-width: 64px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-right: 8px;
}
.chc-reason {
  margin: 6px 0 0 72px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 1.5;
}
.chc-muted {
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}
.chc-dims {
  margin: 8px 0 0 72px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.chc-dim {
  padding: 7px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  background: var(--el-fill-color-blank, #fff);
}
.chc-dim--missing {
  border-color: var(--el-color-warning-light-7);
  background: var(--el-color-warning-light-9);
}
.chc-dim-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 5px;
}
.chc-dim-body {
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 1.6;
}
.chc-dim-row {
  margin: 0 0 3px;
}
.chc-dim-key {
  display: inline-block;
  min-width: 44px;
  color: var(--el-text-color-secondary);
  margin-right: 6px;
}
.chc-dim-evidence {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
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
  color: var(--el-text-color-secondary);
}
.chc-dim-missing {
  margin: 0;
  color: var(--el-color-warning, #e6a23c);
  font-size: 12px;
}
</style>
