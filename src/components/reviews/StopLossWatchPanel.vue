<!--
 * 环节3「止损破位 · 38战法跟踪」专区
 * 数据源：复盘创建时自动转入关注并打「止损破位」标的股票；
 * 进入环节3时调用后端按38战法（MA3/MA8/相差/金叉）逐只复盘，
 * 趋势向上（MA3>MA8 且相差扩大或出现金叉）时高亮并弹出提醒。
-->
<template>
  <div v-loading="loading" class="stop-loss-watch" data-toc-key="stopLossWatch">
    <div class="slw-head">
      <span class="slw-title">止损破位 · 38战法跟踪</span>
      <el-tag v-if="items.length" size="small" type="info">{{ items.length }} 只</el-tag>
      <el-tag v-if="trendUpCount" size="small" type="success">趋势向上 {{ trendUpCount }}</el-tag>
      <el-button class="slw-refresh" size="small" text type="primary" :loading="loading" @click="load">
        刷新
      </el-button>
    </div>
    <p class="slw-desc">跌破止损价自动加入关注并打「止损破位」标识，每次复盘自动做38战法复盘；趋势向上时提醒。</p>

    <!-- 趋势向上提醒横幅：列出命中的股票与判定理由 -->
    <el-alert
      v-if="trendUpCount"
      class="slw-alert"
      type="success"
      show-icon
      :closable="false"
      title="38战法趋势向上提醒"
    >
      <div v-for="it in trendUpItems" :key="it.stockCode" class="slw-alert-item">
        • {{ it.stockName }}（{{ it.stockCode }}）：{{ it.reason }}
      </div>
    </el-alert>

    <el-empty
      v-if="!loading && !items.length"
      description="暂无止损破位关注股"
      :image-size="56"
    />

    <div v-else class="slw-list">
      <div v-for="it in items" :key="it.stockCode" class="slw-item">
        <div class="slw-item-head">
          <span class="slw-name">{{ it.stockName }}</span>
          <span class="slw-code">{{ it.stockCode }}</span>
          <el-tag size="small" type="danger">止损破位</el-tag>
          <el-tag v-if="it.trendUp" size="small" type="success">趋势向上</el-tag>
          <span class="slw-price">现价 {{ formatPrice(it.latestPrice, it.stockCode) }}</span>
        </div>

        <div class="slw-metrics">
          <span>MA3 <b>{{ formatPrice(it.ma3, it.stockCode) }}</b></span>
          <span>MA8 <b>{{ formatPrice(it.ma8, it.stockCode) }}</b></span>
          <span>
            相差
            <b :class="diffClass(it.diffPct)">{{ formatPct(it.diffPct) }}</b>
          </span>
          <span v-if="it.diffChange">较昨日{{ it.diffChange }}</span>
          <span v-if="it.cross" class="slw-cross">{{ it.cross }}</span>
        </div>

        <div class="slw-reason">{{ it.reason }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'StopLossWatchPanel' })

import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElNotification } from 'element-plus'
import { getStopLossWatchAnalysis } from '@/api/review'
import { formatPrice } from '@/utils/format'
import type { StopLossWatchItem } from '@/types'

const props = defineProps<{
  /** 复盘 ID（uuid 或数字 id），为空时不请求 */
  reviewId: string | number
}>()

const loading = ref(false)
const items = ref<StopLossWatchItem[]>([])
/** 本次挂载是否已弹过趋势向上通知（同一页面只提醒一次，刷新/重进复盘会再次提醒） */
const notified = ref(false)

const trendUpItems = computed(() => items.value.filter((it) => it.trendUp))
const trendUpCount = computed(() => trendUpItems.value.length)

/** 相差百分比展示：正数带 +，尾随两位 */
function formatPct(value: number | null): string {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  const n = Number(value)
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`
}

/** 相差正负配色：正=多头红、负=空头绿、0/缺失=灰（A股红涨绿跌） */
function diffClass(value: number | null): string {
  if (value == null || !Number.isFinite(Number(value))) return 'is-flat'
  if (Number(value) > 0) return 'is-up'
  if (Number(value) < 0) return 'is-down'
  return 'is-flat'
}

/** 拉取本次复盘的止损破位 38 战法分析 */
async function load() {
  if (!props.reviewId) return
  loading.value = true
  try {
    const res = await getStopLossWatchAnalysis(props.reviewId)
    if (res.code !== 0) {
      ElMessage.error(res.message || '获取止损破位38战法分析失败')
      return
    }
    items.value = res.data?.items || []
    // 趋势向上主动提醒：避免用户只看列表漏掉（勾选关闭后仍保留横幅）
    if (!notified.value && trendUpItems.value.length) {
      notified.value = true
      ElNotification({
        title: '38战法趋势向上提醒',
        message: trendUpItems.value
          .map((it) => `${it.stockName}（${it.stockCode}）：${it.reason}`)
          .join('；'),
        type: 'success',
        duration: 10000,
      })
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '获取止损破位38战法分析失败')
  } finally {
    loading.value = false
  }
}

// 切换复盘时重置通知标记并重新分析
watch(
  () => props.reviewId,
  (val) => {
    if (!val) return
    notified.value = false
    load()
  },
)

onMounted(load)
</script>

<style scoped>
/* ===== 止损破位 · 38战法跟踪 ===== */
.stop-loss-watch {
  margin: 8px 0;
  padding: 8px 9px;
  background: var(--el-fill-color-blank, #fff);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.slw-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 4px;
}

.slw-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.slw-refresh {
  margin-left: auto;
}

.slw-desc {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.slw-alert {
  margin: 6px 0;
}

.slw-alert-item {
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.slw-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.slw-item {
  padding: 7px 8px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}

.slw-item-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 5px;
}

.slw-name {
  font-weight: 600;
  font-size: 15px;
  color: var(--el-text-color-primary);
}

.slw-code {
  font-size: 12px;
  color: var(--el-text-color-tertiary);
}

.slw-price {
  margin-left: auto;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.slw-metrics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.slw-metrics b {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.slw-metrics b.is-up {
  color: var(--el-color-danger);
}

.slw-metrics b.is-down {
  color: var(--el-color-success);
}

.slw-metrics b.is-flat {
  color: var(--el-text-color-secondary);
}

.slw-cross {
  color: var(--el-text-color-secondary);
}

.slw-reason {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
