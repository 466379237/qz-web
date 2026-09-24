<script setup lang="ts">
/**
 * 关注股票购入检查面板
 * 个人复盘末尾：AI 建议展示，AI 分析完成后自动确认放行（无需人工确认）
 */
import { computed, nextTick, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { updateWatchlist } from '@/api/watchlist'
import { formatPrice } from '@/utils/format'
import type { WatchlistPurchaseCheck, WatchlistPurchaseCheckItem } from '@/types'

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

/** 关注级别文案 */
function watchLevelLabel(level?: string | null) {
  if (level === 'ACTIVE') return '积极关注'
  if (level === 'CAUTION') return '谨慎关注'
  return '普通关注'
}

/** 关注级别标签着色 */
function watchLevelTagType(level?: string | null) {
  if (level === 'ACTIVE') return 'success'
  if (level === 'CAUTION') return 'warning'
  return 'info'
}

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

function suggestTagType(suggest: string | null | undefined) {
  if (suggest === '建议购入') return 'success'
  if (suggest === '不购入') return 'danger'
  if (suggest === '观望') return 'warning'
  return 'info'
}

/* ========== 关注等级双击手动调整 ========== */

/** 关注等级 → 累计积分代表值（取档位边界，派生回同一档位且远离 -5 自动退出线） */
const LEVEL_SCORE: Record<string, number> = { ACTIVE: 2, NORMAL: 0, CAUTION: -1 }

/** 关注等级下拉选项 */
const LEVEL_OPTIONS = [
  { label: '积极关注', value: 'ACTIVE' },
  { label: '普通关注', value: 'NORMAL' },
  { label: '谨慎关注', value: 'CAUTION' },
]

const editingWatchlistId = ref<number | null>(null) // 正在编辑的关注股 ID
const editingLevel = ref('') // 下拉当前选中等级
const levelSaving = ref(false) // 等级保存中
const levelSelectRefs = new Map<number, any>() // watchlistId → el-select 实例（用于自动展开下拉）

/** 退出编辑态，恢复为标签展示 */
function cancelEditLevel() {
  editingWatchlistId.value = null
  editingLevel.value = ''
}

/** 双击等级标签进入编辑态，并自动展开下拉 */
function startEditLevel(item: WatchlistPurchaseCheckItem) {
  editingWatchlistId.value = item.watchlistId
  editingLevel.value = item.watchLevel || 'NORMAL'
  nextTick(() => levelSelectRefs.get(item.watchlistId)?.toggleMenu?.())
}

/** 选择等级后写库：直接改写累计积分，后端同步派生关注等级 */
async function handleLevelChange(item: WatchlistPurchaseCheckItem) {
  const target = editingLevel.value
  // 同档位不发请求，避免无意义改分
  if (!target || target === item.watchLevel) {
    cancelEditLevel()
    return
  }
  const score = LEVEL_SCORE[target]
  levelSaving.value = true
  try {
    const res = await updateWatchlist(item.watchlistId, { watchScore: score })
    if (res.code === 0) {
      item.watchScore = score
      item.watchLevel = target
      ElMessage.success(`已将 ${item.stockName || item.stockCode} 调整为「${watchLevelLabel(target)}」`)
    } else {
      ElMessage.error(res.message || '调整关注等级失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '调整关注等级失败')
  } finally {
    levelSaving.value = false
    cancelEditLevel()
  }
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
          {{ aiDone ? '重新跑 AI' : '开始 AI 分析' }}
        </el-button>
      </div>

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
            <!-- 关注级别 + 累计积分：源自关注股 watch_score/watch_level；双击标签可手动调整等级 -->
            <el-select
              v-if="item.watchLevel && editingWatchlistId === item.watchlistId"
              :ref="(el: any) => { if (el) levelSelectRefs.set(item.watchlistId, el); else levelSelectRefs.delete(item.watchlistId) }"
              v-model="editingLevel"
              size="small"
              class="wpc-level-select"
              :loading="levelSaving"
              :disabled="levelSaving"
              @change="handleLevelChange(item)"
              @visible-change="(visible: boolean) => { if (!visible && !levelSaving) cancelEditLevel() }"
            >
              <el-option v-for="opt in LEVEL_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
            <el-tag
              v-else-if="item.watchLevel"
              size="small"
              class="wpc-level-tag"
              :type="watchLevelTagType(item.watchLevel)"
              title="双击可调整关注等级"
              @dblclick.stop="startEditLevel(item)"
            >{{ watchLevelLabel(item.watchLevel) }}</el-tag>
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

          <div class="wpc-ai">
            <span class="wpc-label">AI 建议</span>
            <el-tag
              v-if="item.aiSuggest"
              :type="suggestTagType(item.aiSuggest)"
              size="small"
              effect="dark"
            >{{ item.aiSuggest }}</el-tag>
            <span v-else class="wpc-muted">{{ aiLoading || status === 'AI_RUNNING' ? '分析中…' : '尚未分析' }}</span>
            <p v-if="item.aiReason" class="wpc-reason">{{ item.aiReason }}</p>
          </div>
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
/* 关注等级标签：双击可编辑的视觉提示 */
.wpc-level-tag {
  cursor: pointer;
}
/* 关注等级下拉：宽度与标签接近，避免行内跳动 */
.wpc-level-select {
  width: 104px;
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
.wpc-ai {
  margin-top: 8px;
}
.wpc-label {
  display: inline-block;
  min-width: 64px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-right: 8px;
}
.wpc-reason {
  margin: 6px 0 0 72px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 1.5;
}
.wpc-muted {
  font-size: 13px;
  color: var(--el-text-color-placeholder);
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
