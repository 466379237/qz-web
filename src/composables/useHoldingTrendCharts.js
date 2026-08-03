/**
 * useHoldingTrendCharts 持仓趋势图表共享 Composable
 * 提供「K线图（股价趋势）」和「盈亏趋势图」的 ECharts option 计算
 * 供 holding-detail 页面和 PersonalReview 页面共用，实现"改一处两边同步"
 */
import { ref, computed, unref, watch } from 'vue'
import { formatMoney } from '@/utils/format'
import { getStockKline } from '@/api/stockKline'

/**
 * @param {Object} params
 * @param {import('vue').Ref<Array>|Array} params.snapshots - 快照历史数组（holding_snapshots 原始数据）
 * @param {import('vue').Ref<string>|string} params.stockCode - 股票代码（K线图数据源，东方财富日K）
 * @param {import('vue').Ref<number|null>|number|null} params.costPrice - 成本价
 * @param {import('vue').Ref<number|null>|number|null} params.quantity - 持仓数量
 * @param {import('vue').Ref<number|null>|number|null} params.warningPrice - 警戒价格
 * @param {import('vue').Ref<number|null>|number|null> params.withdrawalPrice - 撤离价格
 * @param {import('vue').Ref<boolean|null>|boolean|null> params.isProfit - 是否盈利模式
 * @returns {{ sortedSnapshots: import('vue').ComputedRef, visibleCount: import('vue').Ref<number>, drawdownChartOption: import('vue').ComputedRef, klineData: import('vue').Ref, klineLoading: import('vue').Ref<boolean>, klineOption: import('vue').ComputedRef }}
 */
export function useHoldingTrendCharts(params) {
  const {
    snapshots,
    stockCode,
    costPrice,
    quantity,
    warningPrice,
    withdrawalPrice,
    isProfit,
  } = params

  /** 统一解包 ref/原始值（兼容 ref 和裸值两种传参方式） */
  const unwrap = (v) => (v && typeof v === 'object' && 'value' in v ? unref(v) : v)

  /* ========== 数据预处理 ========== */

  /** 按日期升序排序的快照数据（过滤 unrealizedPnl 为空） */
  const sortedSnapshots = computed(() => {
    const list = unwrap(snapshots) || []
    return [...list]
      .filter(s => s.unrealizedPnl != null)
      .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate))
  })

  /** 图表可见数据点数量（默认显示最近 5 条） */
  const visibleCount = ref(5)

  /* ========== K线图（股价趋势，东方财富日K） ========== */

  /** 股票代码（统一解包，兼容 ref/裸值；空串时不加载） */
  const stockCodeValue = computed(() => (unwrap(stockCode) || '').toString())

  /** K线数据（东方财富日K OHLC） */
  const klineData = ref([])
  /** K线加载状态 */
  const klineLoading = ref(false)

  /** 加载股票K线数据（stockCode 变化时自动重新拉取） */
  async function loadKline() {
    const code = stockCodeValue.value
    if (!code) {
      klineData.value = []
      return
    }
    klineLoading.value = true
    try {
      const res = await getStockKline(code)
      klineData.value = res.data?.klines || []
    } catch (e) {
      // K线获取失败仅显示空态，不影响页面其他功能
      console.error('获取K线数据失败', e)
      klineData.value = []
    } finally {
      klineLoading.value = false
    }
  }

  // 股票切换时自动重新加载K线（首次进入立即加载一次）
  watch(stockCodeValue, loadKline, { immediate: true })

  /* ========== 盈亏趋势图 ========== */

  /** 盈亏趋势图 option */
  const drawdownChartOption = computed(() => {
    const sorted = sortedSnapshots.value
    if (sorted.length < 2) return null

    // 计算 dataZoom 起始位置：默认只显示后 visibleCount 条
    const dataZoomStart = Math.max(0, ((sorted.length - visibleCount.value) / sorted.length) * 100)
    const dataZoomEnd = 100

    // 计算最高盈利（用于参考线基准和 Y 轴范围）
    const pnlValues = sorted.map(s => s.unrealizedPnl ?? 0)
    const maxPnl = Math.max(...pnlValues)

    // 找出最高盈利对应的快照（用于 tooltip 展示金额和对应时间）
    const maxPnlIndex = pnlValues.indexOf(maxPnl)
    const maxPnlSnap = sorted[maxPnlIndex]

    // 计算参考线位置：与后端 calculateProfitMetrics 逻辑保持一致
    // 后端已计算好 warningPrice/withdrawalPrice（含缓冲区阈值双分支逻辑），
    // 前端将其转换为盈亏金额（Y 轴单位），保证图表参考线与后端数据完全一致
    //   warningPnl = (warningPrice - costPrice) × quantity
    //   withdrawalPnl = (withdrawalPrice - costPrice) × quantity
    let warningPnl
    let withdrawalPnl

    const wp = unwrap(warningPrice)
    const wdp = unwrap(withdrawalPrice)
    const cp = unwrap(costPrice)
    const qty = unwrap(quantity)

    if (wp != null && cp != null && qty) {
      warningPnl = (Number(wp) - Number(cp)) * Number(qty)
    }
    if (wdp != null && cp != null && qty) {
      withdrawalPnl = (Number(wdp) - Number(cp)) * Number(qty)
    }

    // 判定模式：优先使用后端 isProfit 字段（highestProfit >= profit_buffer_threshold 时由后端显式标记）
    // 盈利模式下 warningPnl = highestProfit × 0.6 >= 0
    // 亏损模式下 warningPnl = -totalCost × 0.4 < 0
    // 兜底：isProfit 未传入时，maxPnl <= 0（无正向盈利）即判定为亏损模式，不依赖 warningPnl
    const profitFlag = unwrap(isProfit)
    const isLossMode = profitFlag != null
      ? !profitFlag
      : !(maxPnl > 0)

    // 亏损模式下使用价格序列作为 Y 轴数据，盈利模式使用盈亏序列
    const priceValues = sorted.map(s => Number(s.latestPrice) || 0)
    const seriesData = isLossMode ? priceValues : pnlValues

    // 计算 Y 轴范围，为参考线标签留出空间
    let yMin, yMax
    if (isLossMode) {
      // 亏损模式：基于价格序列 + 警戒价/撤离价
      const minPrice = Math.min(...priceValues)
      const maxPrice = Math.max(...priceValues)
      const allPrices = [minPrice, maxPrice]
      if (wp != null) allPrices.push(Number(wp))
      if (wdp != null) allPrices.push(Number(wdp))
      yMin = Math.min(...allPrices)
      yMax = Math.max(...allPrices)
    } else {
      // 盈利模式：基于盈亏序列 + 警戒盈亏/撤离盈亏
      const minPnl = Math.min(...pnlValues)
      const allLineValues = [minPnl, maxPnl]
      if (warningPnl != null) allLineValues.push(warningPnl)
      if (withdrawalPnl != null) allLineValues.push(withdrawalPnl)
      yMin = Math.min(...allLineValues)
      yMax = Math.max(...allLineValues)
    }
    const yPadding = (yMax - yMin) * 0.15 || Math.abs(yMax - yMin) * 0.15 || 100

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params) => {
          if (!params || params.length === 0) return ''
          const param = params[0]
          const index = param.dataIndex
          const snap = sorted[index]
          if (!snap) return ''
          const pnl = snap.unrealizedPnl ?? 0
          const pnlColor = pnl >= 0 ? '#67c23a' : '#f56c6c'
          const price = Number(snap.latestPrice) || 0
          // 最高盈利信息（只要存在快照即展示，亏损模式下也显示历史最好表现）
          let maxProfitLine = ''
          if (maxPnlSnap) {
            const maxPnlDate = (maxPnlSnap.snapshotDate || '').slice(0, 10)
            const maxPnlColor = '#e6a23c'
            maxProfitLine = `<div>最高盈利：<b style="color:${maxPnlColor}">${formatMoney(maxPnl)}</b></div><div>最高盈利日期：${maxPnlDate}</div>`
          }

          if (isLossMode) {
            // 亏损模式：以价格为主信息（Y 轴显示价格）
            return [
              `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${(snap.snapshotDate || '').slice(0, 10)}</div>`,
              `<div>价格：<b style="color:#409eff">¥${price.toFixed(3)}</b></div>`,
              `<div>盈亏：${formatMoney(pnl)}</div>`,
              maxProfitLine,
              `<div>成本价：${formatMoney(snap.costPrice ?? 0)}</div>`,
              `<div>数量：${snap.quantity ?? 0}股</div>`,
            ].join('')
          }

          // 盈利模式：保持原逻辑（盈亏为主信息）
          return [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${(snap.snapshotDate || '').slice(0, 10)}</div>`,
            `<div>盈亏：<b style="color:${pnlColor}">${formatMoney(pnl)}</b></div>`,
            maxProfitLine,
            `<div>价格：${formatMoney(snap.latestPrice ?? 0)}</div>`,
            `<div>成本价：${formatMoney(snap.costPrice ?? 0)}</div>`,
            `<div>数量：${snap.quantity ?? 0}股</div>`,
          ].join('')
        },
      },
      grid: { left: '3%', right: '4%', bottom: '10%', containLabel: true },
      dataZoom: [
        { type: 'inside' },
        {
          type: 'slider',
          start: dataZoomStart,
          end: dataZoomEnd,
          height: 16,
          bottom: 4,
          borderColor: '#dcdfe6',
        },
      ],
      xAxis: {
        type: 'category',
        data: sorted.map(s => s.snapshotDate.slice(5)), // MM-DD
        axisLabel: { rotate: 45, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        min: yMin - yPadding,
        max: yMax + yPadding,
        axisLabel: {
          formatter: (v) => {
            if (isLossMode) {
              // 亏损模式：Y 轴显示价格
              return `¥${v.toFixed(2)}`
            }
            // 盈利模式：Y 轴显示盈亏金额
            if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(2)}万`
            return v.toFixed(0)
          },
        },
      },
      series: [{
        data: seriesData,
        type: 'line',
        smooth: true,
        // 亏损模式绿色（A 股亏损色），盈利模式红色
        lineStyle: { color: isLossMode ? '#67c23a' : '#f56c6c', width: 2 },
        itemStyle: { color: isLossMode ? '#67c23a' : '#f56c6c' },
        areaStyle: {
          color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: isLossMode
              ? [{ offset: 0, color: 'rgba(103,194,58,0.3)' }, { offset: 1, color: 'rgba(103,194,58,0.02)' }]
              : [{ offset: 0, color: 'rgba(245,108,108,0.3)' }, { offset: 1, color: 'rgba(245,108,108,0.02)' }]
          }
        },
        // 参考线：警戒线（橙色虚线）+ 撤离线（红色实线）
        // 亏损模式用价格值作为 Y 值，盈利模式用盈亏金额
        markLine: {
          silent: true,
          data: [
            ...(warningPnl != null ? [{
              yAxis: isLossMode ? Number(wp) : warningPnl,
              lineStyle: { color: '#e6a23c', type: 'dashed', width: 2 },
              label: {
                formatter: isLossMode ? `警戒 ¥${Number(wp).toFixed(3)}` : `警戒 ${formatMoney(warningPnl)}`,
                color: '#e6a23c',
                fontSize: 11,
              },
            }] : []),
            ...(withdrawalPnl != null ? [{
              yAxis: isLossMode ? Number(wdp) : withdrawalPnl,
              lineStyle: { color: '#f56c6c', type: 'solid', width: 2 },
              label: {
                formatter: isLossMode ? `撤离 ¥${Number(wdp).toFixed(3)}` : `撤离 ${formatMoney(withdrawalPnl)}`,
                color: '#f56c6c',
                fontSize: 11,
              },
            }] : []),
          ],
        },
      }],
    }
  })

  /* ========== K线图 option ========== */

  /**
   * K线图（蜡烛图）option
   * 数据源：东方财富日K OHLC（红涨绿跌，A股惯例）
   * 参考线显示成本价，dataZoom 默认聚焦最近 30 根
   */
  const klineOption = computed(() => {
    const data = klineData.value
    if (!data || data.length < 2) return null

    const cp = unwrap(costPrice)
    // 默认只显示最近 30 根，剩余通过 dataZoom 滚动查看
    const zoomVisible = 30
    const dataZoomStart = Math.max(0, ((data.length - zoomVisible) / data.length) * 100)

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: (params) => {
          if (!params || params.length === 0) return ''
          const item = data[params[0].dataIndex]
          if (!item) return ''
          const changeColor = item.close >= item.open ? '#f56c6c' : '#67c23a'
          return [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${item.date}</div>`,
            `<div>开盘：<b>${item.open.toFixed(2)}</b></div>`,
            `<div>收盘：<b style="color:${changeColor}">${item.close.toFixed(2)}</b></div>`,
            `<div>最高：${item.high.toFixed(2)}</div>`,
            `<div>最低：${item.low.toFixed(2)}</div>`,
            `<div>成交量：${formatMoney(item.volume)}</div>`,
          ].join('')
        },
      },
      grid: { left: '3%', right: '4%', bottom: '10%', containLabel: true },
      dataZoom: [
        { type: 'inside' },
        {
          type: 'slider',
          start: dataZoomStart,
          end: 100,
          height: 16,
          bottom: 4,
          borderColor: '#dcdfe6',
        },
      ],
      xAxis: {
        type: 'category',
        data: data.map(k => k.date.slice(5)),  // MM-DD
        axisLabel: { rotate: 45, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { formatter: (v) => `¥${v.toFixed(2)}` },
      },
      series: [{
        type: 'candlestick',
        // ECharts candlestick 数据顺序：开盘、收盘、最低、最高
        data: data.map(k => [k.open, k.close, k.low, k.high]),
        // 红涨绿跌（A股惯例）：color=阳线红，color0=阴线绿
        itemStyle: {
          color: '#f56c6c',
          color0: '#67c23a',
          borderColor: '#f56c6c',
          borderColor0: '#67c23a',
        },
        // 参考线：成本价
        markLine: {
          silent: true,
          symbol: 'none',
          data: [{
            yAxis: Number(cp) || 0,
            lineStyle: { color: '#909399', type: 'dashed', width: 1 },
            label: { formatter: '成本', color: '#909399', fontSize: 11 },
          }],
        },
      }],
    }
  })

  return {
    sortedSnapshots,
    visibleCount,
    drawdownChartOption,
    klineData,
    klineLoading,
    klineOption,
  }
}
