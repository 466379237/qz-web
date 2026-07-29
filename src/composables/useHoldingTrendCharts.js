/**
 * useHoldingTrendCharts 持仓趋势图表共享 Composable
 * 提供「股价趋势图」和「盈亏趋势图」的 ECharts option 计算
 * 供 holding-detail 页面和 PersonalReview 页面共用，实现"改一处两边同步"
 */
import { ref, computed, unref } from 'vue'
import { formatMoney } from '@/utils/format'

/**
 * @param {Object} params
 * @param {import('vue').Ref<Array>|Array} params.snapshots - 快照历史数组（holding_snapshots 原始数据）
 * @param {import('vue').Ref<number|null>|number|null} params.costPrice - 成本价
 * @param {import('vue').Ref<number|null>|number|null} params.quantity - 持仓数量
 * @param {import('vue').Ref<number|null>|number|null} params.warningPrice - 警戒价格
 * @param {import('vue').Ref<number|null>|number|null} params.withdrawalPrice - 撤离价格
 * @param {import('vue').Ref<boolean|null>|boolean|null} params.isProfit - 是否盈利模式
 * @returns {{ sortedSnapshots: import('vue').ComputedRef, visibleCount: import('vue').Ref<number>, drawdownChartOption: import('vue').ComputedRef, stockPriceChartOption: import('vue').ComputedRef }}
 */
export function useHoldingTrendCharts(params) {
  const {
    snapshots,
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
    // 兜底：如果没有 isProfit 字段（旧数据），回退到原有逻辑
    const profitFlag = unwrap(isProfit)
    const isLossMode = profitFlag != null
      ? !profitFlag
      : (warningPnl != null && warningPnl < 0 && !(maxPnl > 0))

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
          // 最高盈利信息（只在存在正向盈利时展示）
          let maxProfitLine = ''
          if (maxPnlSnap && maxPnl > 0) {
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

  /* ========== 股价趋势图 ========== */

  /**
   * 股价趋势图 option
   * 折线显示股价走势，数据点根据 DK 状态着色：
   *   D 状态 = 红色 (#f56c6c)
   *   K 状态 = 绿色 (#67c23a)
   *   未设置 = 灰色 (#909399)
   * 参考线显示成本价
   */
  const stockPriceChartOption = computed(() => {
    const sorted = sortedSnapshots.value
    if (sorted.length < 2) return null

    // 数据点颜色：根据 dkStatus 着色（遵循 A 股颜色惯例：D=红 / K=绿）
    const pieceColors = sorted.map(s => {
      if (s.dkStatus === 'D') return '#f56c6c'  // 红
      if (s.dkStatus === 'K') return '#67c23a'  // 绿
      return '#909399'  // 灰（未设置）
    })

    const cp = unwrap(costPrice)

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params) => {
          if (!params || params.length === 0) return ''
          const index = params[0].dataIndex
          const snap = sorted[index]
          if (!snap) return ''
          const price = Number(snap.latestPrice) || 0
          const dkLabel = snap.dkStatus === 'D' ? 'D状态'
            : snap.dkStatus === 'K' ? 'K状态' : '未设置'
          const dkColor = snap.dkStatus === 'D' ? '#f56c6c'
            : snap.dkStatus === 'K' ? '#67c23a' : '#909399'
          return [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${(snap.snapshotDate || '').slice(0, 10)}</div>`,
            `<div>价格：<b style="color:#409eff">¥${price.toFixed(3)}</b></div>`,
            `<div>DK状态：<b style="color:${dkColor}">${dkLabel}</b></div>`,
            `<div>成本价：${formatMoney(snap.costPrice ?? 0)}</div>`,
            `<div>盈亏：${formatMoney(snap.unrealizedPnl ?? 0)}</div>`,
          ].join('')
        },
      },
      grid: { left: '3%', right: '4%', bottom: '10%', containLabel: true },
      xAxis: {
        type: 'category',
        data: sorted.map(s => s.snapshotDate.slice(5)),  // MM-DD
        axisLabel: { rotate: 45, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: (v) => `¥${v.toFixed(2)}` },
      },
      series: [{
        // 每个数据点单独指定颜色（按 DK 状态）
        data: sorted.map((s, i) => ({
          value: Number(s.latestPrice) || 0,
          itemStyle: { color: pieceColors[i] },
        })),
        type: 'line',
        smooth: true,
        // 折线统一使用中性蓝色，突出数据点颜色差异
        lineStyle: { color: '#409eff', width: 2 },
        itemStyle: { color: '#409eff' },
        areaStyle: {
          color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(64,158,255,0.2)' },
              { offset: 1, color: 'rgba(64,158,255,0.02)' }
            ]
          }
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
    stockPriceChartOption,
  }
}
