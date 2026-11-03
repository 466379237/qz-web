/**
 * useChipDistribution 筹码分布 Composable
 * 按股票代码加载后端筹码估算数据，并生成筹码峰横向条形图 ECharts option
 * 支持：今日实时筹码峰 + 历史快照回溯（日期下拉切换 + 关键指标对比今日）
 * 供 ChipDistributionCard.vue 使用（个人复盘/持仓详情共享组件内嵌，一处修改两处同步）
 */
import { ref, computed, unref, watch } from 'vue'
import { getChipDistribution, getChipDistributionHistory } from '@/api/stockKline'
import { getPriceDigits } from '@/utils/format'

/** 阶段 → el-tag 类型映射（红=强势/风险离场绿=警示语义按笔记色卡，建仓/拉升红、洗盘橙、破位/出货绿、观望灰） */
export const STAGE_TAG_TYPE = {
  BUILD: 'danger',
  PUMP: 'danger',
  WASH: 'warning',
  BREAK: 'success',
  EXIT: 'success',
  WATCH: 'info',
}

/**
 * 筹码峰横向条形图 option 生成（纯函数，今日/历史快照共用）
 * yAxis=价格档（category，下低上高），获利盘（价≤现价）红、套牢盘蓝
 * markLine 标现价与成本；tooltip 显示档位筹码占比
 * 成本线优先用 userCost（摊入持股成本+时间成本后的真实成本），无则回退筹码加权平均成本
 */
export function buildChipOption(dist, code, userCost = null) {
  if (!dist || !dist.bins?.length) return null

  const total = dist.bins.reduce((s, b) => s + (b.shares || 0), 0) || 1
  // 价格小数位按证券类型（股票 2 位 / ETF·转债 3 位）
  const digits = getPriceDigits(code)
  // 价格档标签（80 档仅隔档显示避免拥挤）
  const priceLabels = dist.bins.map((b) => b.price.toFixed(digits))

  // category 轴上 markLine 必须精确命中档位标签：把现价/成本吸附到最近 bin
  const snapLabel = (price) => {
    let best = 0
    let bestDiff = Infinity
    dist.bins.forEach((b, i) => {
      const diff = Math.abs(b.price - price)
      if (diff < bestDiff) {
        bestDiff = diff
        best = i
      }
    })
    return priceLabels[best]
  }
  const currentLabel = snapLabel(dist.currentPrice)
  // 成本参考价：真实成本（持股成本+时间成本摊入）优先，否则用筹码分布加权平均成本
  const validUserCost = Number.isFinite(Number(userCost)) && Number(userCost) > 0 ? Number(userCost) : null
  const costPrice = validUserCost ?? dist.avgCost
  const costLabel = snapLabel(costPrice)

  return {
    tooltip: {
      trigger: 'item',
      formatter: (p) => {
        const bin = dist.bins[p.dataIndex]
        if (!bin) return ''
        const pct = ((bin.shares / total) * 100).toFixed(2)
        const color = bin.isProfit ? '#f56c6c' : '#409eff'
        return [
          `<div style="font-weight:500;margin-bottom:2px">¥${bin.price.toFixed(digits)}</div>`,
          `<div style="color:${color}">${bin.isProfit ? '获利盘' : '套牢盘'}：${pct}%</div>`,
        ].join('')
      },
    },
    grid: { left: '3%', right: '10%', top: 8, bottom: 8, containLabel: true },
    xAxis: {
      type: 'value',
      name: '占比%',
      nameTextStyle: { fontSize: 10, color: '#909399' },
      axisLabel: {
        fontSize: 10,
        formatter: (v) => `${((v / total) * 100).toFixed(0)}%`,
      },
      splitLine: { lineStyle: { type: 'dashed', color: '#ebeef5' } },
    },
    yAxis: {
      type: 'category',
      data: priceLabels,
      axisLabel: {
        fontSize: 10,
        // 隔档显示（80 档全显太密），现价与主峰档强制显示
        interval: (index) => {
          const bin = dist.bins[index]
          if (!bin) return false
          if (index % 5 === 0) return true
          return (
            Math.abs(bin.price - dist.currentPrice) < 0.005 ||
            Math.abs(bin.price - dist.peakPrice) < 0.005
          )
        },
      },
      axisTick: { show: false },
    },
    series: [
      {
        name: '筹码分布',
        type: 'bar',
        data: dist.bins.map((b) => ({
          value: b.shares,
          itemStyle: { color: b.isProfit ? '#f56c6c' : '#409eff' },
        })),
        barWidth: '72%',
        // 现价与成本参考线（横向图用 yAxis 值定位）
        markLine: {
          silent: true,
          symbol: 'none',
          label: { fontSize: 10, position: 'end' },
          lineStyle: { type: 'dashed', width: 1.5 },
          data: [
            {
              yAxis: currentLabel,
              name: '现价',
              lineStyle: { color: '#e6a23c' },
              label: { formatter: `现价 ${dist.currentPrice.toFixed(digits)}`, color: '#e6a23c' },
            },
            {
              yAxis: costLabel,
              name: '成本',
              lineStyle: { color: '#909399' },
              label: { formatter: `成本 ${costPrice.toFixed(digits)}`, color: '#909399' },
            },
          ],
        },
      },
    ],
  }
}

/** 对比指标定义（历史 vs 今日）：label 展示名 / decimal 小数位 / suffix 单位 / display 特殊展示（万级户数） */
const METRIC_DEFS = [
  { key: 'avgCost', label: '平均成本', decimal: 3 },
  { key: 'peakPrice', label: '主峰价位', decimal: 3 },
  { key: 'profitRatio', label: '获利比例', decimal: 2, suffix: '%' },
  { key: 'concentration90', label: '90%集中度', decimal: 2, suffix: '%' },
  { key: 'holderNum', label: '股东户数', display: 'wan' },
]

/**
 * @param {Object} params
 * @param {import('vue').Ref<string>|string} params.stockCode - 股票代码
 * @param {import('vue').Ref<number|null>|number|null} [params.userCost] - 真实成本（摊入持股成本+时间成本），有值时成本线用它替代筹码平均成本
 * @returns {{
 *   chipData, chipLoading, distribution, stage, stageLabel, stageTagType, stageReason, stageReasons, chipOption,
 *   history: import('vue').Ref, historyDates: import('vue').ComputedRef, selectedDate: import('vue').Ref,
 *   isViewingHistory: import('vue').ComputedRef, historyLoading, displayOption, displayStageLabel, displayStageTagType,
 *   displayStageReason, displayStageReasons, displayHolderInfo, metricDeltas, loadChipData, loadChipHistory, selectDate
 * }}
 */
export function useChipDistribution(params) {
  const { stockCode, userCost } = params

  /** 统一解包 ref/原始值（与 useHoldingTrendCharts 惯例一致） */
  const unwrap = (v) => (v && typeof v === 'object' && 'value' in v ? unref(v) : v)

  const stockCodeValue = computed(() => (unwrap(stockCode) || '').toString())
  /** 真实成本（可能为 ref/原始值），构造 option 时透传给成本参考线 */
  const userCostValue = computed(() => unwrap(userCost) ?? null)

  /** 筹码概览数据（null 表示无数据/请求失败，前端展示空态） */
  const chipData = ref(null)
  const chipLoading = ref(false)

  /** 历史快照列表（snapshot_date 倒序，来自 chip_snapshots 表） */
  const history = ref([])
  const historyLoading = ref(false)
  /** 选中的历史日期（'' = 最新/今日实时） */
  const selectedDate = ref('')

  async function loadChipData() {
    const code = stockCodeValue.value
    if (!code) {
      chipData.value = null
      return
    }
    chipLoading.value = true
    try {
      const res = await getChipDistribution(code)
      chipData.value = res.data || null
    } catch (e) {
      // 筹码数据获取失败仅显示空态，不影响指标图/盈亏图
      console.error('获取筹码分布数据失败', e)
      chipData.value = null
    } finally {
      chipLoading.value = false
    }
  }

  /** 拉取该股历史筹码快照列表 */
  async function loadChipHistory() {
    const code = stockCodeValue.value
    if (!code) {
      history.value = []
      return
    }
    historyLoading.value = true
    try {
      const res = await getChipDistributionHistory(code, 20)
      history.value = res.data?.list || []
    } catch (e) {
      console.error('获取筹码历史快照失败', e)
      history.value = []
    } finally {
      historyLoading.value = false
    }
  }

  /** 选中历史日期（'' 表示回到最新/今日） */
  function selectDate(date) {
    selectedDate.value = date || ''
  }

  // 股票切换时重置历史并重载（首次进入立即执行一次）
  watch(
    stockCodeValue,
    () => {
      selectedDate.value = ''
      history.value = []
      loadChipData()
      loadChipHistory()
    },
    { immediate: true },
  )

  const stage = computed(() => chipData.value?.stage || null)
  const distribution = computed(() => chipData.value?.distribution || null)

  const stageLabel = computed(() => stage.value?.label || '观望')
  const stageTagType = computed(() => STAGE_TAG_TYPE[stage.value?.stage] || 'info')
  /** 一句话依据（取首条命中理由，完整理由放 tooltip） */
  const stageReason = computed(() => stage.value?.reasons?.[0] || '')
  const stageReasons = computed(() => stage.value?.reasons || [])

  /** 今日实时筹码峰 option */
  const chipOption = computed(() => buildChipOption(distribution.value, stockCodeValue.value, userCostValue.value))

  // ===== 历史回溯 =====
  /** 最近一条已存快照（= 今日/最新基准） */
  const latestSnapshot = computed(() => history.value[0] || null)
  /** 当前选中的历史快照（selectedDate 命中 history 中的历史日期） */
  const selectedSnapshot = computed(() =>
    selectedDate.value
      ? history.value.find((s) => s.snapshotDate === selectedDate.value) || null
      : null,
  )
  /** 是否处于历史回溯态：选中了非最新的历史日期 */
  const isViewingHistory = computed(
    () => !!selectedSnapshot.value && latestSnapshot.value?.snapshotDate !== selectedDate.value,
  )
  const historyDates = computed(() => history.value.map((s) => s.snapshotDate))

  /** 展示用分布：历史选中优先，否则今日实时 */
  const displayedDistribution = computed(() =>
    selectedSnapshot.value ? selectedSnapshot.value.distribution : distribution.value,
  )
  /** 展示用 option（历史/实时共用同一构造器） */
  const displayOption = computed(() => buildChipOption(displayedDistribution.value, stockCodeValue.value, userCostValue.value))

  /** 展示用阶段信息 */
  const displayStage = computed(() => (selectedSnapshot.value ? selectedSnapshot.value.stage : stage.value))
  const displayStageLabel = computed(() => displayStage.value?.label || '观望')
  const displayStageTagType = computed(() => STAGE_TAG_TYPE[displayStage.value?.stage] || 'info')
  const displayStageReason = computed(() => displayStage.value?.reasons?.[0] || '')
  const displayStageReasons = computed(() => displayStage.value?.reasons || [])

  /** 展示用股东户数（历史选中快照或最近已存快照；无则 null） */
  const displayHolderInfo = computed(() => {
    const snap = selectedSnapshot.value || latestSnapshot.value
    if (snap && snap.holderNum != null) {
      return {
        holderNum: snap.holderNum,
        holderDataDate: snap.holderDataDate,
        holderNumRatio: snap.holderNumRatio,
      }
    }
    return null
  })

  /** 关键指标对比（历史选中 vs 今日/最新），仅历史回溯态有值 */
  const metricDeltas = computed(() => {
    if (!isViewingHistory.value) return []
    const sel = selectedSnapshot.value
    const last = latestSnapshot.value
    if (!sel || !last) return []
    return METRIC_DEFS.map((d) => {
      const sv = sel[d.key]
      const lv = last[d.key]
      if (sv == null || lv == null) {
        return { key: d.key, label: d.label, decimal: d.decimal, suffix: d.suffix, display: d.display, selectedValue: sv, latestValue: lv, diff: null }
      }
      return {
        key: d.key,
        label: d.label,
        decimal: d.decimal,
        suffix: d.suffix,
        display: d.display,
        selectedValue: sv,
        latestValue: lv,
        diff: sv - lv,
        diffPct: lv !== 0 ? ((sv - lv) / lv) * 100 : null,
      }
    })
  })

  return {
    chipData,
    chipLoading,
    distribution,
    stage,
    stageLabel,
    stageTagType,
    stageReason,
    stageReasons,
    chipOption,
    history,
    historyLoading,
    historyDates,
    selectedDate,
    selectedSnapshot,
    latestSnapshot,
    isViewingHistory,
    displayedDistribution,
    displayOption,
    displayStageLabel,
    displayStageTagType,
    displayStageReason,
    displayStageReasons,
    displayHolderInfo,
    metricDeltas,
    loadChipData,
    loadChipHistory,
    selectDate,
  }
}