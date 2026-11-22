<!--
 * 首页「外盘」页签 - 外盘指数行情
 * 数据源：GET /api/v1/home/overseas-market（后端由工作流 market_overseas_index_v1 取数，服务端 60s 缓存）
 * 轮询：每 60s 一次，与后端缓存节奏一致；失败静默保留已有数据，等待下一轮重试
-->
<template>
  <BaseCard title="外盘行情" body-padding="8px">
    <template #header>
      <el-tag size="small" type="info" effect="plain">每 1 分钟刷新</el-tag>
      <el-button link type="primary" size="small" :loading="loading" @click="load">刷新</el-button>
    </template>

    <el-skeleton v-if="!snapshot && loading" :rows="4" animated />

    <template v-else-if="groups.length">
      <section v-for="group in groups" :key="group.market" class="overseas__group">
        <div class="overseas__group-head">
          <span class="overseas__group-title">{{ group.marketName }}</span>
          <el-tag size="small" :type="group.statusTagType" effect="plain">{{ group.statusText }}</el-tag>
          <span class="overseas__session" :title="`当地常规交易时段；节假日以交易所公告为准`">
            {{ group.sessionText }}（当地）
          </span>
          <span class="overseas__local-time">当地 {{ group.localTime }}</span>
        </div>
        <div class="overseas__grid">
          <div v-for="item in group.indices" :key="item.secid" class="overseas-index">
            <div class="overseas-index__name" :title="item.name">{{ item.name }}</div>
            <div class="overseas-index__point">{{ formatPoint(item.point) }}</div>
            <div class="overseas-index__pct" :class="pctClass(item.changePct)">
              {{ formatPct(item.changePct) }}
              <span v-if="item.change != null" class="overseas-index__change">{{ formatChange(item.change) }}</span>
            </div>
          </div>
        </div>
      </section>
    </template>

    <el-empty v-else description="暂无外盘数据" :image-size="60" />

    <template #footer>
      <span>更新于 {{ snapshot?.fetchedAt || '-' }}</span>
      <span v-if="errorText" class="overseas__error">{{ errorText }}</span>
      <span v-else-if="sourceText">{{ sourceText }}</span>
    </template>
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'OverseasMarketCard' })

import { ref, computed, onMounted, onUnmounted } from 'vue'
import { BaseCard } from '@/components/base'
import { getOverseasMarket } from '@/api/home'
import type { OverseasMarketGroup, OverseasMarketSnapshot } from '@/types'

/** 轮询间隔：60s（与后端缓存 TTL 一致） */
const POLL_INTERVAL_MS = 60_000
/** 交易状态刷新间隔：30s（跨开盘/收盘/午休边界时无需等待接口轮询） */
const CLOCK_INTERVAL_MS = 30_000

/** 市场交易状态 */
type MarketStatus = 'OPEN' | 'BREAK' | 'CLOSED'

/** 状态展示文案与标签配色 */
const MARKET_STATUS_META: Record<MarketStatus, { text: string; tagType: 'success' | 'warning' | 'info' }> = {
  OPEN: { text: '交易中', tagType: 'success' },
  BREAK: { text: '午间休市', tagType: 'warning' },
  CLOSED: { text: '休市', tagType: 'info' },
}

/** 周末（各市场均无常规交易） */
const WEEKEND = new Set(['Sat', 'Sun'])

/** 加载状态（仅首次加载展示骨架屏） */
const loading = ref(false)
/** 外盘行情快照 */
const snapshot = ref<OverseasMarketSnapshot | null>(null)
/** 最近一次刷新失败提示 */
const errorText = ref('')
/** 本地时钟（每 30s 驱动一次状态重算） */
const clockMs = ref(Date.now())

let timer: ReturnType<typeof setInterval> | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null

/** 把 HH:mm 转成分钟数 */
function toMinutes(text: string): number {
  const [hour, minute] = text.split(':').map(Number)
  return (hour || 0) * 60 + (minute || 0)
}

/** 读取指定时区的当地星期与时分（避免服务端/浏览器时区差异） */
function readMarketClock(timezone: string, ms: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  const hour = pick('hour')
  const minute = pick('minute')
  return {
    weekday: pick('weekday'),
    time: `${hour}:${minute}`,
    minutes: Number(hour) * 60 + Number(minute),
  }
}

/**
 * 判定市场状态：
 * - 周末 → 休市；
 * - 落在任一时段内 → 交易中；
 * - 位于首段开盘与末段收盘之间 → 午间休市；
 * - 其余 → 休市。
 * 注：常规时段判定，不含各交易所节假日与临时休市。
 */
function resolveMarketStatus(group: OverseasMarketGroup, minutes: number, weekday: string): MarketStatus {
  if (WEEKEND.has(weekday)) return 'CLOSED'
  const sessions = group.sessions ?? []
  if (!sessions.length) return 'CLOSED'
  if (sessions.some((item) => minutes >= toMinutes(item.start) && minutes < toMinutes(item.end))) return 'OPEN'
  const firstStart = toMinutes(sessions[0].start)
  const lastEnd = toMinutes(sessions[sessions.length - 1].end)
  if (minutes >= firstStart && minutes < lastEnd) return 'BREAK'
  return 'CLOSED'
}

/** 市场分组（附带当地时钟、交易状态与时段文案） */
const groups = computed(() =>
  (snapshot.value?.groups ?? []).map((group) => {
    const clock = readMarketClock(group.timezone, clockMs.value)
    const status = resolveMarketStatus(group, clock.minutes, clock.weekday)
    const meta = MARKET_STATUS_META[status]
    return {
      ...group,
      localTime: clock.time,
      status,
      statusText: meta.text,
      statusTagType: meta.tagType,
    }
  }),
)

/** 数据源文案 */
const sourceText = computed(() => {
  const source = snapshot.value?.source
  if (source === 'sina-global') return '数据源：新浪全球指数'
  if (source === 'eastmoney-push2') return '数据源：东财主源'
  if (source === 'eastmoney-push2delay') return '数据源：东财延迟镜像'
  return source ? `数据源：${source}` : ''
})

/** 点位展示（保留 2 位小数，缺失显示 -） */
function formatPoint(point: number | null): string {
  return point == null ? '-' : point.toFixed(2)
}

/** 涨跌幅展示（+/-xx.xx%） */
function formatPct(pct: number | null): string {
  if (pct == null) return '-'
  return `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`
}

/** 涨跌额展示（+/-xx.xx） */
function formatChange(change: number | null): string {
  if (change == null) return ''
  return `${change > 0 ? '+' : ''}${change.toFixed(2)}`
}

/** 涨跌配色：红涨绿跌 */
function pctClass(pct: number | null): string {
  if (pct == null || pct === 0) return ''
  return pct > 0 ? 'is-up' : 'is-down'
}

/** 拉取一次外盘行情（失败保留已有数据，提示下一轮重试） */
async function load() {
  if (loading.value) return
  loading.value = true
  try {
    const res = await getOverseasMarket()
    if (res.code === 0 && res.data?.groups?.length) {
      snapshot.value = res.data
      errorText.value = ''
    } else {
      errorText.value = res.message || '刷新失败，将在 1 分钟后重试'
    }
  } catch {
    errorText.value = '刷新失败，将在 1 分钟后重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  timer = setInterval(load, POLL_INTERVAL_MS)
  clockTimer = setInterval(() => {
    clockMs.value = Date.now()
  }, CLOCK_INTERVAL_MS)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
  if (clockTimer) clearInterval(clockTimer)
})

// 供首页顶部「刷新」按钮联动
defineExpose({ refresh: load })
</script>

<style scoped>
.overseas__group {
  margin-bottom: 8px;
}

.overseas__group:last-child {
  margin-bottom: 0;
}

.overseas__group-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.overseas__group-title {
  padding-left: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  border-left: 3px solid var(--info);
  line-height: 1.2;
}

.overseas__session {
  font-size: 12px;
  color: var(--text-tertiary);
}

.overseas__local-time {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-tertiary);
}

.overseas__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}

.overseas-index {
  padding: 8px 10px;
  background: var(--bg-main);
  border-radius: var(--radius);
}

.overseas-index__name {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.overseas-index__point {
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.overseas-index__pct {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 13px;
}

.overseas-index__change {
  font-size: 11px;
  color: var(--text-tertiary);
}

.overseas-index__pct.is-up {
  color: var(--rise);
}

.overseas-index__pct.is-down {
  color: var(--fall);
}

.overseas__error {
  color: var(--warning);
}

@media (max-width: 960px) {
  .overseas__grid {
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  }
}
</style>
