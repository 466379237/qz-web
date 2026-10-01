<!--
 * 首页-网格交易信号模块
 * 后端每 60s 定时对比持仓股实时价与「即将买入/卖出价」，价差 ≤ 0.5% 判定触发并落库。
 * 本卡片每 60s 轮询读取接口，把触发股票以醒目颜色 + 角标展示在首页显著位置。
 * 颜色遵循 A股红涨绿跌：卖出(价格上行触发)=红、买入(价格下行触发)=绿。
-->
<template>
  <BaseCard title="网格交易信号" body-padding="0">
    <template #header>
      <el-tag size="small" :type="signalCount ? 'danger' : 'info'" effect="plain">
        {{ signalCount ? `${signalCount} 触发 / ` : '' }}监控 {{ monitoredCount }} 只
      </el-tag>
    </template>

    <div class="grid-signal__toolbar" v-if="checkedAtText">
      <span class="grid-signal__time">更新于 {{ checkedAtText }}</span>
      <el-button link type="primary" size="small" :loading="loading" @click="load">刷新</el-button>
    </div>

    <div v-if="signalList.length" class="grid-signal__list">
      <div v-for="item in signalList" :key="item.stockCode" class="grid-signal__item">
        <div class="grid-signal__head">
          <span class="grid-signal__name">{{ item.stockName || '-' }}</span>
          <span class="grid-signal__code">{{ item.stockCode }}</span>
          <span class="grid-signal__price">现价 {{ formatPrice(item.price, item.stockCode) }}</span>
        </div>
        <div class="grid-signal__rows">
          <div
            v-for="t in item.triggers"
            :key="t"
            class="grid-signal__row"
            :class="`grid-signal__row--${t}`"
          >
            <el-tag size="small" :type="triggerTagType(t)" effect="light">
              {{ t === 'buy' ? '↓ 买入' : '↑ 卖出' }}
            </el-tag>
            <span class="grid-signal__target">
              目标 {{ formatPrice(t === 'buy' ? item.nextBuyPrice : item.nextSellPrice, item.stockCode) }}
            </span>
            <span class="grid-signal__diff">{{ triggerDiffText(item, t) }}</span>
          </div>
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无接近买入/卖出价位的持仓" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'GridMonitorCard' })

import { ref, computed, onMounted, onUnmounted } from 'vue'
import { BaseCard } from '@/components/base'
import { getGridMonitorSignals, type GridSignalItem, type GridTriggerType } from '@/api/gridTrading'
import { formatPrice } from '@/utils/format'

/** 轮询间隔：60s（与后端监控 Job 同一节奏） */
const POLL_INTERVAL_MS = 60_000

const loading = ref(false)
const monitoredCount = ref(0)
const checkedAt = ref<string | null>(null)
const signalList = ref<GridSignalItem[]>([])

let timer: ReturnType<typeof setInterval> | null = null

/** 触发信号总数 */
const signalCount = computed(() => signalList.value.reduce((n, item) => n + item.triggers.length, 0))

/** 最后检查时间文案（仅展示日期 + 时分秒，去掉时区后缀） */
const checkedAtText = computed(() => {
  if (!checkedAt.value) return ''
  const d = new Date(checkedAt.value)
  if (isNaN(d.getTime())) return checkedAt.value
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
})

/** 触发类型标签类型：买入=green、卖出=red（下跌买入绿、上涨卖出红，A股红涨绿跌） */
function triggerTagType(t: GridTriggerType): 'danger' | 'success' {
  return t === 'sell' ? 'danger' : 'success'
}

/** 触发行价差文案（如 "价差 0.32%"） */
function triggerDiffText(item: GridSignalItem, t: GridTriggerType): string {
  const v = t === 'buy' ? item.buyDiffPct : item.sellDiffPct
  if (v == null) return ''
  return `价差 ${v.toFixed(2)}%`
}

/** 拉取一次网格监控信号 */
async function load() {
  if (loading.value) return
  loading.value = true
  try {
    const res = await getGridMonitorSignals()
    if (res.code === 0 && res.data) {
      signalList.value = res.data.monitored
      monitoredCount.value = res.data.summary?.monitoredCount ?? res.data.monitored.length
      checkedAt.value = res.data.checkedAt
    }
  } catch {
    // 网络/业务失败静默，等待下一次轮询重试
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  timer = setInterval(load, POLL_INTERVAL_MS)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.grid-signal__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 10px 0;
}

.grid-signal__time {
  font-size: 12px;
  color: var(--text-tertiary);
}

.grid-signal__list {
  padding: 4px 0;
}

.grid-signal__item {
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-light);
}

.grid-signal__item:last-child {
  border-bottom: none;
}

.grid-signal__head {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.grid-signal__name {
  font-weight: 500;
}

.grid-signal__code {
  font-size: 12px;
  color: var(--text-secondary);
}

.grid-signal__price {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-secondary);
}

.grid-signal__rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
}

.grid-signal__row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: var(--radius);
  font-size: 12px;
}

/* 卖出(上行)触发：红底强调 */
.grid-signal__row--sell {
  background: var(--danger-light);
}

/* 买入(下行)触发：绿底强调 */
.grid-signal__row--buy {
  background: var(--success-light);
}

.grid-signal__target {
  color: var(--text-primary);
}

.grid-signal__diff {
  margin-left: auto;
  font-weight: 600;
}

.grid-signal__row--sell .grid-signal__diff {
  color: var(--rise);
}

.grid-signal__row--buy .grid-signal__diff {
  color: var(--fall);
}
</style>