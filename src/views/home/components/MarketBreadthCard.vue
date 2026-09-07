<!--
 * 首页-大盘风向模块（L1①，优先级最高）
 * 数据源：GET /api/v1/investment/market/breadth（东财盘中实时快照，关键公共接口）
 * 展示：3 大指数点位/涨跌幅 + 涨跌家数堆叠条 + 涨停跌停 + 风向判读（偏多/震荡/偏空）
 * 设计：接口失败静默显示空态，不阻断首页其他模块加载
-->
<template>
  <BaseCard title="大盘风向" body-padding="8px">
    <template #header>
      <span v-if="market" class="breadth-verdict" :class="verdictClass">{{ verdictLabel }}</span>
      <el-button link type="primary" class="action-link" @click="goHotspots">查看热点</el-button>
    </template>

    <div v-if="loading" class="breadth-loading">
      <el-skeleton :rows="4" animated />
    </div>

    <el-empty v-else-if="!market" description="暂无大盘数据" :image-size="60" />

    <div v-else class="breadth">
      <!-- 指数行：点位 + 涨跌幅（A股红涨绿跌） -->
      <div class="breadth__indices">
        <div v-for="idx in market.indices" :key="idx.name" class="breadth-index">
          <span class="breadth-index__name">{{ idx.name }}</span>
          <span class="breadth-index__point">{{ formatPoint(idx.point) }}</span>
          <span class="breadth-index__pct" :class="pctClass(idx.changePct)">{{ formatPct(idx.changePct) }}</span>
        </div>
      </div>

      <!-- 涨跌家数横向堆叠条：涨红 / 平灰 / 跌绿，宽度按家数占比 -->
      <div v-if="hasBreadth" class="breadth-bar">
        <div class="breadth-bar__seg breadth-bar__seg--up" :style="{ width: upWidth + '%' }" />
        <div class="breadth-bar__seg breadth-bar__seg--flat" :style="{ width: flatWidth + '%' }" />
        <div class="breadth-bar__seg breadth-bar__seg--down" :style="{ width: downWidth + '%' }" />
      </div>
      <div v-if="hasBreadth" class="breadth-bar__legend">
        <span class="breadth-bar__legend-item">
          <i class="breadth-bar__dot breadth-bar__dot--up" />涨 {{ formatNumber(b.breadth.up) }}
        </span>
        <span class="breadth-bar__legend-item">
          <i class="breadth-bar__dot breadth-bar__dot--flat" />平 {{ formatNumber(b.breadth.flat) }}
        </span>
        <span class="breadth-bar__legend-item">
          <i class="breadth-bar__dot breadth-bar__dot--down" />跌 {{ formatNumber(b.breadth.down) }}
        </span>
      </div>

      <!-- 涨停/跌停 + 数据时间 -->
      <div class="breadth__meta">
        <span>涨停 <b class="pnl-up">{{ formatNumber(b.breadth.limitUp) }}</b></span>
        <span>跌停 <b class="pnl-down">{{ formatNumber(b.breadth.limitDown) }}</b></span>
        <span v-if="market.dataTime" class="breadth__time">{{ market.dataDate }} {{ market.dataTime }}</span>
      </div>
    </div>
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'MarketBreadthCard' })

import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { formatNumber } from '@/utils/format'
import { BaseCard } from '@/components/base'
import { getMarketBreadth, type HotspotMarketBreadth } from '@/api/hotspot'

const router = useRouter()

/** 大盘广度快照（null=未加载成功，展示空态） */
const market = ref<HotspotMarketBreadth | null>(null)
/** 加载状态 */
const loading = ref(true)

/** 涨跌家数有效性：up/down 至少一个有值才画堆叠条 */
const b = computed(() => market.value!)
const hasBreadth = computed(() => {
  const bd = market.value?.breadth
  return !!bd && ((bd.up ?? 0) + (bd.down ?? 0) + (bd.flat ?? 0)) > 0
})

/** 堆叠条各段宽度（占比 %，保留1位） */
const segWidth = (v: number | null): number => {
  const bd = market.value?.breadth
  const total = (bd?.up ?? 0) + (bd?.down ?? 0) + (bd?.flat ?? 0)
  if (!total || v == null) return 0
  return Math.round((v / total) * 1000) / 10
}
const upWidth = computed(() => segWidth(b.value?.breadth?.up ?? null))
const flatWidth = computed(() => segWidth(b.value?.breadth?.flat ?? null))
const downWidth = computed(() => segWidth(b.value?.breadth?.down ?? null))

/** 风向判读：跌家数占优=偏空，涨家数占优=偏多，其余=震荡（与盯盘 AI 判断规则同口径） */
const verdictLabel = computed(() => {
  const bd = market.value?.breadth
  if (!bd || (bd.up == null && bd.down == null)) return '震荡'
  if ((bd.down ?? 0) > (bd.up ?? 0)) return '偏空'
  if ((bd.up ?? 0) > (bd.down ?? 0)) return '偏多'
  return '震荡'
})
/** 判读徽标样式：偏空=绿底（跌色）、偏多=红底（涨色）、震荡=灰 */
const verdictClass = computed(() => {
  if (verdictLabel.value === '偏空') return 'breadth-verdict--bear'
  if (verdictLabel.value === '偏多') return 'breadth-verdict--bull'
  return 'breadth-verdict--flat'
})

/** 点位展示（保留2位） */
function formatPoint(p: number | null): string {
  return p == null ? '-' : p.toFixed(2)
}

/** 涨跌幅展示（+/-xx.xx%） */
function formatPct(p: number | null): string {
  if (p == null) return '-'
  return `${p > 0 ? '+' : ''}${p.toFixed(2)}%`
}

/** A股着色：涨红跌绿 */
function pctClass(p: number | null): string {
  if (p == null || p === 0) return ''
  return p > 0 ? 'pnl-up' : 'pnl-down'
}

/** 拉取大盘广度（失败静默：风向缺失不应阻断首页） */
async function load() {
  loading.value = true
  try {
    const res = await getMarketBreadth()
    if (res.code === 0 && res.data?.market) {
      market.value = res.data.market
    }
  } catch {
    // 接口失败保持空态
  } finally {
    loading.value = false
  }
}

function goHotspots() {
  router.push('/investment/hotspots')
}

onMounted(load)

// 暴露 load 供父页刷新按钮联动
defineExpose({ refresh: load })
</script>

<style scoped>
.breadth-loading {
  padding: 4px 0;
}

.breadth__indices {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-light);
}

.breadth-index {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.breadth-index__name {
  font-size: 12px;
  color: var(--text-secondary);
}

.breadth-index__point {
  font-family: var(--font-mono);
  font-size: 15px;
  font-weight: 600;
}

.breadth-index__pct {
  font-family: var(--font-mono);
  font-size: 13px;
}

/* 涨跌家数堆叠条 */
.breadth-bar {
  display: flex;
  height: 10px;
  margin: 8px 0 4px;
  border-radius: 5px;
  overflow: hidden;
  background: var(--border-light);
}

.breadth-bar__seg {
  height: 100%;
  min-width: 2px;
}

.breadth-bar__seg--up {
  background: var(--rise);
}

.breadth-bar__seg--flat {
  background: var(--text-tertiary);
}

.breadth-bar__seg--down {
  background: var(--fall);
}

.breadth-bar__legend {
  display: flex;
  gap: 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.breadth-bar__legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.breadth-bar__dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.breadth-bar__dot--up {
  background: var(--rise);
}

.breadth-bar__dot--flat {
  background: var(--text-tertiary);
}

.breadth-bar__dot--down {
  background: var(--fall);
}

.breadth__meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.breadth__meta b {
  font-family: var(--font-mono);
  font-weight: 600;
}

.breadth__time {
  margin-left: auto;
  color: var(--text-tertiary);
}

/* 风向判读徽标 */
.breadth-verdict {
  padding: 1px 8px;
  font-size: 12px;
  border-radius: 10px;
}

.breadth-verdict--bull {
  color: var(--rise);
  background: var(--rise-light);
}

.breadth-verdict--bear {
  color: var(--fall);
  background: var(--fall-light);
}

.breadth-verdict--flat {
  color: var(--text-secondary);
  background: var(--border-light);
}

.pnl-up {
  color: var(--rise);
}

.pnl-down {
  color: var(--fall);
}
</style>
