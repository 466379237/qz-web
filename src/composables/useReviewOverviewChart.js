/**
 * useReviewOverviewChart 个人复盘「指标主图」option 构建
 * 把原「K线图」与「盈亏趋势」合并为一张图，两种维度共用同一个右轴（持有股数）：
 *  - 价格模式：日K蜡烛 + 成本/警戒/撤离参考线 + MA3/MA8/BOLL + 成交量副图 + 右轴股数阶梯线 + N日平均持股线
 *  - 盈亏模式：本轮快照盈亏 + 红绿分段着色 + 警戒/撤离盈亏线 + 右轴股数阶梯线 + N日平均持股线
 *
 * 为什么合并：两张图共享同一条「持股数量」语义和同一组参考线，分开看得来回对照；
 * 合并后左轴仍然只有单一量纲（价格 ¥ 或盈亏 ¥），右轴固定股数，不做三轴同屏。
 * 为什么盈亏模式不按日插值：快照是离散上传的，日K日期上并没有真实盈亏，
 * 只在快照日打点、持股数用 step:'end' 前向延续，避免凭价格臆造每日盈亏。
 */
import { ref, computed, unref, watch } from 'vue'
import { getStockKline } from '@/api/stockKline'
import { calcTechIndicators, calcMa3Ma8 } from '@/utils/techIndicators'
import { getPriceDigits, formatMoney, formatPrice } from '@/utils/format'
import { QUANTITY_AVG_DAY_OPTIONS } from '@/constants/stockIndicator'
import {
  filterRoundSnapshots,
  calcPnlReferenceLines,
  buildSplitColorSeries,
} from '@/composables/useHoldingTrendCharts'

/** 主图容器高度（px）：与筹码副图 210 合计约 737（含指标标签条与间距） */
export const OVERVIEW_CHART_HEIGHT = 470

/** 价格模式默认聚焦的日K根数：90 根兼顾形态与密度（盈亏模式仍按 chartDisplayDays 的 30 条快照） */
const DEFAULT_PRICE_BARS = 90

/** 布局常量（px）：grid 用像素定位，避免百分比在不同容器高度下产生偏移 */
const LAYOUT = {
  left: 58,
  rightQty: 66,
  right: 40,
  top: 30,
  mainHeightVolume: 262,
  mainHeight: 356,
  volumeTop: 302,
  volumeHeight: 78,
}

/** 持股数右轴上限：0 起、预留 10% 余量后向上取整到千股，保证刻度整齐 */
function quantityAxisMax(values) {
  const max = values.reduce((acc, v) => (v != null && v > acc ? v : acc), 0)
  return Math.max(1000, Math.ceil((max * 1.1) / 1000) * 1000)
}

/** 成交量文案：股 → 万手/手（与后端 formatVolumeText 口径一致，图表 tooltip 用） */
function formatVolumeText(volumeShares) {
  const v = Number(volumeShares)
  if (!Number.isFinite(v) || v <= 0) return '-'
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}万手`
  if (v >= 100) return `${(v / 100).toFixed(0)}手`
  return `${v}股`
}

/**
 * 把本轮快照的持股数前向填充到日K日期（纯前向填充，不做插值）
 * 首个快照之前返回 null——那段时间没有快照依据，不臆造股数
 * @param {Array} klines 日K数组（date 为 YYYY-MM-DD）
 * @param {Array} snaps 已排序的本轮快照
 * @returns {Array<number|null>}
 */
function forwardFillQuantity(klines, snaps) {
  const sorted = snaps.slice().sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate))
  let cursor = -1
  return klines.map((k) => {
    const date = (k.date || '').slice(0, 10)
    while (cursor + 1 < sorted.length && (sorted[cursor + 1].snapshotDate || '').slice(0, 10) <= date) {
      cursor += 1
    }
    return cursor >= 0 ? Number(sorted[cursor].quantity) || 0 : null
  })
}

/**
 * 计算移动平均持股数：窗口必须满 N 个有效交易日，避免把不足周期的均值标成 N 日均。
 * 窗口内只要存在 null（首轮首个快照之前）就不输出均值，不把无依据日期按 0 参与平均。
 * @param {Array<number|null>} values 按交易日排列的持股数
 * @param {number} period 平均周期（交易日）
 * @returns {Array<number|null>}
 */
function calcQuantityMovingAverage(values, period) {
  const days = QUANTITY_AVG_DAY_OPTIONS.includes(Number(period)) ? Number(period) : 3
  return values.map((_, index) => {
    if (index + 1 < days) return null
    const window = values.slice(index - days + 1, index + 1)
    if (window.some((value) => value == null || !Number.isFinite(Number(value)))) return null
    const sum = window.reduce((total, value) => total + Number(value), 0)
    return Math.round((sum / days) * 100) / 100
  })
}

/**
 * 将交易日序列上的均值映射到快照日：非交易日上传的快照取此前最近交易日。
 * 日K与快照均为升序，使用单游标线性匹配。
 */
function mapTradingValuesToSnapshots(klines, dailyValues, snaps) {
  let cursor = -1
  return snaps.map((snap) => {
    const date = (snap.snapshotDate || '').slice(0, 10)
    while (cursor + 1 < klines.length && (klines[cursor + 1].date || '').slice(0, 10) <= date) {
      cursor += 1
    }
    return cursor >= 0 ? dailyValues[cursor] ?? null : null
  })
}

/** 平均持股数最多保留两位小数；tooltip 与图表数据使用同一精度 */
function formatAverageQuantity(value) {
  if (value == null) return '-'
  return `${Math.round((Number(value) || 0) * 100) / 100}股`
}

/**
 * @param {Object} params
 * @param {import('vue').Ref<string>|string} params.stockCode - 股票代码（日K数据源）
 * @param {import('vue').Ref<Array>|Array} params.snapshots - 快照历史（holding_snapshots）
 * @param {import('vue').Ref<string>|string} [params.startDate] - 本轮开仓日期（仅保留本轮快照）
 * @param {import('vue').Ref<number|null>|number|null} params.costPrice - 成本价
 * @param {import('vue').Ref<number|null>|number|null} params.quantity - 持仓数量
 * @param {import('vue').Ref<number|null>|number|null} params.warningPrice - 警戒价
 * @param {import('vue').Ref<number|null>|number|null} params.withdrawalPrice - 撤离价
 * @param {import('vue').Ref<number>|number} params.chartDisplayDays - 盈亏模式默认显示条数
 * @param {import('vue').Ref<object>|object} params.prefs - 展示偏好（mode/volume/ma3/ma8/boll/refs/quantity）
 * @returns {{ klineLoading, chartOption, hasSnapshot, resetZoom, setZoom, priceDigits }}
 */
export function useReviewOverviewChart(params) {
  const {
    stockCode, snapshots, startDate, costPrice, quantity,
    warningPrice, withdrawalPrice, chartDisplayDays, prefs,
  } = params

  /** 统一解包 ref/原始值（与 useHoldingTrendCharts 惯例一致） */
  const unwrap = (v) => (v && typeof v === 'object' && 'value' in v ? unref(v) : v)

  const stockCodeValue = computed(() => (unwrap(stockCode) || '').toString())
  const priceDigits = computed(() => getPriceDigits(stockCodeValue.value))

  /** 本轮快照（与盈亏趋势图同一过滤口径） */
  const roundSnapshots = computed(() => filterRoundSnapshots(unwrap(snapshots), unwrap(startDate)))

  /** 盈亏维度可用性：至少 2 条本轮快照才有线段可画 */
  const hasSnapshot = computed(() => roundSnapshots.value.length >= 2)

  /* ========== 日K数据 ========== */

  const klineData = ref([])
  const klineLoading = ref(false)

  /**
   * 价格/盈亏两种维度的缩放区间分开存（category 轴口径不同：交易日 vs 快照日），
   * 切换维度各自记住自己的窗口，切回来仍是上次缩放位置
   */
  const zoomByMode = ref({ price: null, pnl: null })

  /** 实际生效维度：偏好为盈亏但无快照时回落到价格，缩放也按实际维度存取 */
  const activeMode = computed(() => (unwrap(prefs)?.mode === 'pnl' && hasSnapshot.value ? 'pnl' : 'price'))

  async function loadKline() {
    const code = stockCodeValue.value
    if (!code) {
      klineData.value = []
      return
    }
    klineLoading.value = true
    try {
      const res = await getStockKline(code, 320)
      klineData.value = res.data?.klines || []
    } catch (e) {
      // K线失败只影响主图，不阻断复盘流程
      console.error('获取K线数据失败', e)
      klineData.value = []
    } finally {
      klineLoading.value = false
    }
  }

  // 切股时清空两种维度的缩放状态并重新拉取（首次进入立即执行）
  watch(stockCodeValue, () => {
    zoomByMode.value = { price: null, pnl: null }
    loadKline()
  }, { immediate: true })

  /* ========== dataZoom 状态 ========== */

  /**
   * 接收 ECharts datazoom 事件，记住用户缩放位置，指标勾选/切维度重建 option 时不跳回默认
   * 统一用 start/end 百分比而非 startValue/endValue：滚轮缩放（inside）事件里通常只有百分比，
   * 用索引存会漏记，导致重建 option 后缩放丢失
   */
  function setZoom(eventParams) {
    const p = Array.isArray(eventParams)
      ? eventParams[0]
      : (eventParams?.batch?.[0] || eventParams)
    if (!p) return
    if (typeof p.start !== 'number' || typeof p.end !== 'number') return
    zoomByMode.value = {
      ...zoomByMode.value,
      [activeMode.value]: { start: p.start, end: p.end },
    }
  }

  /** 清空缩放（切股时调用；维度切换不再清空，各维度各自记忆） */
  function resetZoom() {
    zoomByMode.value = { price: null, pnl: null }
  }

  /** 解析缩放区间（百分比）：记住的区间合法才复用，否则按默认显示条数换算成百分比窗口 */
  function resolveZoom(length, defaultStart) {
    const z = zoomByMode.value[activeMode.value]
    if (z && z.start >= 0 && z.end <= 100 && z.start < z.end) {
      return { start: z.start, end: z.end }
    }
    const total = Math.max(length, 1)
    return { start: (Math.max(0, defaultStart) / total) * 100, end: 100 }
  }

  /* ========== 价格模式 ========== */

  function buildPriceOption(p) {
    const data = klineData.value
    if (!data || data.length < 2) return null

    const cp = unwrap(costPrice)
    const wp = unwrap(warningPrice)
    const wdp = unwrap(withdrawalPrice)
    const digits = priceDigits.value

    const showVolume = p.volume !== false
    const showMa3 = !!p.ma3
    const showMa8 = !!p.ma8
    const showBoll = !!p.boll
    const showRefs = p.refs !== false
    const showQty = p.quantity !== false
    const avgDays = QUANTITY_AVG_DAY_OPTIONS.includes(Number(p.quantityAvgDays))
      ? Number(p.quantityAvgDays)
      : 3

    // 只在勾选时才计算指标，避免每次重建 option 都跑一遍全量指标
    const boll = showBoll ? calcTechIndicators(data).boll : null
    const { ma3, ma8 } = (showMa3 || showMa8) ? calcMa3Ma8(data) : { ma3: [], ma8: [] }

    const categoryDates = data.map((k) => k.date.slice(5)) // MM-DD
    const right = showQty ? LAYOUT.rightQty : LAYOUT.right
    const mainHeight = showVolume ? LAYOUT.mainHeightVolume : LAYOUT.mainHeight

    const grids = [{ left: LAYOUT.left, right, top: LAYOUT.top, height: mainHeight }]
    const xAxis = [{
      type: 'category',
      data: categoryDates,
      gridIndex: 0,
      axisLabel: { show: !showVolume },
      axisTick: { show: !showVolume },
    }]
    const yAxis = [{
      type: 'value',
      scale: true,
      gridIndex: 0,
      splitNumber: 4,
      axisLabel: { formatter: (v) => `¥${v.toFixed(digits)}` },
    }]

    // 股数序列：日K日期上前向填充，首个快照前为 null；均值再按交易日滚动计算
    const qtyValues = showQty ? forwardFillQuantity(data, roundSnapshots.value) : []
    const avgQtyValues = showQty ? calcQuantityMovingAverage(qtyValues, avgDays) : []
    if (showQty) {
      yAxis.push({
        type: 'value',
        gridIndex: 0,
        position: 'right',
        name: '持有股数',
        nameTextStyle: { fontSize: 11, color: '#409eff', padding: [0, 0, 4, 0] },
        min: 0,
        max: quantityAxisMax(qtyValues),
        splitNumber: 3,
        axisLabel: {
          color: '#409eff',
          formatter: (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : `${v}`),
        },
        splitLine: { show: false },
      })
    }

    /** 水平参考线：成本/警戒/撤离，统一走 line series 便于整体显隐 */
    const refSeries = []
    if (showRefs && cp != null && Number.isFinite(Number(cp))) {
      refSeries.push({
        name: '成本价',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: data.map(() => Number(cp)),
        lineStyle: { color: '#909399', type: 'dashed', width: 1 },
        symbol: 'none',
        tooltip: { show: false },
      })
    }
    if (showRefs && wp != null && Number.isFinite(Number(wp))) {
      refSeries.push({
        name: '警戒价',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: data.map(() => Number(wp)),
        lineStyle: { color: '#e6a23c', type: 'dashed', width: 2 },
        symbol: 'none',
        tooltip: { show: false },
      })
    }
    if (showRefs && wdp != null && Number.isFinite(Number(wdp))) {
      refSeries.push({
        name: '撤离价',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: data.map(() => Number(wdp)),
        lineStyle: { color: '#f56c6c', type: 'solid', width: 2 },
        symbol: 'none',
        tooltip: { show: false },
      })
    }

    const series = [
      {
        name: '日K',
        type: 'candlestick',
        xAxisIndex: 0,
        yAxisIndex: 0,
        // ECharts candlestick 数据顺序：开盘、收盘、最低、最高
        data: data.map((k) => [k.open, k.close, k.low, k.high]),
        itemStyle: {
          color: '#f56c6c',
          color0: '#67c23a',
          borderColor: '#f56c6c',
          borderColor0: '#67c23a',
        },
      },
      ...refSeries,
    ]

    if (showBoll && boll) {
      series.push(
        {
          name: 'BOLL上轨',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: boll.upper,
          symbol: 'none',
          lineStyle: { color: 'rgba(230,162,60,0.75)', type: 'dashed', width: 1 },
        },
        {
          name: 'BOLL中轨',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: boll.mid,
          symbol: 'none',
          lineStyle: { color: 'rgba(64,158,255,0.75)', type: 'solid', width: 1 },
        },
        {
          name: 'BOLL下轨',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: boll.lower,
          symbol: 'none',
          lineStyle: { color: 'rgba(103,194,58,0.75)', type: 'dashed', width: 1 },
        },
      )
    }

    // 38战法均线：MA3 橙 / MA8 蓝（各自独立勾选）
    if (showMa3) {
      series.push({
        name: 'MA3',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: ma3,
        symbol: 'none',
        lineStyle: { color: '#e6a23c', type: 'solid', width: 1 },
      })
    }
    if (showMa8) {
      series.push({
        name: 'MA8',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: ma8,
        symbol: 'none',
        lineStyle: { color: '#409eff', type: 'solid', width: 1 },
      })
    }

    // 成交量副图：独立 grid，红涨绿跌
    if (showVolume) {
      grids.push({ left: LAYOUT.left, right, top: LAYOUT.volumeTop, height: LAYOUT.volumeHeight })
      xAxis.push({
        type: 'category',
        data: categoryDates,
        gridIndex: 1,
        axisLabel: { rotate: 45, fontSize: 10 },
        axisTick: { show: true },
      })
      // 78px 高度放不下多档刻度，只留轴线，成交额看 tooltip
      yAxis.push({
        type: 'value',
        gridIndex: 1,
        splitNumber: 1,
        axisLabel: { show: false },
        splitLine: { lineStyle: { type: 'dashed', color: '#f0f2f5' } },
      })
      const volumeAxisIndex = yAxis.length - 1
      series.push({
        name: '成交量',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: volumeAxisIndex,
        data: data.map((k) => {
          const v = Number(k.volume)
          if (!Number.isFinite(v) || v <= 0) return null
          return {
            value: v,
            itemStyle: { color: k.close >= k.open ? 'rgba(245,108,108,0.7)' : 'rgba(103,194,58,0.7)' },
          }
        }),
        barWidth: '55%',
      })
    }

    // 持有股数：右轴，step:'end' 阶梯线表达「加减仓之间股数不变」
    if (showQty) {
      series.push({
        name: '持有股数',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 1,
        data: qtyValues,
        step: 'end',
        smooth: false,
        connectNulls: false,
        symbol: 'circle',
        symbolSize: 4,
        lineStyle: { color: '#409eff', width: 1.6 },
        itemStyle: { color: '#409eff' },
      })
      series.push({
        name: `平均持股${avgDays}天`,
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 1,
        data: avgQtyValues,
        step: false,
        smooth: false,
        connectNulls: false,
        symbol: 'none',
        lineStyle: { color: '#722ed1', type: 'dashed', width: 1.6 },
        itemStyle: { color: '#722ed1' },
      })
    }

    const zoomRange = resolveZoom(data.length, data.length - DEFAULT_PRICE_BARS)
    const zoomAxisIndexes = showVolume ? [0, 1] : [0]

    return {
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: (ps) => {
          const arr = Array.isArray(ps) ? ps : [ps]
          const index = arr[0]?.dataIndex
          const item = data[index]
          if (!item) return ''
          const color = item.close >= item.open ? '#f56c6c' : '#67c23a'
          const lines = [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${item.date}</div>`,
            `<div>开：<b>${item.open.toFixed(digits)}</b>　收：<b style="color:${color}">${item.close.toFixed(digits)}</b></div>`,
            `<div>高：${item.high.toFixed(digits)}　低：${item.low.toFixed(digits)}</div>`,
          ]
          if (showVolume) lines.push(`<div>成交量：${formatVolumeText(item.volume)}</div>`)
          if (showQty) {
            const q = qtyValues[index]
            lines.push(`<div>持有股数：<b style="color:#409eff">${q == null ? '-' : `${q}股`}</b></div>`)
            lines.push(`<div>平均持股${avgDays}天：<b style="color:#722ed1">${formatAverageQuantity(avgQtyValues[index])}</b></div>`)
          }
          return lines.join('')
        },
      },
      legend: { show: false },
      grid: grids,
      dataZoom: [
        { type: 'inside', xAxisIndex: zoomAxisIndexes, ...zoomRange },
        {
          type: 'slider',
          xAxisIndex: zoomAxisIndexes,
          ...zoomRange,
          height: 16,
          bottom: 6,
          borderColor: '#dcdfe6',
        },
      ],
      xAxis,
      yAxis,
      series,
    }
  }

  /* ========== 盈亏模式 ========== */

  function buildPnlOption(p) {
    const sorted = roundSnapshots.value
    if (sorted.length < 2) return null

    const cp = unwrap(costPrice)
    const qty = unwrap(quantity)
    const digits = priceDigits.value
    const showQty = p.quantity !== false
    const showRefs = p.refs !== false
    const avgDays = QUANTITY_AVG_DAY_OPTIONS.includes(Number(p.quantityAvgDays))
      ? Number(p.quantityAvgDays)
      : 3

    const pnlValues = sorted.map((s) => Number(s.unrealizedPnl) || 0)
    const { warningPnl, withdrawalPnl } = calcPnlReferenceLines({
      costPrice: cp,
      quantity: qty,
      warningPrice: unwrap(warningPrice),
      withdrawalPrice: unwrap(withdrawalPrice),
    })

    // Y 轴范围：盈亏序列 + 参考线 + 零轴，留 12% 余量
    const bounds = [0, ...pnlValues]
    if (showRefs && warningPnl != null) bounds.push(warningPnl)
    if (showRefs && withdrawalPnl != null) bounds.push(withdrawalPnl)
    const yMin = Math.min(...bounds)
    const yMax = Math.max(...bounds)
    const rawRange = Math.max(yMax - yMin, 1)
    const pad = rawRange * 0.12 || 100
    // 取 1/2/5×10^n 的整步长：ECharts 自动分档会产生 1351 这类碎值刻度，
    // 底部还会出现两个万级标签互相压字；固定 interval 后刻度整齐且间距足够
    const niceStep = (value) => {
      const exp = Math.floor(Math.log10(value))
      const base = 10 ** exp
      const n = value / base
      const factor = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
      return factor * base
    }
    const step = niceStep((rawRange + pad * 2) / 4)
    const axisMin = Math.floor((yMin - pad) / step) * step
    const axisMax = Math.ceil((yMax + pad) / step) * step

    const quantityValues = sorted.map((s) => Number(s.quantity) || 0)
    // 与价格模式保持「最近N个交易日」口径；K线不可用时才退化为最近N条快照均值
    let avgQuantityValues = []
    if (showQty) {
      if (klineData.value.length) {
        const dailyQty = forwardFillQuantity(klineData.value, sorted)
        const dailyAvg = calcQuantityMovingAverage(dailyQty, avgDays)
        avgQuantityValues = mapTradingValuesToSnapshots(klineData.value, dailyAvg, sorted)
      } else {
        avgQuantityValues = calcQuantityMovingAverage(quantityValues, avgDays)
      }
    }
    const right = showQty ? LAYOUT.rightQty : LAYOUT.right

    // 亏损绿 / 盈利红分段着色（阈值 0：盈亏模式下左轴本身就是金额）
    const series = buildSplitColorSeries(pnlValues, 0, '盈亏')
    // 零轴线单独一条，避免挂在某段 series 上时因该段全 null 而不渲染
    series.push({
      name: '零轴',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: pnlValues.map(() => 0),
      symbol: 'none',
      silent: true,
      tooltip: { show: false },
      lineStyle: { color: '#c0c4cc', type: 'dashed', width: 1 },
    })

    if (showRefs && warningPnl != null) {
      series.push({
        name: '警戒线',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: sorted.map(() => warningPnl),
        symbol: 'none',
        tooltip: { show: false },
        lineStyle: { color: '#e6a23c', type: 'dashed', width: 2 },
      })
    }
    if (showRefs && withdrawalPnl != null) {
      series.push({
        name: '撤离线',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: sorted.map(() => withdrawalPnl),
        symbol: 'none',
        tooltip: { show: false },
        lineStyle: { color: '#f56c6c', type: 'solid', width: 2 },
      })
    }
    if (showQty) {
      series.push({
        name: '持有股数',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 1,
        data: quantityValues,
        step: 'end',
        smooth: false,
        symbol: 'circle',
        symbolSize: 4,
        lineStyle: { color: '#409eff', width: 1.6 },
        itemStyle: { color: '#409eff' },
      })
      series.push({
        name: `平均持股${avgDays}天`,
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 1,
        data: avgQuantityValues,
        step: false,
        smooth: false,
        connectNulls: false,
        symbol: 'none',
        lineStyle: { color: '#722ed1', type: 'dashed', width: 1.6 },
        itemStyle: { color: '#722ed1' },
      })
    }

    const yAxis = [{
      type: 'value',
      gridIndex: 0,
      min: axisMin,
      max: axisMax,
      interval: step,
      axisLabel: {
        formatter: (v) => (Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(2)}万` : v.toFixed(0)),
      },
    }]
    if (showQty) {
      yAxis.push({
        type: 'value',
        gridIndex: 0,
        position: 'right',
        name: '持有股数',
        nameTextStyle: { fontSize: 11, color: '#409eff', padding: [0, 0, 4, 0] },
        min: 0,
        max: quantityAxisMax(quantityValues),
        splitNumber: 3,
        axisLabel: {
          color: '#409eff',
          formatter: (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : `${v}`),
        },
        splitLine: { show: false },
      })
    }

    const visible = Number(unwrap(chartDisplayDays)) || 30
    const zoomRange = resolveZoom(sorted.length, sorted.length - visible)

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (ps) => {
          const arr = Array.isArray(ps) ? ps : [ps]
          const index = arr[0]?.dataIndex
          const snap = sorted[index]
          if (!snap) return ''
          const pnl = Number(snap.unrealizedPnl) || 0
          const pnlColor = pnl >= 0 ? '#f56c6c' : '#67c23a'
          const dayCost = Number(snap.costPrice)
          const lines = [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${(snap.snapshotDate || '').slice(0, 10)}</div>`,
            `<div>盈亏：<b style="color:${pnlColor}">${formatMoney(pnl)}</b></div>`,
            `<div>价格：${formatPrice(snap.latestPrice, stockCodeValue.value)}</div>`,
            `<div>当日成本：${Number.isFinite(dayCost) ? `¥${dayCost.toFixed(digits)}` : '-'}</div>`,
          ]
          if (showQty) {
            lines.push(`<div>持有股数：<b style="color:#409eff">${snap.quantity ?? 0}股</b></div>`)
            lines.push(`<div>平均持股${avgDays}天：<b style="color:#722ed1">${formatAverageQuantity(avgQuantityValues[index])}</b></div>`)
          }
          return lines.join('')
        },
      },
      legend: { show: false },
      grid: [{ left: LAYOUT.left, right, top: LAYOUT.top, height: LAYOUT.mainHeight }],
      dataZoom: [
        { type: 'inside', xAxisIndex: [0], ...zoomRange },
        {
          type: 'slider',
          xAxisIndex: [0],
          ...zoomRange,
          height: 16,
          bottom: 6,
          borderColor: '#dcdfe6',
        },
      ],
      xAxis: {
        type: 'category',
        data: sorted.map((s) => s.snapshotDate.slice(5)),
        axisLabel: { rotate: 45, fontSize: 11 },
      },
      yAxis,
      series,
    }
  }

  /* ========== 对外 option ========== */

  const chartOption = computed(() => {
    const p = unwrap(prefs) || {}
    // 无快照时即使偏好是盈亏模式，也回落到价格模式（维度按钮在组件里同步置灰）
    const mode = p.mode === 'pnl' && hasSnapshot.value ? 'pnl' : 'price'
    return mode === 'pnl' ? buildPnlOption(p) : buildPriceOption(p)
  })

  return {
    klineLoading,
    chartOption,
    hasSnapshot,
    priceDigits,
    resetZoom,
    setZoom,
  }
}
