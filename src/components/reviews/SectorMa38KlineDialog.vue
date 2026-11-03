<!--
 * 板块K线弹窗
 * 个人复盘「板块38战法评分」表格点击板块名称后弹出，
 * 从已落库的 kline_json 读取该板块日K序列，叠加 3日/8日均线（MA3/MA8）展示
 *
 * 弹窗以「板块列表 + 当前索引」驱动，默认监听键盘左右箭头（← →）切换板块：
 * 上一条（←）/ 下一条（→）循环切换，切换后自动重载该板块K线
-->
<script setup lang="ts">
defineOptions({ name: 'SectorMa38KlineDialog' })

import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import VChart from 'vue-echarts'
import 'echarts'
import { getSectorMa38Kline, getSectorMa38Members } from '@/api/monthlySector'
import type { SectorMa38KlineBar, SectorMemberItem } from '@/api/monthlySector'
import type { SectorMa38IndicatorItem } from '@/types'
import { calcMa3Ma8 } from '@/utils/techIndicators'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** 有序板块列表（父组件已按总分排序），用于左右切换 */
  sectors: { type: Array as () => SectorMa38IndicatorItem[], default: () => [] },
  /** 当前选中板块在 sectors 中的索引 */
  index: { type: Number, default: 0 },
  /** 复盘日期（YYYY-MM-DD）：按该日期取K线，与该复盘口径一致 */
  reviewDate: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue', 'update:index'])

/** 双向绑定代理：el-dialog v-model 读写 modelValue */
const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

/** 当前板块行：从列表取，索引越界时兜底到第一条 */
const current = computed(() => {
  const list = props.sectors
  if (!Array.isArray(list) || !list.length) return null
  return list[props.index] ?? list[0]
})

/** 当前板块38总分与评分项源（来自 sectors 列表项 indicators） */
const scores = computed(() => current.value?.indicators?.scores ?? null)
const totalScore = computed(() => scores.value?.total ?? null)
const stockCount = computed(() => current.value?.stockCount ?? 0)

const loading = ref(false)
const klines = ref<SectorMa38KlineBar[] | null>(null)
const tradeDate = ref<string | null>(null)

/** 成分股名单弹窗状态（点击「成分 N 只」打开） */
const membersVisible = ref(false)
const membersLoading = ref(false)
const membersError = ref('')
const memberKeyword = ref('')
const members = ref<SectorMemberItem[]>([])
const membersTotal = ref(0)
/** 当前板块名单缓存（index 切回同一板块不重复请求） */
const membersCache = new Map<string, SectorMemberItem[]>()

/** 打开或索引切换时，拉取当前板块已落库的K线序列 */
async function load() {
  const cid = current.value?.conceptId
  if (!cid) {
    klines.value = null
    tradeDate.value = null
    return
  }
  loading.value = true
  try {
    const res = await getSectorMa38Kline(cid, props.reviewDate)
    const data = res.data
    klines.value = data?.klines ?? null
    tradeDate.value = data?.tradeDate ?? null
  } catch {
    // 拉取失败仅展示空态，不影响弹窗交互
    klines.value = null
    tradeDate.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.modelValue, props.sectors, props.index, props.reviewDate],
  ([open, sectors]) => {
    if (open && Array.isArray(sectors) && sectors.length) load()
  },
)

/** 当前板块名单缓存键（板块码 + 名称） */
const membersKey = computed(() =>
  current.value ? `${current.value.boardCode || ''}|${current.value.name || ''}` : '',
)

/** 名单搜索过滤：代码或名称包含关键词 */
const filteredMembers = computed(() => {
  const kw = memberKeyword.value.trim().toLowerCase()
  if (!kw) return members.value
  return members.value.filter(
    (m) => m.stockCode.toLowerCase().includes(kw) || m.stockName.toLowerCase().includes(kw),
  )
})

/** 名单弹窗标题：优先展示接口实际总数 */
const membersTitle = computed(() => {
  const name = current.value?.name || '板块'
  const total = membersTotal.value || stockCount.value
  return `${name} · 成分股（${total}）`
})

/** 拉取当前板块成分股名单（妙想 query 优先 / 选股接口兜底） */
async function fetchMembers() {
  const cur = current.value
  if (!cur) return
  // 固定本次请求对应的板块键，避免请求期间切板块把结果写到错误的缓存项
  const requestKey = `${cur.boardCode || ''}|${cur.name || ''}`
  membersLoading.value = true
  membersError.value = ''
  try {
    const res = await getSectorMa38Members(cur.boardCode, cur.name)
    const data = res.data
    if (res.code === 0 && data?.members?.length) {
      members.value = data.members
      membersTotal.value = data.total || data.members.length
      membersCache.set(requestKey, data.members)
    } else {
      members.value = []
      membersTotal.value = 0
      membersError.value = res.message || '成分股获取失败，请稍后重试'
    }
  } catch {
    // HTTP 错误已由 request 拦截器提示，这里保留弹窗内可重试入口
    members.value = []
    membersTotal.value = 0
    membersError.value = '成分股获取失败，请稍后重试'
  } finally {
    membersLoading.value = false
  }
}

/** 点击「成分 N 只」：命中缓存直接展示，否则打开弹窗并拉取 */
function openMembers() {
  const cur = current.value
  if (!cur || (!cur.boardCode && !cur.name)) return
  memberKeyword.value = ''
  membersError.value = ''
  const cached = membersCache.get(membersKey.value)
  if (cached?.length) {
    members.value = cached
    membersTotal.value = cached.length
    membersVisible.value = true
    return
  }
  members.value = []
  membersTotal.value = 0
  membersVisible.value = true
  fetchMembers()
}

/** 切换板块时关闭名单弹窗，避免名单与当前板块错位 */
watch(() => props.index, () => {
  membersVisible.value = false
})

/**
 * 键盘左右箭头切换板块
 * 仅弹窗打开时生效，循环切换；切换后触发 update:index 交由父组件更新索引，
 * 继而触发上方 watch 重载对应板块的K线
 */
function onKeydown(e: KeyboardEvent) {
  // 成分名单弹窗打开时屏蔽切换，避免背景板块与名单错位
  if (!props.modelValue || membersVisible.value) return
  const total = props.sectors?.length || 0
  if (total < 2) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const step = e.key === 'ArrowRight' ? 1 : -1
    const next = (props.index + step + total) % total
    emit('update:index', next)
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

/** 指标值格式化：null 显 '-' */
function fmt(v: number | null | undefined, digits = 2): string {
  return v == null || !Number.isFinite(Number(v)) ? '-' : Number(v).toFixed(digits)
}

/** 加分/扣分项展示：正红负绿带符号；null/0 显 '-' */
function fmtScore(v: number | null | undefined, digits = 0): string {
  if (v == null || !Number.isFinite(Number(v))) return '-'
  const num = Number(v).toFixed(digits)
  return v > 0 ? `+${num}` : num
}

/** 分值样式类：正红、负绿、0/无灰 */
function scCls(v: number | null | undefined): string {
  if (v == null || v === 0) return 'sc-0'
  return v > 0 ? 'sc-up' : 'sc-down'
}

/** K线 + MA3/MA8 ECharts option */
const chartOption = computed(() => {
  const data = klines.value
  if (!data || data.length < 2) return null

  const { ma3, ma8 } = calcMa3Ma8(data)
  const categoryDates = data.map((k) => k.date.slice(5)) // MM-DD
  // 默认聚焦最近 30 根，可拖动查看全部
  const zoomStartIndex = Math.max(0, data.length - 30)

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter: (params: any) => {
        const index = params?.[0]?.dataIndex
        const item = data[index]
        if (!item) return ''
        const changeColor = item.close >= item.open ? '#f56c6c' : '#67c23a'
        return [
          `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${item.date}</div>`,
          `<div>开盘：<b>${item.open.toFixed(2)}</b></div>`,
          `<div>收盘：<b style="color:${changeColor}">${item.close.toFixed(2)}</b></div>`,
          `<div>最高：${item.high.toFixed(2)}</div>`,
          `<div>最低：${item.low.toFixed(2)}</div>`,
          `<div style="color:#909399">MA3/MA8：${fmt(ma3[index], 3)} / ${fmt(ma8[index], 3)}</div>`,
        ].join('')
      },
    },
    legend: { data: ['日K', 'MA3', 'MA8'], top: 0 },
    grid: { left: '3%', right: '4%', bottom: '12%', top: '12%', containLabel: true },
    dataZoom: [
      { type: 'inside', startValue: zoomStartIndex, endValue: data.length - 1 },
      {
        type: 'slider',
        startValue: zoomStartIndex,
        endValue: data.length - 1,
        height: 16,
        bottom: 4,
        borderColor: '#dcdfe6',
      },
    ],
    xAxis: {
      type: 'category',
      data: categoryDates,
      axisLabel: { rotate: 45, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: { formatter: (v: number) => v.toFixed(2) },
    },
    series: [
      {
        name: '日K',
        type: 'candlestick',
        // ECharts candlestick 数据顺序：开、收、低、高
        data: data.map((k) => [k.open, k.close, k.low, k.high]),
        itemStyle: {
          color: '#f56c6c',
          color0: '#67c23a',
          borderColor: '#f56c6c',
          borderColor0: '#67c23a',
        },
      },
      {
        name: 'MA3',
        type: 'line',
        data: ma3,
        symbol: 'none',
        lineStyle: { color: '#e6a23c', width: 1 },
      },
      {
        name: 'MA8',
        type: 'line',
        data: ma8,
        symbol: 'none',
        lineStyle: { color: '#409eff', width: 1 },
      },
    ],
  }
})

/** 标题：当前板块名 + 板块码（有则展示），以及序号 n/total */
const dialogTitle = computed(() => {
  const cur = current.value
  const name = cur?.name || '板块K线'
  const code = cur?.boardCode ? ` ${cur.boardCode}` : ''
  const total = props.sectors?.length || 0
  const seq = total > 1 ? `（${(props.index % total) + 1}/${total}）` : ''
  return `${name}${code}${seq}`
})
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="720px"
    append-to-body
    destroy-on-close
  >
    <div class="ma38-kline-body">
      <div class="ma38-kline-meta">
        <span v-if="tradeDate" class="meta-date">交易日：{{ tradeDate }}</span>
        <el-button
          v-if="current && (current.boardCode || current.name)"
          link
          type="primary"
          size="small"
          class="meta-count meta-count--clickable"
          @click="openMembers"
        >成分 {{ stockCount }} 只</el-button>
        <span v-else class="meta-count">成分 {{ stockCount }} 只</span>
        <span v-if="(sectors?.length ?? 0) > 1" class="meta-hint">键盘 ← → 切换板块</span>
      </div>

      <!-- 板块38评分明细：总分 + 各评分项 + 现价 + MA3/MA8 -->
      <div v-if="current" class="ma38-detail">
        <span class="detail-total">38分 <b :class="scCls(totalScore)">{{ fmtScore(totalScore, 1) }}</b></span>
        <span class="detail-item">金叉 <b :class="scCls(scores?.goldenCross)">{{ fmtScore(scores?.goldenCross) }}</b></span>
        <span class="detail-item">趋势 <b :class="scCls(scores?.trend)">{{ fmtScore(scores?.trend) }}</b></span>
        <span class="detail-item">趋势涨缩 <b :class="scCls(scores?.trendScope)">{{ fmtScore(scores?.trendScope) }}</b></span>
        <span class="detail-item">创新高/低 <b :class="scCls(scores?.newHighLow)">{{ fmtScore(scores?.newHighLow) }}</b></span>
        <span class="detail-item">高低点 <b :class="scCls(scores?.highLow)">{{ fmtScore(scores?.highLow) }}</b></span>
        <span class="detail-item">现价 <b>{{ fmt(current.indicators?.close) }}</b></span>
        <span class="detail-item">MA3/MA8 <b>{{ fmt(current.indicators?.ma3, 3) }} / {{ fmt(current.indicators?.ma8, 3) }}</b></span>
      </div>

      <div v-loading="loading" class="ma38-kline-chart">
        <VChart v-if="chartOption" :option="chartOption" autoresize style="height: 360px;" />
        <el-empty v-else-if="!loading" description="暂无板块K线数据" :image-size="60" />
      </div>
    </div>
  </el-dialog>

  <!-- 成分股名单弹窗：点击「成分 N 只」打开，支持搜索（二级弹窗叠加在K线弹窗之上） -->
  <el-dialog
    v-model="membersVisible"
    :title="membersTitle"
    width="560px"
    append-to-body
    destroy-on-close
    class="ma38-members-dialog"
  >
    <div class="ma38-members">
      <el-input
        v-model="memberKeyword"
        size="small"
        clearable
        placeholder="搜索代码或名称"
        class="ma38-members__search"
      />
      <div v-loading="membersLoading" class="ma38-members__body">
        <el-table v-if="filteredMembers.length" :data="filteredMembers" size="small" border height="420">
          <el-table-column type="index" label="#" width="56" />
          <el-table-column prop="stockCode" label="代码" width="110" />
          <el-table-column prop="stockName" label="名称" min-width="140" show-overflow-tooltip />
        </el-table>
        <el-empty
          v-else-if="!membersLoading"
          :description="membersError || '暂无成分股数据'"
          :image-size="60"
        />
      </div>
      <div v-if="membersTotal > members.length" class="ma38-members__tip">
        共 {{ membersTotal }} 只，当前展示前 {{ members.length }} 只
      </div>
    </div>
    <template #footer>
      <el-button v-if="membersError" size="small" @click="fetchMembers">重新获取</el-button>
      <el-button size="small" @click="membersVisible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.ma38-kline-body {
  min-height: 360px;
}
.ma38-kline-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.meta-hint,
.meta-count {
  color: var(--text-tertiary, #86909c);
}
.meta-count--clickable {
  padding: 0;
  height: auto;
  font-size: 12px;
  color: var(--el-color-primary);
}

/* 成分股名单弹窗 */
.ma38-members__search {
  margin-bottom: 8px;
}
.ma38-members__body {
  min-height: 200px;
}
.ma38-members__tip {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-tertiary, #86909c);
}

/* 板块38评分明细条 */
.ma38-detail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  padding: 6px 0;
  margin-bottom: 6px;
  border-top: 1px dashed var(--border, #e1e4e8);
  border-bottom: 1px dashed var(--border, #e1e4e8);
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.detail-total {
  font-weight: 600;
  color: var(--text-primary, #000b1a);
}
.detail-item b,
.detail-total b {
  font-variant-numeric: tabular-nums;
}

.sc-up {
  color: var(--danger, #f56c6c);
}
.sc-down {
  color: var(--success, #67c23a);
}
.sc-0 {
  color: var(--text-secondary, #909399);
}

.ma38-kline-chart {
  min-height: 360px;
}
</style>