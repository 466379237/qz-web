<!--
 * 首页-日内做T 卡片（P0）
 * 展示当日全部做T 记录（不分页、不折叠）：420px 内部滚动，组标题吸顶；
 * 分组顺序：待回买（反T）→ 待回卖（正T）→ 已完成 → 已结束，组内按紧急度排序。
 * 点击股票名弹出只读明细弹窗；行情来自后端列表接口（交易时段内批量取价，
 * 非交易时段/取数失败/超过 90s 未更新时显示「-」，title 说明原因）。
-->
<template>
  <BaseCard title="日内做T" body-padding="0">
    <template #header>
      <el-tag size="small" :type="records.length ? 'warning' : 'info'" effect="plain">
        今日 {{ records.length }} 笔
      </el-tag>
      <el-button link type="primary" @click="goAllRecords">全部记录</el-button>
      <el-button link type="primary" :loading="loadingRef" @click="loadData">刷新</el-button>
    </template>

    <div v-if="loadingRef && !records.length" class="dot-card__loading">
      <el-skeleton :rows="4" animated />
    </div>

    <div v-else-if="groups.length" class="dot-card__scroll">
      <section v-for="group in groups" :key="group.key" class="dot-card__group">
        <div class="dot-card__group-title">
          <span>{{ group.title }}</span>
          <span class="dot-card__group-count">{{ group.items.length }}</span>
        </div>

        <div
          v-for="record in group.items"
          :key="record.id"
          class="dot-card__row"
        >
          <div class="dot-card__row-main">
            <el-button link type="primary" class="dot-card__name" @click="openDetail(record)">
              {{ record.stockName }}
            </el-button>
            <span class="dot-card__code">{{ record.stockCode }}</span>
            <el-tag size="small" :type="directionMeta(record).tagType">{{ directionMeta(record).shortLabel }}</el-tag>
            <el-tag size="small" :type="dotStatusTagType(record.status)">
              {{ dotStatusLabel(record.status, record.direction) }}
            </el-tag>
            <span class="dot-card__profit" :class="profitClass(record.realizedProfit)">
              {{ record.realizedProfit == null ? '-' : formatMoney(record.realizedProfit) }}
            </span>
          </div>
          <div class="dot-card__row-meta">
            <span>首腿 {{ formatPrice(record.openPrice, record.stockCode) }} × {{ record.openQty }}</span>
            <span>不亏 {{ formatPrice(record.breakevenClosePrice, record.stockCode) }}</span>
            <span>目标 {{ formatPrice(record.targetClosePrice, record.stockCode) }}</span>
            <span>已回 {{ record.closeQty }}/{{ record.openQty }}</span>
          </div>
          <div class="dot-card__row-foot">
            <span>条件单：{{ dotConditionLabel(record.conditionOrderStatus) }}</span>
            <span class="dot-card__quote" :title="quoteReasonText(record)">
              <template v-if="record.currentPrice != null">
                <span>现价 {{ formatPrice(record.currentPrice, record.stockCode) }}</span>
                <span :class="profitClass(record.changePct)">
                  {{ formatChangePct(record.changePct) }}
                </span>
                <span v-if="record.floatProfit != null" :class="profitClass(record.floatProfit)">
                  浮盈 {{ formatMoney(record.floatProfit) }}
                </span>
              </template>
              <template v-else>现价 - / 浮盈 -</template>
            </span>
          </div>
        </div>
      </section>
    </div>

    <div v-else class="dot-card__empty">
      <el-empty description="今日暂无做T 记录" :image-size="60">
        <template v-if="recentDay" #default>
          <div class="dot-card__recent">
            最近交易日 {{ recentDay }} 有 {{ recentCount }} 笔
          </div>
          <el-button link type="primary" @click="goDayRecords(recentDay)">按该日查看</el-button>
        </template>
      </el-empty>
    </div>

    <div class="dot-card__hint">行情超过 90 秒未更新即视为过期，不参与判定；非交易时段不取价。</div>

    <DoTStockDetailDialog
      v-model="detailVisible"
      :record-id="detailRecordId"
      :show-actions="false"
      :quote="detailQuote"
    />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTCard' })

import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { nowBeijing as dayjs } from '@/utils/dayjs'
import { BaseCard } from '@/components/base'
import DoTStockDetailDialog from '@/components/do-t/DoTStockDetailDialog.vue'
import { useDoTRecords } from '@/composables/useDoTRecords'
import { getDoTRecords } from '@/api/doT'
import { getLatestTradingDay } from '@/api/tradingCalendar'
import { DOT_DIRECTION_META, DOT_QUOTE_REASON_TEXT, dotConditionLabel, dotStatusLabel, dotStatusTagType } from '@/constants/doT'
import { formatMoney, formatPrice } from '@/utils/format'
import { groupDoTRecords, profitClass } from '@/utils/doT'
import type { DoTDetailQuote, DoTRecord } from '@/types/doT'

const router = useRouter()
const { loadingRef, recordsRef, loadList } = useDoTRecords()

const records = computed(() => recordsRef.value)
const groups = computed(() => groupDoTRecords(recordsRef.value))

const detailVisible = ref(false)
const detailRecordId = ref<number | null>(null)
/** 首页卡片已带行情快照，直接传给详情弹窗，避免详情接口再取一次价 */
const detailQuote = ref<DoTDetailQuote | null>(null)

/** 空态辅助信息：最近交易日与其记录条数（当日无记录时不回落混合展示） */
const recentDay = ref('')
const recentCount = ref(0)

/** 当日全部记录：一次拉取 pageSize=100（单用户单日做T 条数远小于上限） */
async function loadData() {
  const today = dayjs().format('YYYY-MM-DD')
  recentDay.value = ''
  recentCount.value = 0
  const ok = await loadList({
    dateFrom: today,
    dateTo: today,
    pageSize: 100,
    sortField: 'openTime',
    sortOrder: 'desc',
  })
  if (ok && !recordsRef.value.length) await loadRecentDay(today)
}

/** 查询最近交易日及其记录条数（pageSize=1 只为拿 total，不占用卡片数据） */
async function loadRecentDay(today: string) {
  try {
    const res = await getLatestTradingDay()
    if (res.code !== 0 || !res.data?.date) return
    const day = res.data.date
    if (day === today) return
    const probe = await getDoTRecords({ dateFrom: day, dateTo: day, pageSize: 1 })
    if (probe.code !== 0) return
    recentDay.value = day
    recentCount.value = probe.data?.total ?? 0
  } catch {
    /* 首页辅助信息失败静默，不打扰用户 */
  }
}

function goAllRecords() {
  router.push('/records/do-t')
}

function goDayRecords(day: string) {
  if (!day) return
  router.push({ path: '/records/do-t', query: { dateFrom: day, dateTo: day } })
}

function directionMeta(record: DoTRecord) {
  return DOT_DIRECTION_META[record.direction] ?? DOT_DIRECTION_META.SELL_FIRST
}

/** 涨幅文案：正数带 + 号，缺失时「-」 */
function formatChangePct(changePct: number | null | undefined): string {
  if (changePct == null) return '-'
  return `${changePct > 0 ? '+' : ''}${changePct.toFixed(2)}%`
}

/** 行情缺失原因（悬浮说明），避免用户误以为是数据错误 */
function quoteReasonText(record: DoTRecord): string {
  const reason = record.quoteReason ?? 'not_applicable'
  return DOT_QUOTE_REASON_TEXT[reason] || DOT_QUOTE_REASON_TEXT.failed
}

function openDetail(record: DoTRecord) {
  detailRecordId.value = record.id
  detailQuote.value = {
    currentPrice: record.currentPrice ?? null,
    changePct: record.changePct ?? null,
    priceDirection: record.priceDirection ?? null,
    floatProfit: record.floatProfit ?? null,
    reason: record.quoteReason ?? 'not_applicable',
    quoteTime: record.quoteTime ?? null,
  }
  detailVisible.value = true
}

onMounted(loadData)
</script>

<style scoped>
.dot-card__loading {
  padding: 6px 10px;
}

/* 420px 内部滚动，组标题吸顶 */
.dot-card__scroll {
  max-height: 420px;
  overflow-y: auto;
  padding: 0 10px;
}

.dot-card__group-title {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0 4px;
  background: var(--bg-card);
  border-bottom: 1px solid var(--border-light);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.dot-card__group-count {
  color: var(--text-tertiary);
  font-weight: 400;
}

.dot-card__row {
  padding: 6px 0;
  border-bottom: 1px solid var(--border-light);
}

.dot-card__row:last-child {
  border-bottom: none;
}

.dot-card__row-main {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.dot-card__name {
  font-size: 13px;
  font-weight: 600;
  padding: 0;
}

.dot-card__code {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-card__profit {
  margin-left: auto;
  font-size: 13px;
  font-weight: 600;
}

.dot-card__row-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-card__row-foot {
  display: flex;
  justify-content: space-between;
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-card__quote {
  display: flex;
  gap: 8px;
  color: var(--text-tertiary);
}

.dot-card__hint {
  padding: 4px 10px 8px;
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-card__empty {
  padding: 6px 10px;
}

.dot-card__recent {
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
