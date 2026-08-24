<script setup lang="ts">
/**
 * 渠道商持仓检查面板
 * 个人复盘末尾（关注股购入检查之后）：对渠道商股票 AI 分析是否继续持有 + 人工确认
 * 「不再持有」的股票在确认时从渠道商清单移除（软删）
 */
import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import { createWatchlist } from '@/api/watchlist'
import type { ChannelHoldingCheck, ChannelHoldingSuggest, ChannelHoldingCheckItem } from '@/types'

const props = defineProps<{
  check: ChannelHoldingCheck | null
  loading?: boolean
  aiLoading?: boolean
  saving?: boolean
}>()

const emit = defineEmits<{
  'run-ai': []
  'update:item': [payload: { stockId: number; manualDecision: string; manualNote: string }]
  confirm: []
  'add-stock': [channelId: number, channelName: string]
}>()

/** AI 建议标签颜色映射 */
const AI_SUGGEST_TAG: Record<string, string> = { 继续持有: 'success', 减仓: 'warning', 卖出: 'danger' }
/** 人工决策选项 */
const DECISION_OPTIONS = ['继续持有', '不再持有']

const items = computed(() => props.check?.items || [])
const status = computed(() => props.check?.status || 'PENDING')
const isEmpty = computed(() => !props.loading && items.value.length === 0)
const aiDone = computed(() => status.value === 'AI_DONE' || status.value === 'CONFIRMED')
const allDecided = computed(() =>
  items.value.length > 0 && items.value.every((it) => Boolean(String(it.manualDecision || '').trim())),
)
const confirmed = computed(() => status.value === 'CONFIRMED')

/** 按渠道商分组展示（items 平铺，前端按 channelId 聚合） */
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
  return Array.from(map.values())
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

function onDecisionChange(item: { stockId: number; manualDecision?: string | null; manualNote?: string | null }) {
  emit('update:item', {
    stockId: item.stockId,
    manualDecision: String(item.manualDecision || ''),
    manualNote: String(item.manualNote || ''),
  })
}

/** 选择「不再持有」后点击「是」加入关注股票列表 */
async function handleAddToWatchlist(item: ChannelHoldingCheckItem) {
  if (!item?.stockCode) return
  try {
    const res = await createWatchlist({
      stockCode: item.stockCode,
      stockName: item.stockName,
      source: 'MANUAL',
      sourceChannel: item.channelName,
    })
    if (res.code === 0) {
      item.watchRequested = true
      ElMessage.success(`已加入关注：${item.stockName || item.stockCode}`)
    } else {
      // 已在关注列表时按「已加入」处理，避免把幂等场景提示为错误
      if (String(res.message || '').includes('已在关注列表')) {
        item.watchRequested = true
        ElMessage.info('该股票已在关注列表中')
      } else {
        ElMessage.error(res.message || '加入关注失败')
      }
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '加入关注失败')
  }
}
</script>

<template>
  <div class="channel-holding-check" v-loading="loading">
    <div class="chc-header">
      <div class="chc-title-row">
        <span class="chc-title">渠道商持仓检查</span>
        <el-tag v-if="confirmed" type="success" size="small">已确认</el-tag>
        <el-tag v-else-if="status === 'AI_RUNNING'" type="warning" size="small">AI 分析中</el-tag>
        <el-tag v-else-if="aiDone" type="primary" size="small">待人工确认</el-tag>
        <el-tag v-else type="info" size="small">待 AI 分析</el-tag>
      </div>
      <p class="chc-desc">
        对渠道商推荐的股票分析是否继续持有；标记「不再持有」的股票确认后将自动从渠道商清单移除，亦可为渠道商新增股票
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
        <el-button
          type="success"
          plain
          :loading="saving"
          :disabled="!aiDone || !allDecided || confirmed"
          @click="emit('confirm')"
        >
          {{ confirmed ? '已确认' : '确认渠道商检查' }}
        </el-button>
      </div>

      <!-- 按渠道商分组 -->
      <div v-for="group in groups" :key="group.channelId" class="chc-group">
        <div class="chc-group-head">
          <span class="chc-group-name">{{ group.channelName }}</span>
          <span class="chc-group-count">{{ group.items.length }} 只股票</span>
          <el-button
            size="small"
            type="primary"
            plain
            @click="emit('add-stock', group.channelId, group.channelName)"
          >+ 新增股票</el-button>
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
            </div>

            <div class="chc-manual">
              <span class="chc-label">人工确认</span>
              <el-radio-group
                v-model="item.manualDecision"
                :disabled="!aiDone"
                @change="onDecisionChange(item)"
              >
                <el-radio-button
                  v-for="opt in DECISION_OPTIONS"
                  :key="opt"
                  :label="opt"
                />
              </el-radio-group>
              <span v-if="item.manualDecision === '不再持有'" class="chc-remove-tip">
                确认后将从此渠道商移除
              </span>
              <template v-if="item.manualDecision === '不再持有'">
                <el-tag v-if="item.watchRequested" type="success" size="small">已加入关注</el-tag>
                <el-popconfirm
                  v-else
                  title="是否加入关注股票？"
                  confirm-button-text="是"
                  cancel-button-text="否"
                  width="180"
                  @confirm="handleAddToWatchlist(item)"
                >
                  <template #reference>
                    <el-button size="small" type="primary" plain class="chc-watch-btn">加入关注</el-button>
                  </template>
                </el-popconfirm>
              </template>
            </div>

            <div class="chc-note">
              <el-input
                v-model="item.manualNote"
                type="textarea"
                :rows="2"
                maxlength="200"
                show-word-limit
                placeholder="备注（可选）"
                :disabled="!aiDone"
                @change="onDecisionChange(item)"
              />
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.channel-holding-check {
  margin: 16px 0;
  padding: 16px 18px;
  background: var(--el-fill-color-blank, #fff);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.chc-header {
  margin-bottom: 12px;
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
  margin-bottom: 14px;
}
.chc-group {
  margin-bottom: 14px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  overflow: hidden;
}
.chc-group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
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
.chc-group-head .el-button {
  margin-left: auto;
}
.chc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}
.chc-item {
  padding: 12px 14px;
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
.chc-chg.up { color: #f56c6c; }
.chc-chg.down { color: #67c23a; }
.chc-date {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.chc-ranges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.chc-ai,
.chc-manual,
.chc-note {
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
.chc-manual {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.chc-remove-tip {
  font-size: 12px;
  color: var(--el-color-danger);
}
.chc-watch-btn {
  margin-left: 4px;
}
</style>
