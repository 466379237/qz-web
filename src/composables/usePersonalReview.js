/**
 * usePersonalReview 个人复盘页面 Composable
 * 提取 PersonalReview.vue 中的所有业务逻辑，包括状态管理、计算属性、方法等
 */
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHoldingStore } from '@/stores/holding'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getReviewDetail, saveHoldingReview, batchCompleteHoldings, getPreviousHoldingReview } from '@/api/review'
import { getStockPoolByCode, updateStockPool } from '@/api/stockPool'
import { createWeeklyPlan } from '@/api/weeklyPlan'
import { useStrategyConfig } from '@/composables/useStrategyConfig'
import { formatMoney } from '@/utils/format'
import { getDataDicts } from '@/api/dataDict'
import { loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'

/**
 * 复盘笔记格式模板
 * 用于在笔记为空时自动填入,引导用户按结构化方式记录复盘思考
 * 包含三个标题：原计划、当时状态、实际动作
 */
const REVIEW_NOTE_TEMPLATE = `【原计划】

【当时状态】

【实际动作】`

export function usePersonalReview() {
  const route = useRoute()
  const router = useRouter()
  const holdingStore = useHoldingStore()

  /* ========== 状态 ========== */

  const loading = ref(true)
  const submitting = ref(false)
  const review = ref(null)
  const holdings = ref([])
  const currentIndex = ref(0)
  const notesMap = ref({})

  /** 上一条复盘记录（该股票的历史复盘记录） */
  const previousRecord = ref(null)
  const previousRecordLoading = ref(false)

  /** 每只股票的股池数据缓存，key 为 stockCode（含风险状态 + 策略表单） */
  const stockPoolDataMap = ref({})

  /** 策略表单加载状态 */
  const stockPoolLoading = ref(false)

  /** 各折叠卡片展开/收起状态 */
  const sectionCollapseMap = reactive({
    assessment: true,
    drawdownChart: true,
    strategyConfig: true,
    reviewNotes: true,
  })

  /** BaseForm 组件 ref */
  const strategyFormRef = ref()

  /** StockAssessment 组件 ref */
  const assessmentRef = ref()

  /** 添加计划弹框显隐 */
  const showPlanDialog = ref(false)
  /** 添加计划提交中状态 */
  const planSubmitting = ref(false)

  /** 策略配置组合式函数（共享字段配置、表单模型、同步/重置逻辑） */
  const { form: strategyForm, fields: strategyFields, syncFromData, resetForm, getSaveData, setupWatchers } = useStrategyConfig()
  setupWatchers()

  /* ========== 计算属性 ========== */

  /** 从路由获取 reviewId（优先使用 uuid） */
  const reviewId = computed(() => {
    const uuid = route.query.uuid
    if (uuid) return uuid
    return Number(route.query.id)
  })

  const currentHolding = computed(() => {
    return holdings.value[currentIndex.value] || null
  })

  const currentNote = computed({
    get: () => {
      if (!currentHolding.value?.id) return ''
      return notesMap.value[currentHolding.value.id] || ''
    },
    set: (val) => {
      if (currentHolding.value?.id) {
        notesMap.value[currentHolding.value.id] = val
      }
    }
  })

  const isLast = computed(() => currentIndex.value === holdings.value.length - 1)

  const completedCount = computed(() => {
    return holdings.value.filter(h => h.personalReviewStatus === 'COMPLETED' || h.personalReviewStatus === 'DRAFT').length
  })

  /** 未编辑的持股（personalReviewStatus 为 NULL） */
  const uneditedHoldings = computed(() => {
    return holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
  })

  /** 是否所有持股都已编辑（没有 NULL/未编辑的） */
  const allDraft = computed(() => {
    return holdings.value.length > 0 && holdings.value.every(
      h => h.personalReviewStatus !== null && h.personalReviewStatus !== undefined
    )
  })

  const progress = computed(() => {
    if (holdings.value.length === 0) return 0
    return Math.round((completedCount.value / holdings.value.length) * 100)
  })

  const pnlInfo = computed(() => {
    const h = currentHolding.value
    if (!h) return null
    const pnlRatio = Number(h.pnlRatio)
    if (isNaN(pnlRatio)) return null
    const isProfit = pnlRatio >= 0
    return {
      isProfit,
      text: `${isProfit ? '+' : ''} ${h.unrealizedPnl || 0}(${pnlRatio.toFixed(2)}% )`
    }
  })

  /** 当前股票的风险状态 */
  const currentRiskStatus = computed(() => {
    if (!currentHolding.value?.stockCode) return null
    return stockPoolDataMap.value[currentHolding.value.stockCode] || null
  })

  /**
   * 危险等级具体原因（与后端 evaluateStockStatus 判定逻辑对齐）
   * 用于在"危险/注意"标签上以 tooltip 形式展示触发原因
   */
  const dangerReasonText = computed(() => {
    const risk = currentRiskStatus.value
    const holding = currentHolding.value
    if (!risk || !holding) return ''
    const drawdown = Number(risk.currentDrawdown) || 0
    const pnlRatio = Number(holding.pnlRatio) || 0
    const warningLine = Number(risk.warningLine) || 0
    const withdrawalLine = Number(risk.withdrawalLine) || 0
    // 1. 盈利回撤触发（highestProfit > 0 时 currentDrawdown 为正数）
    if (drawdown > 0 && withdrawalLine > 0) {
      if (drawdown >= withdrawalLine) {
        return `盈利回撤 ${drawdown.toFixed(2)}%，超过撤离线 ${withdrawalLine}%`
      }
      if (drawdown >= warningLine) {
        return `盈利回撤 ${drawdown.toFixed(2)}%，超过警戒线 ${warningLine}%`
      }
    }
    // 2. 亏损率触发
    if (pnlRatio < 0) {
      if (pnlRatio <= -10) {
        return `亏损率 ${pnlRatio.toFixed(2)}%，达到撤离标准（≤-10%）`
      }
      if (pnlRatio <= -5) {
        return `亏损率 ${pnlRatio.toFixed(2)}%，达到紧急标准（≤-5%）`
      }
    }
    // 3. 兜底
    return risk.stockStatus ? `状态评估为「${risk.stockStatus}」` : ''
  })

  /**
   * 趋势参考字典数据（从 stock_trend_rules 字典加载）
   * dict_value 编码规则：UP_{天数} / DOWN_{天数} / FLAT
   * 例如：UP_3=连涨3天预警，DOWN_8=连跌8天买入，FLAT=横盘待变盘
   */
  const trendRules = ref([])
  async function loadTrendRules() {
    try {
      const res = await getDataDicts('stock_trend_rules')
      trendRules.value = (res.data || []).filter(item => item.dictRowType === 'ITEM' && item.enabled)
    } catch {
      trendRules.value = []
    }
  }

  /**
   * 根据当前股票的 trendType + trendDays 匹配对应的趋势参考规律
   * - 连涨：匹配 UP_{days}（如连涨第3天 → UP_3）
   * - 连跌：匹配 DOWN_{days}（如连跌第8天 → DOWN_8）
   * - 横盘：匹配 FLAT（任意天数均匹配）
   * - 无匹配返回 null（前端不显示趋势参考卡片）
   */
  const matchedTrendRule = computed(() => {
    const trendType = currentHolding.value?.trendType
    const trendDays = currentHolding.value?.trendDays
    if (!trendType || trendType === '无') return null
    if (!trendRules.value.length) return null

    // 构造目标 value
    let targetValue
    if (trendType === '连涨') targetValue = `UP_${trendDays}`
    else if (trendType === '连跌') targetValue = `DOWN_${trendDays}`
    else if (trendType === '横盘') targetValue = 'FLAT'
    else return null

    const matched = trendRules.value.find(item => item.dictValue === targetValue)
    if (!matched) return null

    return {
      label: matched.dictLabel,
      description: matched.description || ''
    }
  })

  /** 当前股票的回跌率展示值 */
  const currentDrawdownFormatted = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return '-'
    const drawdown = stockPoolDataMap.value[code].currentDrawdown
    if (drawdown == null) return '-'
    return `-${Math.abs(drawdown).toFixed(2)}%`
  })

  /** 当前股票的警戒价格 */
  const currentWarningPrice = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].warningPrice
  })

  /** 当前股票的撤离价格 */
  const currentWithdrawalPrice = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].withdrawalPrice
  })

  /** 当前股票的警戒线百分比 */
  const currentWarningLine = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].warningLine
  })

  /** 当前股票的撤离线百分比 */
  const currentWithdrawalLine = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return null
    return stockPoolDataMap.value[code].withdrawalLine
  })

  /** 当前股票的网格交易推荐档位 */
  const currentGridTier = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return ''
    return stockPoolDataMap.value[code].gridTier || ''
  })

  /** 当前股票的实际档位（用户手动选择的 gridTrading 字典标签） */
  const currentGridTradingLabel = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code || !stockPoolDataMap.value[code]) return ''
    const gridTrading = stockPoolDataMap.value[code].gridTrading
    if (!gridTrading) return ''
    // 从 grid_trading 字典查找 dictValue 对应的 dictLabel，找不到时回退显示原始值
    const opts = getCachedDictOptions('grid_trading')
    const found = opts.find(o => o.value === gridTrading)
    return found ? found.label : gridTrading
  })

  /** 总价（成本价 × 持仓数量），用于在指标网格中显示 */
  const totalCostText = computed(() => {
    const q = currentHolding.value?.quantity
    const c = currentHolding.value?.costPrice
    if (q && c && Number(q) > 0 && Number(c) > 0) {
      return (Number(q) * Number(c)).toFixed(2)
    }
    return '-'
  })

  /** 当前股票的股票锁定数量提示文本（用于在"持仓数量"卡片值后追加红色提示） */
  const stockLockText = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return ''
    const data = stockPoolDataMap.value[code]
    if (!data || !data.stockLock || Number(data.stockLock) <= 0) return ''
    return `锁定 ${data.stockLock} 股`
  })

  /** 当前股票的金额锁定提示文本（用于在"总价"卡片值后追加红色提示） */
  const amountLockText = computed(() => {
    const code = currentHolding.value?.stockCode
    if (!code) return ''
    const data = stockPoolDataMap.value[code]
    if (!data || !data.amountLock || Number(data.amountLock) <= 0) return ''
    return `锁定 ${Number(data.amountLock).toFixed(2)} 元`
  })

  /* ========== 盈亏趋势图 ========== */

  /** 按日期排序的快照数据（过滤 unrealizedPnl 为空） */
  const sortedSnapshots = computed(() => {
    const history = holdingStore.snapshotHistory
    if (!history) return []
    return [...history]
      .filter(s => s.unrealizedPnl != null)
      .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate))
  })

  /** 图表可见数据点数量（默认显示最近 5 条） */
  const visibleCount = ref(5)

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

    const wp = currentWarningPrice.value
    const wdp = currentWithdrawalPrice.value
    const cp = currentHolding.value?.costPrice
    const qty = currentHolding.value?.quantity

    if (wp != null && cp != null && qty) {
      warningPnl = (Number(wp) - Number(cp)) * Number(qty)
    }
    if (wdp != null && cp != null && qty) {
      withdrawalPnl = (Number(wdp) - Number(cp)) * Number(qty)
    }

    // 判定模式：warningPnl < 0 表示亏损模式（警戒价 < 成本价，走成本锰点）
    // 盈利模式下 warningPnl = highestProfit × 0.6 >= 0
    // 亏损模式下 warningPnl = -totalCost × 0.4 < 0
    const isLossMode = warningPnl != null && warningPnl < 0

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
            const maxPnlDate = maxPnlSnap.snapshotDate || ''
            const maxPnlColor = '#e6a23c'
            maxProfitLine = `<div>最高盈利：<b style="color:${maxPnlColor}">${formatMoney(maxPnl)}</b> (${maxPnlDate.slice(0, 10)})</div>`
          }

          if (isLossMode) {
            // 亏损模式：以价格为主信息（Y 轴显示价格）
            return [
              `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${snap.snapshotDate}</div>`,
              `<div>价格：<b style="color:#409eff">¥${price.toFixed(3)}</b></div>`,
              `<div>盈亏：${formatMoney(pnl)}</div>`,
              maxProfitLine,
              `<div>成本价：${formatMoney(snap.costPrice ?? 0)}</div>`,
              `<div>数量：${snap.quantity ?? 0}股</div>`,
            ].join('')
          }

          // 盈利模式：保持原逻辑（盈亏为主信息）
          return [
            `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${snap.snapshotDate}</div>`,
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

  /* ========== Watcher ========== */

  /** 切换股票时加载快照历史 + 同步表单数据 + 查询历史复盘记录 */
  watch(currentIndex, () => {
    const code = currentHolding.value?.stockCode
    if (code) {
      holdingStore.fetchSnapshotHistory(code)
    }
    if (code && stockPoolDataMap.value[code]) {
      syncFromData(stockPoolDataMap.value[code])
    } else {
      resetForm()
    }
    fetchPreviousRecord()
  })

  /* ========== 方法 ========== */

  /** 查询当前股票的上一条复盘记录 */
  async function fetchPreviousRecord() {
    const holding = currentHolding.value
    if (!holding?.stockCode || !review.value?.id) {
      previousRecord.value = null
      return
    }
    try {
      previousRecordLoading.value = true
      const res = await getPreviousHoldingReview(holding.stockCode, review.value.id)
      previousRecord.value = res.data || null
    } catch {
      previousRecord.value = null
    } finally {
      previousRecordLoading.value = false
    }
  }

  /** 加载所有持股的股池数据（风险状态 + 策略表单） */
  async function loadStockPoolData() {
    const codeList = holdings.value.map(h => h.stockCode)
    if (codeList.length === 0) return
    stockPoolLoading.value = true
    const results = await Promise.allSettled(
      codeList.map(code => getStockPoolByCode(code))
    )
    results.forEach(async (result, i) => {
      if (result.status === 'fulfilled') {
        const data = result.value.data
        stockPoolDataMap.value[codeList[i]] = {
          dangerLevel: data.dangerLevel || '',
          stockStatus: data.stockStatus || '',
          tradingStrategy: data.tradingStrategy || '',
          gridTrading: data.gridTrading || '',
          gridTier: data.gridTier || '',
          stockLock: data.stockLock,
          amountLock: data.amountLock,
          stockPoolId: data.id,
          warningLine: data.warningLine,
          withdrawalLine: data.withdrawalLine,
          industry: data.industry || '',
          stockSource: data.stockSource || '',
          note: data.note || '',
          remark: data.remark || '',
          currentDrawdown: data.currentDrawdown,
          warningPrice: data.warningPrice,
          withdrawalPrice: data.withdrawalPrice,
        }
        // 首次加载时同步到当前 strategyForm
        if (i === currentIndex.value) {
          syncFromData(data)
        }
      }
    })
    stockPoolLoading.value = false
  }

  const loadReview = async () => {
    try {
      loading.value = true
      const res = await getReviewDetail(reviewId.value)
      if (res.code === 0) {
        review.value = res.data
        // 排序：未编辑（NULL）排前面，草稿（DRAFT）次之，已完成（COMPLETED）最后
        const rawHoldings = res.data.holdings || []
        rawHoldings.sort((a, b) => {
          const order = { 'COMPLETED': 2, 'DRAFT': 1 }
          const aOrder = a.personalReviewStatus ? (order[a.personalReviewStatus] ?? 0) : 0
          const bOrder = b.personalReviewStatus ? (order[b.personalReviewStatus] ?? 0) : 0
          return aOrder - bOrder
        })
        holdings.value = rawHoldings

        // 初始化笔记：已有笔记直接使用，空笔记自动填入格式模板
        holdings.value.forEach(h => {
          if (h.id) {
            notesMap.value[h.id] = h.personalNote?.trim() ? h.personalNote : REVIEW_NOTE_TEMPLATE
          }
        })

        // 加载股池数据（风险状态 + 策略表单）
        await loadStockPoolData()

        // 加载当前第一只股票的快照历史（用于回跌率曲线图）
        if (currentHolding.value?.stockCode) {
          holdingStore.fetchSnapshotHistory(currentHolding.value.stockCode)
        }

        // ★ 首次加载时 currentIndex 保持为 0，watch 不会触发
        // 需手动查询第一只股票的上一条复盘记录
        fetchPreviousRecord()
      } else {
        ElMessage.error(res.message || '加载复盘详情失败')
      }
    } catch (error) {
      console.error('加载复盘详情失败:', error)
      ElMessage.error('加载复盘详情失败')
    } finally {
      loading.value = false
    }
  }

  /** 保存当前股票的策略到 stock_pool */
  async function saveCurrentStrategy() {
    const code = currentHolding.value?.stockCode
    if (!code) return
    const data = stockPoolDataMap.value[code]
    if (!data?.stockPoolId) return

    const saveData = getSaveData()
    Object.assign(data, saveData)

    await updateStockPool(data.stockPoolId, saveData)
  }

  /** 保存当前持股的个人复盘笔记到 review_holdings，标记为 DRAFT
   *  同时固化风控指标（使用档位/警戒价格/撤离价格）到 review_holdings
   */
  async function saveCurrentHoldingReview() {
    const holding = currentHolding.value
    if (!holding?.id) return
    const note = currentNote.value?.trim() || ''

    // 从 stockPoolDataMap 读取当前股票的实时风控指标，固化到 review_holdings
    const code = holding.stockCode
    const poolData = stockPoolDataMap.value[code] || {}
    const metrics = {
      gridTier: poolData.gridTier || undefined,
      warningPrice: poolData.warningPrice != null ? Number(poolData.warningPrice) : undefined,
      withdrawalPrice: poolData.withdrawalPrice != null ? Number(poolData.withdrawalPrice) : undefined,
    }

    await saveHoldingReview(holding.id, { personalNote: note, ...metrics })
  }

  /** 保存当前股票的评估条件（调用 StockAssessment 组件暴露的方法） */
  async function saveCurrentAssessment() {
    if (assessmentRef.value?.saveAssessment) {
      await assessmentRef.value.saveAssessment()
    }
  }

  const handlePrev = () => {
    if (currentIndex.value > 0) {
      currentIndex.value--
    }
  }

  const handleNext = async () => {
    // 如果没有未编辑的持股，不执行
    if (!holdings.value.some(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)) return

    // 仅当笔记非空时才保存笔记并标记 DRAFT，避免空笔记被误判为已复盘
    const note = currentNote.value?.trim() || ''

    // 先保存评估条件（单独处理，确保错误不被静默吞掉）
    let assessmentSaved = false
    try {
      await saveCurrentAssessment()
      assessmentSaved = true
    } catch (e) {
      console.error('保存评估条件失败:', e)
    }

    const tasks = [
      saveCurrentStrategy().catch(() => {}),
    ]
    if (note) {
      tasks.push(saveCurrentHoldingReview().catch(() => {}))
    }
    await Promise.all(tasks)

    if (assessmentSaved) {
      ElMessage.success('已保存')
    } else {
      ElMessage.warning('部分数据保存失败，请检查评估条件')
    }

    // 检查当前股票是否有风险，有则弹出确认
    if (currentRiskStatus.value) {
      const { dangerLevel, stockStatus } = currentRiskStatus.value
      const isDanger = dangerLevel === 'danger' || stockStatus === '撤离'

      if (isDanger) {
        try {
          await ElMessageBox.confirm(
            `当前股票「${currentHolding.value?.stockName}」(${currentHolding.value?.stockCode}) 状态为「${dangerLevel === 'danger' ? '危险' : stockStatus}」，存在风险。\n请确认是否已充分评估风险，继续下一步？`,
            '风险提示',
            {
              confirmButtonText: '已知晓风险，继续',
              cancelButtonText: '返回检查',
              type: 'warning',
              distinguishCancelAndClose: true,
            }
          )
        } catch {
          // 用户取消，不跳转
          return
        }
      }
    }

    // 更新当前持股的本地状态为 DRAFT（仅当笔记非空时）
    if (holdings.value[currentIndex.value] && note) {
      holdings.value[currentIndex.value].personalReviewStatus = 'DRAFT'
    }

    // 查找下一个未编辑的持股：先往后找，找不到则从头开始找
    let nextIndex = holdings.value.findIndex(
      (h, i) => i > currentIndex.value && (h.personalReviewStatus === null || h.personalReviewStatus === undefined)
    )
    if (nextIndex === -1) {
      nextIndex = holdings.value.findIndex(
        (h, i) => i < currentIndex.value && (h.personalReviewStatus === null || h.personalReviewStatus === undefined)
      )
    }
    if (nextIndex !== -1) {
      const nextHolding = holdings.value[nextIndex]
      const nextCode = nextHolding?.stockCode
      const nextPoolData = nextCode ? stockPoolDataMap.value[nextCode] : null

      // 检查锁定配置：有锁定配置 或 处于欠缺状态时，提醒是否添加计划
      const hasNextLockConfig = nextPoolData && (
        (nextPoolData.stockLock && Number(nextPoolData.stockLock) > 0) ||
        (nextPoolData.amountLock && Number(nextPoolData.amountLock) > 0)
      )
      const nextIsDeficient = nextPoolData?.stockStatus === '欠缺'

      if (hasNextLockConfig || nextIsDeficient) {
        const reason = nextIsDeficient
          ? `当前处于「欠缺」状态（${nextPoolData.remark || '持仓/市值低于锁定值'}）`
          : `配置了${Number(nextPoolData.stockLock) > 0 ? `股票锁定 ${nextPoolData.stockLock} 股` : `金额锁定 ${nextPoolData.amountLock} 元`}`
        try {
          await ElMessageBox.confirm(
            `下一只股票「${nextHolding.stockName}」(${nextHolding.stockCode}) ${reason}，是否添加计划？`,
            '锁定配置提醒',
            {
              confirmButtonText: '添加计划',
              cancelButtonText: '跳过',
              type: 'warning',
              distinguishCancelAndClose: true,
            }
          )
          // 用户确认 → 切换并打开计划弹窗
          currentIndex.value = nextIndex
          nextTick(() => {
            document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
            showPlanDialog.value = true
          })
          return
        } catch {
          // 用户取消 → 不切换，直接返回（保留在当前股票，用户可再次点击「下一只」或手动切换）
          return
        }
      }

      // 无锁定配置 → 正常切换
      currentIndex.value = nextIndex
      // 切换后自动滚动到 main 顶部
      nextTick(() => {
        document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
      })
    }
  }

  /** 打开添加计划弹框 */
  const handleAddPlan = () => {
    showPlanDialog.value = true
  }

  /** 计划表单确认提交 */
  const handlePlanConfirm = async (data) => {
    planSubmitting.value = true
    try {
      await createWeeklyPlan(data)
      showPlanDialog.value = false
      ElMessage.success('计划已创建')
    } catch {
      ElMessage.error('创建计划失败')
    } finally {
      planSubmitting.value = false
    }
  }

  const handleComplete = async () => {
    if (holdings.value.length === 0) {
      ElMessage.warning('没有需要复盘的股票')
      return
    }

    // 检查是否有仍未编辑的持股（personalReviewStatus 为 NULL）
    const unedited = holdings.value.filter(h => h.personalReviewStatus === null || h.personalReviewStatus === undefined)
    if (unedited.length > 0) {
      const names = unedited.map(h => `${h.stockName}(${h.stockCode})`).join('、')
      ElMessage.warning(`还有 ${unedited.length} 只股票未完成个人复盘，请先逐只完成后提交：${names}`)
      return
    }

    // 弹窗确认是否完成所有复盘
    try {
      await ElMessageBox.confirm(
        '确定要完成所有股票的本次复查吗？提交后将批量标记为"已完成"，不可再编辑。',
        '确认完成',
        {
          confirmButtonText: '确认完成',
          cancelButtonText: '返回检查',
          type: 'info',
        }
      )
    } catch {
      return
    }

    submitting.value = true
    try {
      // 先保存当前股票的评估条件（确保在完成前持久化）
      await saveCurrentAssessment().catch((e) => {
        console.error('保存评估条件失败(完成复盘时):', e)
      })

      // 保存当前股票的笔记 + 风控指标固化（确保最后一只股票的 gridTier/warningPrice/withdrawalPrice 被固化）
      await saveCurrentHoldingReview().catch((e) => {
        console.error('保存当前持股风控指标失败(完成复盘时):', e)
      })

      // 保存所有股票的策略到 stock_pool
      const savePromises = Object.entries(stockPoolDataMap.value)
        .filter(([_, data]) => data.stockPoolId)
        .map(([code, data]) =>
          updateStockPool(data.stockPoolId, {
            warningLine: data.warningLine,
            withdrawalLine: data.withdrawalLine,
            stockStatus: data.stockStatus || undefined,
            industry: data.industry || undefined,
            stockSource: data.stockSource || undefined,
            note: data.note || undefined,
            tradingStrategy: data.tradingStrategy || undefined,
            gridTrading: data.gridTrading || undefined,
            stockLock: data.stockLock,
            amountLock: data.amountLock,
          })
        )
      await Promise.allSettled(savePromises)

      // 批量完成所有持股复盘（DRAFT → COMPLETED）
      const res = await batchCompleteHoldings(reviewId.value)
      if (res.code === 0) {
        ElMessage.success('所有持股复盘已完成！')
        router.push({ path: '/reviews/detail', query: { uuid: review.value?.uuid } })
      } else {
        ElMessage.error(res.message || '保存失败，请重试')
      }
    } catch (error) {
      console.error('保存失败:', error)
      ElMessage.error(error?.message || '保存失败，请重试')
    } finally {
      submitting.value = false
    }
  }

  const handleBack = () => {
    router.back()
  }

  /** 跳转到复盘详情页查看已完成复盘 */
  const handleViewHistory = () => {
    router.push({ path: '/reviews/detail', query: { uuid: review.value?.uuid } })
  }

  /** 点击卡片栏切换股票 */
  function handleTabClick(index) {
    if (index === currentIndex.value) return
    currentIndex.value = index
    // 切换后自动滚动到 main 顶部
    nextTick(() => {
      document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
    })
  }

  /** 切换折叠卡片展开/收起 */
  function toggleSection(key) {
    sectionCollapseMap[key] = !sectionCollapseMap[key]
  }

  onMounted(() => {
    loadReview()
    // 加载趋势参考字典（用于在股价趋势下方显示对应规律）
    loadTrendRules()
    // 预加载 grid_trading 字典（用于在指标网格显示"实际档位"标签）
    loadDictOptions('grid_trading')
  })

  return {
    // 状态
    loading, submitting, review, holdings, currentIndex, notesMap,
    previousRecord, previousRecordLoading,
    stockPoolDataMap, stockPoolLoading,
    sectionCollapseMap, strategyFormRef,
    assessmentRef, showPlanDialog, planSubmitting,
    // 策略配置
    strategyForm, strategyFields,
    // Store
    holdingStore,
    // 计算属性
    reviewId, currentHolding, currentNote, isLast,
    completedCount, uneditedHoldings, allDraft, progress,
    pnlInfo, currentRiskStatus, currentDrawdownFormatted, dangerReasonText, matchedTrendRule,
    currentWarningPrice, currentWithdrawalPrice,
    currentWarningLine, currentWithdrawalLine, currentGridTier,
    currentGridTradingLabel,
    totalCostText, stockLockText, amountLockText,
    // 图表
    sortedSnapshots, visibleCount, drawdownChartOption,
    // 方法
    loadReview, loadStockPoolData, fetchPreviousRecord,
    saveCurrentStrategy, saveCurrentHoldingReview, saveCurrentAssessment,
    handlePrev, handleNext, handleAddPlan, handlePlanConfirm,
    handleComplete, handleBack, handleViewHistory, handleTabClick,
    toggleSection,
  }
}