/**
 * 个人复盘 - 复盘轨迹图（K线 + 140° 预测扇形 + 日志点）
 *
 * 拆分说明：
 *  - useTrajectoryKline：按股票代码拉取日K（复用 /holdings/kline 接口，120 根）
 *  - buildNotePoints：把历史复盘笔记（按复盘日期）对齐到 K 线交易日
 *  - buildTrajectoryOption：生成 ECharts option（蜡烛图 + 原点十字轴 + 140° 扇形 + 日志点）
 *
 * 扇形几何（按像素空间绘制，顶点取「今日收盘价」坐标，避免被价格轴缩放压扁）：
 *  - 顶点 = 最后一根真实 K 线的收盘点，向右张开 ±70°（合计 140°）
 *  - 半径 = 时间：内弧 T+1、外弧 T+2；半径随图表宽度与缩放自适应
 *  - 方向 = 股票指标综合评分（5 分中性；10 分 +10% / 0 分 -10%）：
 *    扇形包络中心角 = 涨跌幅 × 2°（最大 ±20°），预测带/箭头角度 = 涨跌幅 × 7°（最大 ±70°）
 */
import { ref, watch } from 'vue'
import { getStockKline } from '@/api/stockKline'
import { stripStructuredLines } from './noteParser'

/** 扇形几何与布局常量（集中在此便于调参） */
export const TRAJECTORY_GEOMETRY = {
  /** 扇形半角（合计 140°） */
  halfAngle: 70,
  /** 扇形包络中心角：1% 预测涨跌幅对应 2°（最大 ±20°，保证整扇朝右） */
  centerAnglePerPct: 2,
  /** 扇形包络中心角上限 */
  maxCenterAngle: 20,
  /** 预测带角度：1% 预测涨跌幅对应 7°（±10% 即满幅 ±70°） */
  bandAnglePerPct: 7,
  /** 网格右侧预留比例（T+1/T+2 两格 + 旋转轴标签；扇形可越出网格绘制到画布边缘） */
  gridRightRatio: 0.12,
  /** 扇形外弧半径占图表宽度比例（上限，实际取右侧可用像素与纵向余量的较小值） */
  fanR2Ratio: 0.19,
  /** 内弧 / 外弧半径比 */
  fanR1Ratio: 0.52,
  /** 纵向压缩系数：140° 扇形在价格图上纵向压扁绘制，避免撑破画布 */
  verticalSquash: 0.36,
  /** 扇形尖端距画布右边缘的像素留白 */
  fanRightPadding: 16,
}

/** A股红涨绿跌（与 StockPriceChart / 现有K线图保持同一色值） */
const COLORS = {
  rise: '#f56c6c',
  fall: '#67c23a',
  flat: '#909399',
  note: '#409eff',
}

/** 扇形样式：按预测方向取色（涨红 / 跌绿 / 横盘灰） */
const FAN_STYLE = {
  up: { line: COLORS.rise, fill: 'rgba(245,108,108,0.06)', band: 'rgba(245,108,108,0.18)' },
  down: { line: COLORS.fall, fill: 'rgba(103,194,58,0.06)', band: 'rgba(103,194,58,0.18)' },
  flat: { line: COLORS.flat, fill: 'rgba(144,147,153,0.06)', band: 'rgba(144,147,153,0.16)' },
}

/** 数值夹取 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

/** 极坐标取点（角度以水平向右为 0°，向上为正；squash 为纵向压缩系数） */
function polarPoint(apex, radius, angleDeg, squash = 1) {
  const rad = (angleDeg * Math.PI) / 180
  return [apex[0] + radius * Math.cos(rad), apex[1] - radius * Math.sin(rad) * squash]
}

/** 采样圆弧点（自定义 series 用 polygon/polyline 绘制，避免 arc 路径方向问题） */
function arcPoints(apex, radius, fromDeg, toDeg, step = 5, squash = 1) {
  const start = Math.min(fromDeg, toDeg)
  const end = Math.max(fromDeg, toDeg)
  const points = []
  for (let deg = start; deg <= end + 0.001; deg += step) {
    points.push(polarPoint(apex, radius, deg, squash))
  }
  return points
}

/** 转义用户笔记内容，避免 tooltip HTML 注入 */
function escapeHtml(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 笔记摘要截断（tooltip 单行展示） */
function truncate(text, max = 80) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim()
  return raw.length > max ? `${raw.slice(0, max)}…` : raw
}

/**
 * 按股票代码加载复盘轨迹用日K（切换股票自动重载，失败置空不影响页面其他模块）
 * @param {import('vue').Ref<string>} stockCodeRef 股票代码
 */
export function useTrajectoryKline(stockCodeRef) {
  const klines = ref([])
  const loading = ref(false)
  /** 请求序号：切股时丢弃旧响应，避免串图 */
  let requestId = 0

  async function load() {
    const code = String(stockCodeRef.value || '').trim()
    const currentId = ++requestId
    if (!code) {
      klines.value = []
      loading.value = false
      return
    }
    loading.value = true
    try {
      const res = await getStockKline(code, 120)
      if (currentId !== requestId) return
      klines.value = res.data?.klines || []
    } catch (e) {
      if (currentId !== requestId) return
      console.error('获取复盘轨迹K线失败', e)
      klines.value = []
    } finally {
      if (currentId === requestId) loading.value = false
    }
  }

  watch(() => stockCodeRef.value, load, { immediate: true })

  return { klines, loading, reload: load }
}

/**
 * 把复盘笔记记录对齐到 K 线交易日，生成日志点数据
 * @param {Array<{ date: string, open: number, close: number, high: number, low: number }>} klines 升序日K
 * @param {Array<{ date: string, note?: string, prediction?: string, title?: string }>} records 复盘记录（date 为 YYYY-MM-DD）
 * @returns {Array<{ index: number, date: string, close: number, note: string, prediction: string, title: string }>}
 */
export function buildNotePoints(klines = [], records = []) {
  if (!Array.isArray(klines) || !klines.length) return []
  const recordMap = new Map()
  for (const record of records) {
    const date = String(record?.date || '').slice(0, 10)
    // 只保留有正文的笔记（空笔记不画点，避免图上全是噪声）
    if (!date || !String(record?.note || '').trim()) continue
    recordMap.set(date, record)
  }
  const points = []
  klines.forEach((bar, index) => {
    const date = String(bar?.date || '').slice(0, 10)
    const hit = recordMap.get(date)
    const close = Number(bar?.close)
    if (!hit || !Number.isFinite(close)) return
    points.push({
      index,
      date,
      close,
      note: String(hit.note || ''),
      prediction: String(hit.prediction || ''),
      title: String(hit.title || ''),
    })
  })
  return points
}

/**
 * 构建 140° 预测扇形自定义 series
 * 用 api.coord 取顶点像素、api.size 取格宽，保证缩放时扇形始终贴住今日收盘点
 */
function makeFanSeries({ lastIdx, close, forecast, yMin, yMax, categoryCount }) {
  const geom = TRAJECTORY_GEOMETRY
  const squash = geom.verticalSquash
  // 数据按类目一一对齐：dataZoom 会按 series 数据下标过滤，
  // 只放一个点在 dataIndex=0 会被裁掉（扇形就不画了），必须铺满类目
  const fanData = Array.from({ length: categoryCount }, (_, index) => [index, index === lastIdx ? close : null])
  return {
    type: 'custom',
    name: '预测扇形',
    silent: true,
    clip: false,
    z: 1,
    data: fanData,
    renderItem: (params, api) => {
      // 只有「今天」这一格负责绘制整扇，其余类目不出图元
      if (params.dataIndex !== lastIdx) return null
      const apex = api.coord([lastIdx, close])
      const chartWidth = api.getWidth() || 720
      const slot = Math.abs((api.size ? api.size([1, 0])[0] : 0)) || chartWidth / 30
      // 右侧真实可用像素：画布右边缘 - 扇形顶点（今天这根K线）x - 留白
      // 不能用 gridRightRatio 估算：预留宽度远大于扇形实际占位，右侧会剩大片空白
      const freeRight = Math.max(slot * 2, chartWidth - apex[0] - geom.fanRightPadding)
      // 纵向可用空间：以「上/下较短一侧」为准，保证整扇不越出绘图区
      const plotTop = api.coord([0, yMax])[1]
      const plotBottom = api.coord([0, yMin])[1]
      const maxUp = Math.max(24, apex[1] - plotTop - 8)
      const maxDown = Math.max(24, plotBottom - apex[1] - 8)
      const radiusByHeight = Math.min(maxUp, maxDown)
        / (Math.sin((geom.halfAngle * Math.PI) / 180) * squash)
      const outerRadius = Math.max(
        slot * 2.5,
        Math.min(chartWidth * geom.fanR2Ratio, freeRight, radiusByHeight),
      )
      const innerRadius = Math.max(slot * 1.4, Math.min(outerRadius * geom.fanR1Ratio, outerRadius - slot))

      /** 预测涨跌幅 → 预测带角度（1% 对应 7°，±10% 即满幅 ±70°） */
      const angleOfPrice = (price) => clamp(
        ((Number(price) / close) - 1) * 100 * geom.bandAnglePerPct,
        -geom.halfAngle,
        geom.halfAngle,
      )
      // 扇形包络中心：评分换算出的方向角收敛到 ±20°，保证 140° 扇整体仍然朝右
      const directionPct = ((Number(forecast.t2.mid) / close) - 1) * 100
      const center = clamp(
        directionPct * geom.centerAnglePerPct,
        -geom.maxCenterAngle,
        geom.maxCenterAngle,
      )
      const wedgeFrom = center - geom.halfAngle
      const wedgeTo = center + geom.halfAngle
      const intoWedge = (deg) => clamp(deg, wedgeFrom, wedgeTo)

      const a1Low = intoWedge(angleOfPrice(forecast.t1.low))
      const a1High = intoWedge(angleOfPrice(forecast.t1.high))
      const a2Low = intoWedge(angleOfPrice(forecast.t2.low))
      const a2High = intoWedge(angleOfPrice(forecast.t2.high))
      // 中心射线/箭头沿预测带（比包络更陡），直观体现评分方向
      const bandAngle = intoWedge(angleOfPrice(forecast.t2.mid))
      const style = FAN_STYLE[forecast.direction] || FAN_STYLE.flat

      const wedgeShape = [apex, ...arcPoints(apex, outerRadius, wedgeFrom, wedgeTo, 5, squash)]
      const bandShape = [
        apex,
        polarPoint(apex, innerRadius, a1Low, squash),
        polarPoint(apex, outerRadius, a2Low, squash),
        ...arcPoints(apex, outerRadius, a2Low, a2High, 5, squash),
        polarPoint(apex, innerRadius, a1High, squash),
      ]
      const innerArc = arcPoints(apex, innerRadius, a1Low, a1High, 5, squash)
      const arrowTip = polarPoint(apex, outerRadius * 0.98, bandAngle, squash)
      const arrowBase = outerRadius * 0.98 - 9
      const arrowShape = [
        arrowTip,
        polarPoint(apex, arrowBase, bandAngle + 5, squash),
        polarPoint(apex, arrowBase, bandAngle - 5, squash),
      ]

      return {
        type: 'group',
        children: [
          {
            type: 'polygon',
            shape: { points: wedgeShape },
            style: { fill: style.fill, stroke: style.line, lineWidth: 1 },
          },
          {
            type: 'polygon',
            shape: { points: bandShape },
            style: { fill: style.band, stroke: style.line, lineWidth: 1 },
          },
          // T+1 内弧：区间退化成一个点时 polyline 会告警，直接跳过
          ...(innerArc.length > 1 ? [{
            type: 'polyline',
            shape: { points: innerArc },
            style: { fill: 'none', stroke: style.line, lineWidth: 1, opacity: 0.6 },
          }] : []),
          {
            type: 'line',
            shape: {
              x1: apex[0], y1: apex[1], x2: arrowTip[0], y2: arrowTip[1],
            },
            style: { stroke: style.line, lineWidth: 1.5, lineDash: [4, 3] },
          },
          {
            type: 'polygon',
            shape: { points: arrowShape },
            style: { fill: style.line, stroke: style.line, lineWidth: 1 },
          },
        ],
      }
    },
  }
}

/**
 * 构建复盘轨迹 ECharts option
 * @param {object} options
 * @param {Array} options.klines 升序日K
 * @param {object|null} options.forecast 明后两日预测（buildTrajectoryForecast 返回值）
 * @param {Array} options.notePoints 日志点（buildNotePoints 返回值）
 * @param {string} options.activeDate 当前选中的日期（YYYY-MM-DD），用于高亮当日日志点
 * @param {number} options.digits 价格小数位
 * @param {number} options.visibleCount 默认可见 K 线根数
 * @param {boolean} options.isHistory 是否历史回看态（锚点日 ≠ 复盘日）
 * @param {string} options.anchorDate 锚点日（YYYY-MM-DD），历史回看时标注在竖线上
 */
export function buildTrajectoryOption({
  klines = [],
  forecast = null,
  notePoints = [],
  activeDate = '',
  digits = 2,
  visibleCount = 30,
  isHistory = false,
  anchorDate = '',
} = {}) {
  if (!Array.isArray(klines) || klines.length < 2) return null

  const dates = klines.map((k) => String(k.date || '').slice(0, 10))
  const categories = dates.map((d) => d.slice(5))
  // 未来两格：扇形内弧对应 T+1、外弧对应 T+2
  categories.push('T+1', 'T+2')

  const lastIdx = klines.length - 1
  const close = Number(klines[lastIdx].close)
  const noteByIndex = new Map(notePoints.map((p) => [p.index, p]))

  // 历史回看时竖线落在「那天」，标当天日期；今天仍标「今天」
  const anchorText = isHistory ? (anchorDate ? anchorDate.slice(5) : '当日') : '今天'
  const closeText = isHistory ? '收盘' : '今收'

  const barData = klines.map((k) => [Number(k.open), Number(k.close), Number(k.low), Number(k.high)])
  // 注意：candlestick 数据不能补 null 占位（ECharts WhiskerBox 初始化会读 data[i].value 抛错，
  // 导致整个 series 初始化中断、画布不创建、图表空白）；T+1/T+2 只保留在类目轴上即可

  const visible = Math.max(5, Number(visibleCount) || 30)
  const startValue = Math.max(0, lastIdx - visible + 1)
  const endValue = categories.length - 1

  // Y 轴范围按默认可见区间计算，避免 120 根全历史把近期 K 线压扁
  const rangeBars = klines.slice(startValue)
  const lows = rangeBars.map((k) => Number(k.low)).filter(Number.isFinite)
  const highs = rangeBars.map((k) => Number(k.high)).filter(Number.isFinite)
  const span = (Math.max(...highs) - Math.min(...lows)) || close * 0.02
  const yMin = Number((Math.min(...lows) - span * 0.28).toFixed(3))
  const yMax = Number((Math.max(...highs) + span * 0.28).toFixed(3))

  const series = [
    {
      name: '日K',
      type: 'candlestick',
      data: barData,
      itemStyle: {
        color: COLORS.rise,
        color0: COLORS.fall,
        borderColor: COLORS.rise,
        borderColor0: COLORS.fall,
      },
      markLine: {
        silent: true,
        symbol: 'none',
        animation: false,
        label: { show: true },
        data: [
          {
            xAxis: categories[lastIdx],
            lineStyle: { color: '#c0c4cc', type: 'dashed', width: 1 },
            label: { formatter: anchorText, position: 'insideEndTop', color: COLORS.flat, fontSize: 11 },
          },
          {
            yAxis: close,
            lineStyle: { color: '#c0c4cc', type: 'dashed', width: 1 },
            label: {
              formatter: `${closeText} ${close.toFixed(digits)}`,
              position: 'insideStartTop',
              color: '#606266',
              fontSize: 11,
            },
          },
        ],
      },
    },
  ]

  if (forecast) {
    series.push(makeFanSeries({
      lastIdx, close, forecast, yMin, yMax, categoryCount: categories.length,
    }))
  }

  if (notePoints.length) {
    series.push({
      name: '日志点',
      type: 'scatter',
      z: 6,
      data: notePoints.map((p) => ({ value: [p.index, p.close], ...p })),
      symbolSize: (value, params) => (params?.data?.date === activeDate ? 13 : 9),
      itemStyle: { color: COLORS.note, borderColor: '#ffffff', borderWidth: 1.5 },
      emphasis: { scale: 1.3 },
    })
  }

  return {
    animation: false,
    grid: {
      left: 6,
      right: `${TRAJECTORY_GEOMETRY.gridRightRatio * 100}%`,
      top: 18,
      bottom: 44,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter: (params) => {
        const list = Array.isArray(params) ? params : [params]
        const item = list.find((p) => p.seriesType === 'candlestick') || list[0]
        const idx = item?.dataIndex
        const bar = klines[idx]
        if (!bar) return ''
        const prevClose = idx > 0 ? Number(klines[idx - 1].close) : null
        const changePct = prevClose ? ((Number(bar.close) - prevClose) / prevClose) * 100 : null
        const changeColor = Number(bar.close) >= Number(bar.open) ? COLORS.rise : COLORS.fall
        const lines = [
          `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${dates[idx]}`
          + `${changePct == null ? '' : `　<span style="color:${changePct >= 0 ? COLORS.rise : COLORS.fall}">${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%</span>`}</div>`,
          `<div>开盘：<b>${Number(bar.open).toFixed(digits)}</b></div>`,
          `<div>收盘：<b style="color:${changeColor}">${Number(bar.close).toFixed(digits)}</b></div>`,
          `<div>最高：${Number(bar.high).toFixed(digits)}　最低：${Number(bar.low).toFixed(digits)}</div>`,
        ]
        const note = noteByIndex.get(idx)
        if (note) {
          const predColor = note.prediction === '上涨'
            ? COLORS.rise
            : note.prediction === '下跌' ? COLORS.fall : COLORS.flat
          lines.push(
            '<div style="margin-top:6px;padding-top:6px;border-top:1px solid #e4e7ed">'
            + `<div style="color:#606266">当日日志${note.prediction ? `　预计明日 <span style="color:${predColor}">${escapeHtml(note.prediction)}</span>` : ''}</div>`
            + `<div style="max-width:240px;white-space:normal;line-height:1.5">${escapeHtml(truncate(stripStructuredLines(note.note)))}</div>`
            + `<div style="color:${COLORS.note};margin-top:2px">点击查看当日复盘</div>`
            + '</div>',
          )
        }
        return lines.join('')
      },
    },
    xAxis: {
      type: 'category',
      data: categories,
      boundaryGap: true,
      axisLine: { lineStyle: { color: '#dcdfe6' } },
      axisTick: { alignWithLabel: true },
      axisLabel: { fontSize: 11, color: COLORS.flat, rotate: 45 },
    },
    yAxis: {
      type: 'value',
      scale: true,
      min: yMin,
      max: yMax,
      splitNumber: 4,
      axisLabel: {
        fontSize: 11,
        color: COLORS.flat,
        formatter: (v) => `¥${Number(v).toFixed(digits)}`,
      },
      splitLine: { lineStyle: { color: '#f2f3f5' } },
    },
    dataZoom: [
      { type: 'inside', startValue, endValue },
      { type: 'slider', startValue, endValue, height: 16, bottom: 4, borderColor: '#dcdfe6' },
    ],
    series,
  }
}
