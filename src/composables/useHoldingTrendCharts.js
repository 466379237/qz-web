/**
 * useHoldingTrendCharts 持仓趋势图表共享 Composable
 * 提供「K线图（股价趋势）」和「盈亏趋势图」的 ECharts option 计算
 * 供 holding-detail 页面和 PersonalReview 页面共用，实现"改一处两边同步"
 */
import { ref, computed, unref, watch } from 'vue'
import { formatMoney, formatPrice, getPriceDigits } from '@/utils/format'
import { getStockKline } from '@/api/stockKline'
import { calcTechIndicators, calcMa3Ma8, calcMa38Indicators } from '@/utils/techIndicators'

/**
 * 解析价格区间文本（如 "9.50-10.00" / "9.50~10.00" / 单个数字）
 * @param {string|null|undefined} text
 * @returns {{ low: number, high: number }|null}
 */
export function parsePriceRange(text) {
  if (text == null || text === '') return null
  const raw = String(text).trim()
  if (!raw) return null

  // 区间分隔符：- 或 ~
  const parts = raw.split(/[-~～]/).map(s => s.trim()).filter(Boolean)
  if (parts.length === 1) {
    const n = Number(parts[0])
    if (!Number.isFinite(n)) return null
    return { low: n, high: n }
  }
  if (parts.length >= 2) {
    const a = Number(parts[0])
    const b = Number(parts[1])
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null
    return { low: Math.min(a, b), high: Math.max(a, b) }
  }
  return null
}

/**
 * 本轮快照过滤 + 排序（纯函数）
 * 与 useHoldingTrendCharts 内部 sortedSnapshots 同一口径，抽出来给个人复盘「合并主图」复用，
 * 避免两套图表对「哪些快照算本轮」出现分歧：
 *  - 过滤 unrealizedPnl 为空的快照（没有盈亏数据无法绘图）
 *  - 传入 startDate 时仅保留 snapshotDate >= startDate 的本轮快照
 *  - 本轮内排除 quantity=0 的清仓记录：其 snapshot_date 是上传时刻的业务日期，
 *    可能晚于本轮开仓日，实际属于上一轮清仓动作
 * @param {Array} list - holding_snapshots 原始数组
 * @param {string} [startDate] - 本轮开仓日期（YYYY-MM-DD，空则不过滤）
 * @returns {Array} 升序快照数组
 */
export function filterRoundSnapshots(list, startDate) {
  const sd = startDate || ''
  return (list || [])
    .filter(s => s.unrealizedPnl != null && (!sd || (s.snapshotDate >= sd && s.quantity > 0)))
    .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate))
}

/**
 * 警戒价 / 撤离价 → 盈亏金额（纯函数）
 * 后端 calculateProfitMetrics 已按缓冲区阈值算好价格，这里只做「价格差 × 持股数」的换算，
 * 保证图表参考线与后端给出的价格完全一致
 * @param {{ costPrice?: number|null, quantity?: number|null, warningPrice?: number|null, withdrawalPrice?: number|null }} params
 * @returns {{ warningPnl: number|undefined, withdrawalPnl: number|undefined }}
 */
export function calcPnlReferenceLines({ costPrice, quantity, warningPrice, withdrawalPrice }) {
  const result = { warningPnl: undefined, withdrawalPnl: undefined }
  if (warningPrice != null && costPrice != null && quantity) {
    result.warningPnl = (Number(warningPrice) - Number(costPrice)) * Number(quantity)
  }
  if (withdrawalPrice != null && costPrice != null && quantity) {
    result.withdrawalPnl = (Number(withdrawalPrice) - Number(costPrice)) * Number(quantity)
  }
  return result
}

/**
 * 盈亏模式判定（纯函数）
 * 优先信后端 isProfit（highestProfit >= profit_buffer_threshold 时显式标记）；
 * 兜底：未传时以「本轮最高盈利是否为正」判断，避免依赖 warningPnl 的符号
 * @param {boolean|null|undefined} isProfit
 * @param {number} maxPnl - 本轮最高盈亏
 * @returns {boolean} true = 亏损模式
 */
export function resolveIsLossMode(isProfit, maxPnl) {
  if (isProfit != null) return !isProfit
  return !(maxPnl > 0)
}

/**
 * 红绿分段着色 series（纯函数）
 * ECharts 5.6 的 visualMap(piecewise) 与 line 组合会抛错，continuous 又只给拐点着色、不切线段，
 * 因此按「区间归属拆成两条同 name 的 series」：区间归属取区间起点（跨零段整体归上一侧），
 * 保证整条线恰好被覆盖一次、无断口；两条 series 同名时 legend 只出现一项、点击可同时隐藏。
 * @param {Array<number>} seriesData - 主序列
 * @param {number} splitThreshold - 分界值（盈亏模式为 0，价格模式为成本价）
 * @param {string} name - series 名称（'价格' / '盈亏'）
 * @returns {Array<object>} 亏损段 + 盈利段两条 series
 */
export function buildSplitColorSeries(seriesData, splitThreshold, name) {
  const runs = []
  for (let i = 0; i < seriesData.length - 1; i++) {
    const isLossRun = seriesData[i] < splitThreshold
    const lastRun = runs[runs.length - 1]
    if (lastRun && lastRun.isLoss === isLossRun) lastRun.end = i + 1
    else runs.push({ isLoss: isLossRun, start: i, end: i + 1 })
  }
  const pick = (isLoss) => seriesData.map((v, i) => (
    runs.some(r => r.isLoss === isLoss && i >= r.start && i <= r.end) ? v : null
  ))
  const colorOf = (isLoss) => (isLoss ? '#67c23a' : '#f56c6c')
  const areaOf = (isLoss) => (isLoss
    ? [{ offset: 0, color: 'rgba(103,194,58,0.3)' }, { offset: 1, color: 'rgba(103,194,58,0.02)' }]
    : [{ offset: 0, color: 'rgba(245,108,108,0.3)' }, { offset: 1, color: 'rgba(245,108,108,0.02)' }])
  return [true, false].map((isLoss) => ({
    name,
    type: 'line',
    data: pick(isLoss),
    smooth: true,
    connectNulls: false, // 断开处保留空隙，避免把不同段硬连成一条直线
    lineStyle: { color: colorOf(isLoss), width: 2 },
    itemStyle: { color: colorOf(isLoss) },
    areaStyle: {
      color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: areaOf(isLoss) },
    },
  }))
}

/**
 * @param {Object} params
 * @param {import('vue').Ref<Array>|Array} params.snapshots - 快照历史数组（holding_snapshots 原始数据）
 * @param {import('vue').Ref<string>|string} params.stockCode - 股票代码（K线图数据源，东方财富日K）
 * @param {import('vue').Ref<number|null>|number|null} params.costPrice - 成本价
 * @param {import('vue').Ref<number|null>|number|null} params.quantity - 持仓数量
 * @param {import('vue').Ref<number|null>|number|null} params.warningPrice - 警戒价格
 * @param {import('vue').Ref<number|null>|number|null} params.withdrawalPrice - 撤离价格
 * @param {import('vue').Ref<boolean|null>|boolean|null} params.isProfit - 是否盈利模式
 * @param {import('vue').Ref<number>|number} params.chartDisplayDays - 图表默认显示天数（常用配置统一控制）
 * @param {import('vue').Ref<string>|string} [params.channelStopLossRange] - 渠道商止损区间（如 "9.50-10.00"）
 * @param {import('vue').Ref<string>|string} [params.startDate] - 当前轮开仓日期（YYYY-MM-DD，盈亏趋势图仅显示本轮快照；空则不过滤）
 * @param {import('vue').Ref<boolean>|boolean} [params.showQuantity] - 是否在盈亏趋势图叠加「持有股数」右轴阶梯线（默认 false，不影响持仓详情/股池详情）
 * @param {import('vue').Ref<boolean>|boolean} [params.profitColorSplit] - 主曲线是否按盈亏分段着色（亏损绿/盈利红，默认 false 保持原整条单色）
 * @param {import('vue').Ref<{ volume?: boolean, boll?: boolean, macd?: boolean, kdj?: boolean, skdj?: boolean, ma38?: boolean }>|{ volume?: boolean, boll?: boolean, macd?: boolean, kdj?: boolean, skdj?: boolean, ma38?: boolean }} [params.indicatorVisibility] - 技术指标可见性（成交量默认显示，其余默认隐藏；ma38 为38战法均线+评分开关）
 * @returns {{ sortedSnapshots: import('vue').ComputedRef, visibleCount: import('vue').Ref<number>, drawdownChartOption: import('vue').ComputedRef, klineData: import('vue').Ref, klineLoading: import('vue').Ref<boolean>, klineOption: import('vue').ComputedRef, ma38Indicators: import('vue').ComputedRef }}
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
    chartDisplayDays,
    channelStopLossRange,
    startDate,
    showQuantity,
    profitColorSplit,
    indicatorVisibility,
  } = params

  /** 统一解包 ref/原始值（兼容 ref 和裸值两种传参方式） */
  const unwrap = (v) => (v && typeof v === 'object' && 'value' in v ? unref(v) : v)

  /* ========== 数据预处理 ========== */

  /**
   * 按日期升序排序的快照数据（过滤 unrealizedPnl 为空；传入 startDate 时仅保留本轮快照）
   * 之前轮次（snapshotDate < 当前轮开仓日期）的数据不纳入图表统计与绘制；
   * 本轮内同时排除 quantity=0 的清仓记录——其 snapshot_date 为上传时刻业务日期，
   * 可能晚于本轮开仓日，属于上一轮清仓动作，不应出现在本轮图表中
   */
  const sortedSnapshots = computed(() => filterRoundSnapshots(unwrap(snapshots), unwrap(startDate)))

  /** 图表可见数据点数量（由常用配置 chartDisplayDays 统一控制，默认 30） */
  const visibleCount = computed(() => Number(unwrap(chartDisplayDays)) || 30)

  /* ========== K线图（股价趋势，东方财富日K） ========== */

  /** 股票代码（统一解包，兼容 ref/裸值；空串时不加载） */
  const stockCodeValue = computed(() => (unwrap(stockCode) || '').toString())

  /** K线数据（东方财富日K OHLC） */
  const klineData = ref([])
  /** K线加载状态 */
  const klineLoading = ref(false)

  /** 加载股票K线数据（stockCode 变化时自动重新拉取；320 根保证 MACD/BOLL 预热足够） */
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
      // K线获取失败仅显示空态，不影响页面其他功能
      console.error('获取K线数据失败', e)
      klineData.value = []
    } finally {
      klineLoading.value = false
    }
  }

  // 股票切换时自动重新加载K线（首次进入立即加载一次）
  watch(stockCodeValue, loadKline, { immediate: true })

  /** 38战法完整指标与评分（最新一根K线，供父组件展示评分摘要；K线不足 8 根时 scores 为 null） */
  const ma38Indicators = computed(() => {
    const data = klineData.value
    return data && data.length ? calcMa38Indicators(data) : null
  })

  /* ========== 盈亏趋势图 ========== */

  /** 盈亏趋势图 option */
  const drawdownChartOption = computed(() => {
    const sorted = sortedSnapshots.value
    if (sorted.length < 2) return null

    // 是否叠加「持有股数」右轴（个人复盘页开启；其余页面默认关闭，保持原单轴行为）
    const withQuantity = !!unwrap(showQuantity)

    // 精确可见区间：默认只显示后 visibleCount 条快照（数据不足时从 0 开始）
    // 用 startValue/endValue 索引精确控制条数，避免百分比取整导致 ±1 条偏差
    const zoomStartIndex = Math.max(0, sorted.length - visibleCount.value)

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
    const wp = unwrap(warningPrice)
    const wdp = unwrap(withdrawalPrice)
    const cp = unwrap(costPrice)
    const qty = unwrap(quantity)

    // 参考线换算抽成纯函数，个人复盘合并主图复用同一口径
    const { warningPnl, withdrawalPnl } = calcPnlReferenceLines({
      costPrice: cp,
      quantity: qty,
      warningPrice: wp,
      withdrawalPrice: wdp,
    })

    // 判定模式：优先使用后端 isProfit 字段（highestProfit >= profit_buffer_threshold 时由后端显式标记）
    // 盈利模式下 warningPnl = highestProfit × 0.6 >= 0
    // 亏损模式下 warningPnl = -totalCost × 0.4 < 0
    // 兜底：isProfit 未传入时，maxPnl <= 0（无正向盈利）即判定为亏损模式，不依赖 warningPnl
    const isLossMode = resolveIsLossMode(unwrap(isProfit), maxPnl)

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

    // 持有股数序列与右轴上限：min 固定 0，上限预留 10% 余量后向上取整到千股
    const quantityValues = sorted.map(s => Number(s.quantity) || 0)
    const maxQuantity = Math.max(...quantityValues, 0)
    const quantityAxisMax = Math.max(1000, Math.ceil((maxQuantity * 1.1) / 1000) * 1000)

    /** tooltip 中的持股数行：开启持有股数时加粗并换用「持有股数」文案 */
    const quantityLine = (snap) => {
      const text = `${snap.quantity ?? 0}股`
      return withQuantity
        ? `<div>持有股数：<b style="color:#409eff">${text}</b></div>`
        : `<div>数量：${text}</div>`
    }

    /* 分段着色（A 股习惯：红涨绿跌，即亏损段绿色、盈利段红色）
     * 口径说明：
     *  - 盈利模式：左轴本身就是盈亏金额，直接以 0 为界，<0 即亏损段；
     *  - 亏损模式：左轴是价格，以成本价为界，价格 < 成本 即亏损段；
     *    这里的成本取 costPrice（与警戒线/撤离线换算成金额时用的是同一个「本轮当前成本」），
     *    快照日成本有微调时不逐点取阈值，避免出现「同一段线一半绿一半红」的锯齿观感。
     *  - 成本价缺失时不猜测口径，退化为整条单色（原行为）。
     */
    const splitThreshold = isLossMode ? Number(cp) : 0
    const useColorSplit = !!unwrap(profitColorSplit) && (!isLossMode || (cp != null && Number.isFinite(splitThreshold)))

    // 分段着色：实现细节见 buildSplitColorSeries（官方 5.6 的 visualMap 方案不可用，故拆 series）
    const buildSplitSeries = () => buildSplitColorSeries(seriesData, splitThreshold, isLossMode ? '价格' : '盈亏')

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
          // 计价口径：价格按证券类型取小数位（股票 2 位 / ETF·转债 3 位），金额固定 2 位
          const digits = getPriceDigits(stockCodeValue.value)
          const dayCost = Number(snap.costPrice)
          const dayCostText = Number.isFinite(dayCost)
            ? `¥${dayCost.toFixed(digits)}`
            : '-'
          // 最高盈利：与后端一致，仅当历史峰值 > 0 时展示；全亏时不把「最小亏损」标成最高盈利
          let maxProfitLine = ''
          if (maxPnlSnap && maxPnl > 0) {
            const maxPnlDate = (maxPnlSnap.snapshotDate || '').slice(0, 10)
            const maxPnlColor = '#e6a23c'
            maxProfitLine = `<div>最高盈利：<b style="color:${maxPnlColor}">${formatMoney(maxPnl)}</b></div><div>最高盈利日期：${maxPnlDate}</div>`
          } else {
            maxProfitLine = '<div>最高盈利：本轮尚未录得盈利</div>'
          }

          if (isLossMode) {
            // 亏损模式：以价格为主信息（Y 轴显示价格）
            return [
              `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${(snap.snapshotDate || '').slice(0, 10)}</div>`,
              `<div>价格：<b style="color:#409eff">¥${price.toFixed(digits)}</b></div>`,
              `<div>盈亏：${formatMoney(pnl)}</div>`,
              maxProfitLine,
              `<div>当日成本：${dayCostText}</div>`,
              quantityLine(snap),
            ].join('')
          }

          // 盈利模式：保持原逻辑（盈亏为主信息）
          return [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${(snap.snapshotDate || '').slice(0, 10)}</div>`,
            `<div>盈亏：<b style="color:${pnlColor}">${formatMoney(pnl)}</b></div>`,
            maxProfitLine,
            `<div>价格：${formatPrice(snap.latestPrice, stockCodeValue.value)}</div>`,
            `<div>当日成本：${dayCostText}</div>`,
            quantityLine(snap),
          ].join('')
        },
      },
      // 图例：点击可控制线条显示/隐藏
      legend: {
        data: [
          isLossMode ? '价格' : '盈亏',
          '警戒线',
          '撤离线',
          ...(withQuantity ? ['持有股数'] : []),
        ],
        top: 0,
      },
      // 右侧留白：开启右轴时给股数刻度让位
      grid: { left: '3%', right: withQuantity ? '7%' : '4%', bottom: '10%', top: '12%', containLabel: true },
      dataZoom: [
        { type: 'inside', startValue: zoomStartIndex, endValue: sorted.length - 1 },
        {
          type: 'slider',
          startValue: zoomStartIndex,
          endValue: sorted.length - 1,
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
      yAxis: [
        {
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
        // 持有股数右轴（仅开启时出现）：与左轴量级无关，独立从 0 起缩放
        ...(withQuantity ? [{
          type: 'value',
          name: '持有股数',
          nameTextStyle: { fontSize: 11, color: '#409eff', padding: [0, 0, 4, 0] },
          min: 0,
          max: quantityAxisMax,
          splitNumber: 4,
          axisLabel: {
            color: '#409eff',
            formatter: (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : `${v}`),
          },
          splitLine: { show: false },
        }] : []),
      ],
      series: [
        // 主数据线：亏损模式显示价格，盈利模式显示盈亏
        // 开启分段着色时由「亏损段/盈利段」两条同名 series 替代单条（红涨绿跌）
        ...(useColorSplit ? buildSplitSeries() : [{
          name: isLossMode ? '价格' : '盈亏',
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
        }]),
        // 警戒线（辅助 line series，替代 markLine 以支持 legend 点击显隐）
        ...(warningPnl != null ? [{
          name: '警戒线',
          type: 'line',
          data: sorted.map(() => isLossMode ? Number(wp) : warningPnl),
          lineStyle: { color: '#e6a23c', type: 'dashed', width: 2 },
          symbol: 'none',
          tooltip: { show: false },
        }] : []),
        // 撤离线（辅助 line series，替代 markLine 以支持 legend 点击显隐）
        ...(withdrawalPnl != null ? [{
          name: '撤离线',
          type: 'line',
          data: sorted.map(() => isLossMode ? Number(wdp) : withdrawalPnl),
          lineStyle: { color: '#f56c6c', type: 'solid', width: 2 },
          symbol: 'none',
          tooltip: { show: false },
        }] : []),
        // 持有股数（右轴）：阶梯线表达「加减仓后股数不变，直到下一次快照变动」，不做平滑
        ...(withQuantity ? [{
          name: '持有股数',
          type: 'line',
          yAxisIndex: 1,
          data: quantityValues,
          step: 'end',
          smooth: false,
          symbol: 'circle',
          symbolSize: 4,
          lineStyle: { color: '#409eff', width: 1.6 },
          itemStyle: { color: '#409eff' },
          areaStyle: { color: 'rgba(64,158,255,0.08)' },
        }] : []),
      ],
    }
  })

  /* ========== K线图 option ========== */

  /**
   * 格式化指标数值（null 显示为 -）
   * @param {number|null|undefined} v
   * @param {number} [digits=2]
   */
  function formatIndicatorValue(v, digits = 2) {
    if (v == null || !Number.isFinite(Number(v))) return '-'
    return Number(v).toFixed(digits)
  }

  /**
   * 成交量格式化：股 → 万手/手（与后端 formatVolumeText 口径一致）
   * 腾讯日K第6个字段 volume 单位为股；无有效值时返回 '-'
   * @param {number|null|undefined} volumeShares
   */
  function formatVolumeText(volumeShares) {
    if (volumeShares == null || !Number.isFinite(Number(volumeShares)) || Number(volumeShares) <= 0) return '-'
    const v = Number(volumeShares)
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}万手`
    if (v >= 100) return `${(v / 100).toFixed(0)}手`
    return `${v}股`
  }

  /**
   * 按指标可见性构建 K 线图 grid 布局
   * 成交量副图默认显示（第 1 个副图，位于主图下方），BOLL 主图、MACD/KDJ/SKDJ 副图按需追加
   * 主图与各副图之间上下间隔统一 5%
   * @param {boolean} showVolume
   * @param {boolean} showMacd
   * @param {boolean} showKdj
   * @param {boolean} showSkdj
   * @returns {Array<{ left: string, right: string, top: string, height: string, containLabel: boolean }>}
   */
  function buildKlineGrids(showVolume, showMacd, showKdj, showSkdj) {
    const subCount = (showVolume ? 1 : 0) + (showMacd ? 1 : 0) + (showKdj ? 1 : 0) + (showSkdj ? 1 : 0)
    const grids = [{ left: '3%', right: '4%', containLabel: true }]

    if (subCount === 0) {
      // 全部关闭：仅主图占满
      grids[0].top = '12%'
      grids[0].height = '76%'
      return grids
    }
    if (subCount === 1) {
      // 仅一个副图：主图 + 副图（间隔 5%）
      grids[0].top = '12%'
      grids[0].height = '48%'
      grids.push({ left: '3%', right: '4%', top: '65%', height: '16%', containLabel: true })
      return grids
    }
    if (subCount === 2) {
      // 两个副图（间隔 5%）
      grids[0].top = '12%'
      grids[0].height = '34%'
      grids.push({ left: '3%', right: '4%', top: '51%', height: '14%', containLabel: true })
      grids.push({ left: '3%', right: '4%', top: '70%', height: '14%', containLabel: true })
      return grids
    }
    if (subCount === 3) {
      // 三个副图（间隔 5%）
      grids[0].top = '12%'
      grids[0].height = '26%'
      grids.push({ left: '3%', right: '4%', top: '43%', height: '12%', containLabel: true })
      grids.push({ left: '3%', right: '4%', top: '60%', height: '12%', containLabel: true })
      grids.push({ left: '3%', right: '4%', top: '77%', height: '12%', containLabel: true })
      return grids
    }
    // 四个副图（成交量 + MACD + KDJ + SKDJ 全开，间隔 5%）
    grids[0].top = '12%'
    grids[0].height = '21%'
    grids.push({ left: '3%', right: '4%', top: '38%', height: '10%', containLabel: true })
    grids.push({ left: '3%', right: '4%', top: '53%', height: '10%', containLabel: true })
    grids.push({ left: '3%', right: '4%', top: '68%', height: '10%', containLabel: true })
    grids.push({ left: '3%', right: '4%', top: '83%', height: '10%', containLabel: true })
    return grids
  }

  /**
   * K线图（蜡烛图 + 可选 BOLL 主图 + 可选 MACD/KDJ 副图）option
   * 数据源：日K OHLC（红涨绿跌，A股惯例）
   * 参考线：成本价 + 警戒价 + 撤离价 + 渠道商止损（有值才画）
   * 技术指标默认隐藏，由 indicatorVisibility 控制按需展开
   * dataZoom 默认聚焦最近 chartDisplayDays 根，多图联动
   */
  const klineOption = computed(() => {
    const data = klineData.value
    if (!data || data.length < 2) return null

    const cp = unwrap(costPrice)
    const wp = unwrap(warningPrice)
    const wdp = unwrap(withdrawalPrice)
    const stopRange = parsePriceRange(unwrap(channelStopLossRange))
    const visibility = unwrap(indicatorVisibility) || {}
    const showBoll = !!visibility.boll
    const showVolume = visibility.volume !== false
    const showMacd = !!visibility.macd
    const showKdj = !!visibility.kdj
    const showSkdj = !!visibility.skdj
    const showMa38 = !!visibility.ma38

    // 显示天数由常用配置统一控制，默认 30
    const zoomVisible = Number(unwrap(chartDisplayDays)) || 30
    // 精确可见区间：最后 zoomVisible 根日K（数据不足时从 0 开始）
    const zoomStartIndex = Math.max(0, data.length - zoomVisible)

    const { macd, kdj, boll, skdj } = calcTechIndicators(data)
    // 38战法均线：主图叠加 MA3/MA8（简单移动平均，与后端 calcMa3Ma8 口径一致）
    const { ma3, ma8 } = showMa38 ? calcMa3Ma8(data) : { ma3: [], ma8: [] }
    const categoryDates = data.map((k) => k.date.slice(5)) // MM-DD
    const grids = buildKlineGrids(showVolume, showMacd, showKdj, showSkdj)
    const gridCount = grids.length
    const xAxisIndices = Array.from({ length: gridCount }, (_, i) => i)

    /** 水平参考线（主图 xAxisIndex/yAxisIndex = 0） */
    const makeRefLine = (name, price, lineStyle) => ({
      name,
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: data.map(() => price),
      lineStyle,
      symbol: 'none',
      tooltip: { show: false },
    })

    const legendData = ['日K', '成本价']
    if (showVolume) {
      legendData.splice(1, 0, '成交量')
    }
    const refSeries = [
      makeRefLine('成本价', Number(cp) || 0, { color: '#909399', type: 'dashed', width: 1 }),
    ]

    if (wp != null && Number.isFinite(Number(wp))) {
      legendData.splice(2, 0, '警戒价')
      refSeries.push(makeRefLine('警戒价', Number(wp), { color: '#e6a23c', type: 'dashed', width: 2 }))
    }
    if (wdp != null && Number.isFinite(Number(wdp))) {
      const insertAt = legendData.length
      legendData.splice(insertAt, 0, '撤离价')
      refSeries.push(makeRefLine('撤离价', Number(wdp), { color: '#f56c6c', type: 'solid', width: 2 }))
    }
    if (stopRange) {
      const insertAt = legendData.length
      if (stopRange.low === stopRange.high) {
        legendData.splice(insertAt, 0, '止损价')
        refSeries.push(makeRefLine('止损价', stopRange.low, { color: '#b88230', type: 'dotted', width: 2 }))
      } else {
        legendData.splice(insertAt, 0, '止损下限', '止损上限')
        refSeries.push(makeRefLine('止损下限', stopRange.low, { color: '#b88230', type: 'dotted', width: 2 }))
        refSeries.push(makeRefLine('止损上限', stopRange.high, { color: '#b88230', type: 'dotted', width: 2 }))
      }
    }

    if (showBoll) {
      legendData.push('BOLL上轨', 'BOLL中轨', 'BOLL下轨')
    }
    if (showMacd) {
      legendData.push('DIF', 'DEA', 'MACD')
    }
    if (showKdj) {
      legendData.push('K', 'D', 'J')
    }
    if (showSkdj) {
      legendData.push('SKDJ-K', 'SKDJ-D')
    }
    if (showMa38) {
      legendData.push('MA3', 'MA8')
    }

    // MACD 柱：红涨绿跌
    const macdBarData = macd.macd.map((v) => {
      if (v == null) return null
      return {
        value: v,
        itemStyle: { color: v >= 0 ? '#f56c6c' : '#67c23a' },
      }
    })

    // 成交量柱：红涨绿跌（当日收盘>=开盘为红，否则绿）；无效值置 null 不画
    const volumeBarData = data.map((k) => {
      const v = Number(k.volume)
      if (!Number.isFinite(v) || v <= 0) return null
      return {
        value: v,
        itemStyle: { color: k.close >= k.open ? 'rgba(245,108,108,0.7)' : 'rgba(103,194,58,0.7)' },
      }
    })

    const xAxis = grids.map((_, gridIndex) => {
      const isLast = gridIndex === gridCount - 1
      return {
        type: 'category',
        data: categoryDates,
        gridIndex,
        axisLabel: isLast ? { rotate: 45, fontSize: 11 } : { show: false },
        axisTick: { show: isLast },
      }
    })

    const yAxis = [
      {
        type: 'value',
        scale: true,
        gridIndex: 0,
        axisLabel: { formatter: (v) => `¥${v.toFixed(getPriceDigits(stockCodeValue.value))}` },
        splitNumber: 4,
      },
    ]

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

    if (showBoll) {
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

    // 38战法均线：MA3（橙）/MA8（蓝）叠加在主图
    if (showMa38) {
      series.push(
        {
          name: 'MA3',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: ma3,
          symbol: 'none',
          lineStyle: { color: '#e6a23c', type: 'solid', width: 1 },
        },
        {
          name: 'MA8',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: ma8,
          symbol: 'none',
          lineStyle: { color: '#409eff', type: 'solid', width: 1 },
        },
      )
    }

    let subGridIndex = 1
    // 成交量副图（默认显示，可勾选隐藏）：红涨绿跌柱，右上角显示名称标签，Y 轴按手数格式化
    if (showVolume) {
      yAxis.push({
        type: 'value',
        scale: true,
        gridIndex: subGridIndex,
        splitNumber: 2,
        name: '成交量',
        nameLocation: 'end',
        nameGap: 8,
        nameTextStyle: { fontSize: 13, fontWeight: 'bold', color: '#606266' },
        axisLabel: { fontSize: 10, formatter: (v) => formatVolumeText(v) },
      })
      const volumeAxisIndex = subGridIndex
      series.push({
        name: '成交量',
        type: 'bar',
        xAxisIndex: volumeAxisIndex,
        yAxisIndex: volumeAxisIndex,
        data: volumeBarData,
        barWidth: '55%',
      })
      subGridIndex += 1
    }

    if (showMacd) {
      yAxis.push({
        type: 'value',
        scale: true,
        gridIndex: subGridIndex,
        splitNumber: 2,
        name: 'MACD',
        nameLocation: 'end',
        nameGap: 4,
        nameTextStyle: { fontSize: 10, color: '#909399' },
        axisLabel: { fontSize: 10 },
      })
      const macdAxisIndex = subGridIndex
      series.push(
        {
          name: 'DIF',
          type: 'line',
          xAxisIndex: macdAxisIndex,
          yAxisIndex: macdAxisIndex,
          data: macd.dif,
          symbol: 'none',
          lineStyle: { color: '#409eff', width: 1 },
        },
        {
          name: 'DEA',
          type: 'line',
          xAxisIndex: macdAxisIndex,
          yAxisIndex: macdAxisIndex,
          data: macd.dea,
          symbol: 'none',
          lineStyle: { color: '#e6a23c', width: 1 },
        },
        {
          name: 'MACD',
          type: 'bar',
          xAxisIndex: macdAxisIndex,
          yAxisIndex: macdAxisIndex,
          data: macdBarData,
          barWidth: '40%',
        },
      )
      subGridIndex += 1
    }

    if (showKdj) {
      yAxis.push({
        type: 'value',
        scale: true,
        gridIndex: subGridIndex,
        splitNumber: 2,
        name: 'KDJ',
        nameLocation: 'end',
        nameGap: 4,
        nameTextStyle: { fontSize: 10, color: '#909399' },
        axisLabel: { fontSize: 10 },
      })
      const kdjAxisIndex = subGridIndex
      series.push(
        {
          name: 'K',
          type: 'line',
          xAxisIndex: kdjAxisIndex,
          yAxisIndex: kdjAxisIndex,
          data: kdj.k,
          symbol: 'none',
          lineStyle: { color: '#409eff', width: 1 },
        },
        {
          name: 'D',
          type: 'line',
          xAxisIndex: kdjAxisIndex,
          yAxisIndex: kdjAxisIndex,
          data: kdj.d,
          symbol: 'none',
          lineStyle: { color: '#e6a23c', width: 1 },
        },
        {
          name: 'J',
          type: 'line',
          xAxisIndex: kdjAxisIndex,
          yAxisIndex: kdjAxisIndex,
          data: kdj.j,
          symbol: 'none',
          lineStyle: { color: '#f56c6c', width: 1 },
        },
      )
      subGridIndex += 1
    }

    if (showSkdj) {
      yAxis.push({
        type: 'value',
        scale: true,
        gridIndex: subGridIndex,
        splitNumber: 2,
        name: 'SKDJ',
        nameLocation: 'end',
        nameGap: 4,
        nameTextStyle: { fontSize: 10, color: '#909399' },
        axisLabel: { fontSize: 10 },
      })
      const skdjAxisIndex = subGridIndex
      series.push(
        {
          name: 'SKDJ-K',
          type: 'line',
          xAxisIndex: skdjAxisIndex,
          yAxisIndex: skdjAxisIndex,
          data: skdj.k,
          symbol: 'none',
          lineStyle: { color: '#409eff', width: 1 },
        },
        {
          name: 'SKDJ-D',
          type: 'line',
          xAxisIndex: skdjAxisIndex,
          yAxisIndex: skdjAxisIndex,
          data: skdj.d,
          symbol: 'none',
          lineStyle: { color: '#e6a23c', width: 1 },
        },
      )
    }

    return {
      axisPointer: {
        link: [{ xAxisIndex: 'all' }],
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: (params) => {
          if (!params || params.length === 0) return ''
          const index = params[0].dataIndex
          const item = data[index]
          if (!item) return ''
          const changeColor = item.close >= item.open ? '#f56c6c' : '#67c23a'
          const klineDigits = getPriceDigits(stockCodeValue.value)
          const lines = [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${item.date}</div>`,
            `<div>开盘：<b>${item.open.toFixed(klineDigits)}</b></div>`,
            `<div>收盘：<b style="color:${changeColor}">${item.close.toFixed(klineDigits)}</b></div>`,
            `<div>最高：${item.high.toFixed(klineDigits)}</div>`,
            `<div>最低：${item.low.toFixed(klineDigits)}</div>`,
          ]
          if (showVolume) {
            lines.push(`<div>成交量：${formatVolumeText(item.volume)}</div>`)
          }
          if (showBoll) {
            lines.push(`<div style="margin-top:4px;color:#909399">BOLL 上/中/下：${formatIndicatorValue(boll.upper[index])} / ${formatIndicatorValue(boll.mid[index])} / ${formatIndicatorValue(boll.lower[index])}</div>`)
          }
          if (showMacd) {
            lines.push(`<div style="color:#909399">MACD DIF/DEA/柱：${formatIndicatorValue(macd.dif[index], 3)} / ${formatIndicatorValue(macd.dea[index], 3)} / ${formatIndicatorValue(macd.macd[index], 3)}</div>`)
          }
          if (showKdj) {
            lines.push(`<div style="color:#909399">KDJ K/D/J：${formatIndicatorValue(kdj.k[index])} / ${formatIndicatorValue(kdj.d[index])} / ${formatIndicatorValue(kdj.j[index])}</div>`)
          }
          if (showSkdj) {
            lines.push(`<div style="color:#909399">SKDJ K/D：${formatIndicatorValue(skdj.k[index])} / ${formatIndicatorValue(skdj.d[index])}</div>`)
          }
          if (showMa38) {
            lines.push(`<div style="color:#909399">38战法 MA3/MA8：${formatIndicatorValue(ma3[index], 3)} / ${formatIndicatorValue(ma8[index], 3)}</div>`)
          }
          return lines.join('')
        },
      },
      legend: {
        data: legendData,
        top: 0,
        type: legendData.length > 6 ? 'scroll' : 'plain',
      },
      grid: grids,
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: xAxisIndices,
          startValue: zoomStartIndex,
          endValue: data.length - 1,
        },
        {
          type: 'slider',
          xAxisIndex: xAxisIndices,
          startValue: zoomStartIndex,
          endValue: data.length - 1,
          height: 16,
          bottom: 4,
          borderColor: '#dcdfe6',
        },
      ],
      xAxis,
      yAxis,
      series,
    }
  })

  return {
    sortedSnapshots,
    visibleCount,
    drawdownChartOption,
    klineData,
    klineLoading,
    klineOption,
    ma38Indicators,
  }
}
