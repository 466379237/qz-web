<!--
 * 首页-板块评分模块（看涨 / 看跌 两个独立卡片复用）
 * 数据源：GET /api/v1/monthly-sectors/ma38-indicators?readOnly=1（仅读已落库最近一次评分，绝不触发重算）
 * 逻辑：按 direction 取总分 >0/ <0 匹配一侧 → 按 |总分| 降序 → 取前8
 *      看涨=红、看跌=绿（A股红涨绿跌）；无数据展示空态提示
 * 双实例去重：模块级共享单一请求 Promise（单飞），两个卡片同时 mount 时仅发一次请求
-->
<template>
  <BaseCard :title="title" body-padding="0">
    <div v-if="items.length" class="sector-score-list">
      <div
        v-for="sector in items"
        :key="sector.conceptId"
        class="sector-score-item"
        @click="openKline(sector)"
      >
        <span class="sector-score-item__name" :title="sector.name">{{ sector.name }}</span>
        <span class="sector-score-item__stock-count">{{ sector.stockCount }} 只</span>
        <span class="sector-score-item__score" :class="scoreCls(sector)">
          {{ signedScore(sector) }}
        </span>
      </div>
    </div>
    <el-empty v-else :description="emptyText" :image-size="60" />

    <!-- 点击板块弹出的K线弹窗：同复盘页复用 SectorMa38KlineDialog，在全量板块间循环切换 -->
    <SectorMa38KlineDialog
      v-model="klineDialogVisible"
      :sectors="activeList"
      v-model:index="klineCurrentIndex"
    />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'SectorMa38DirectionCard' })

import { computed, onMounted, ref } from 'vue'
import { BaseCard } from '@/components/base'
import { getSectorMa38Indicators } from '@/api/monthlySector'
import type { SectorMa38IndicatorItem } from '@/types'
import SectorMa38KlineDialog from '@/components/reviews/SectorMa38KlineDialog.vue'

const props = defineProps<{
  /** 方向：看涨 / 看跌（决定取正分/负分一侧、配色、标题与空态文案） */
  direction: '看涨' | '看跌'
}>()

/** 是否正向（看涨侧） */
const isBull = computed(() => props.direction === '看涨')

/** 卡片标题 */
const title = computed(() => (isBull.value ? '板块评分 · 看涨' : '板块评分 · 看跌'))

/** 空态文案 */
const emptyText = computed(() =>
  isBull.value
    ? '暂无看涨板块评分，请先在个人复盘第二环节生成'
    : '暂无看跌板块评分，请先在个人复盘第二环节生成',
)

/**
 * 模块级共享请求：两个卡片同时 mount，仅发一次只读请求（单飞去重），
 * 请求完成后清空引用，供下次刷新重新拉取。
 */
let sharedReq: Promise<SectorMa38IndicatorItem[]> | null = null
function fetchScores(): Promise<SectorMa38IndicatorItem[]> {
  if (!sharedReq) {
    // get 返回 ApiResponse 包装对象，需取 .data；单独设 readOnly=1 仅读已落库
    sharedReq = getSectorMa38Indicators(undefined, false, undefined, true).then((res) => res.data || []).finally(() => {
      sharedReq = null
    })
  }
  return sharedReq
}

/** 最近一次已落库的全部板块评分 */
const scores = ref<SectorMa38IndicatorItem[]>([])

/** K线弹窗状态：visible 控制显隐，activeList 为全量板块列表，index 为当前板块下标（左右键切换） */
const klineDialogVisible = ref(false)
const activeList = ref<SectorMa38IndicatorItem[]>([])
const klineCurrentIndex = ref(0)

/** 点击板块打开K线弹窗：定位到该板块索引，绑定全量列表供左右切换循环 */
function openKline(sector: SectorMa38IndicatorItem) {
  const list = scores.value
  const idx = list.findIndex((it) => it.conceptId === sector.conceptId)
  activeList.value = list
  klineCurrentIndex.value = idx >= 0 ? idx : 0
  klineDialogVisible.value = true
}

onMounted(async () => {
  try {
    const res = await fetchScores()
    scores.value = Array.isArray(res) ? res : []
  } catch {
    // 首页只读请求失败静默降级为空态，不影响首页其他卡片
    scores.value = []
  }
})

/** 取板块总分（无评分为 null） */
function totalOf(sector: SectorMa38IndicatorItem): number | null {
  const total = sector.indicators?.scores?.total
  return typeof total === 'number' ? total : null
}

/** 按 direction 过滤出匹配一侧：看涨=总分>0，看跌=总分<0（0 分不计入任何一侧），按 |总分| 降序、取前8 */
const items = computed(() => {
  const matched = scores.value
    .map((s) => ({ sector: s, total: totalOf(s) }))
    .filter((x): x is { sector: SectorMa38IndicatorItem; total: number } => {
      if (x.total == null) return false
      return isBull.value ? x.total > 0 : x.total < 0
    })
    .sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
    .slice(0, 8)
  return matched.map((x) => x.sector)
})

/** 带正负号的总分展示 */
function signedScore(sector: SectorMa38IndicatorItem): string {
  const total = totalOf(sector)
  if (total == null) return '-'
  return (total > 0 ? '+' : '') + total
}

/** 配色：看涨总分正数为红（danger）、看跌总分负数为绿（success） */
function scoreCls(sector: SectorMa38IndicatorItem): string {
  return isBull.value ? 'score-bull' : 'score-bear'
}
</script>

<style scoped>
.sector-score-list {
  padding: 4px 0;
}

.sector-score-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border-bottom: 1px solid var(--border-light);
  cursor: pointer;
}

.sector-score-item:last-child {
  border-bottom: none;
}

.sector-score-item:hover {
  background: var(--info-light);
}

.sector-score-item__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.sector-score-item__stock-count {
  font-size: 12px;
  color: var(--text-tertiary);
}

.sector-score-item__score {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.score-bull {
  color: var(--el-color-danger);
}

.score-bear {
  color: var(--el-color-success);
}
</style>