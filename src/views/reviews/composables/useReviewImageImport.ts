import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { recognizeReviewImages } from '@/api/reviewImageImport'
import { getStockPoolByCode, updateStockPool } from '@/api/stockPool'
import { createDoTRecord } from '@/api/doT'
import { getSecurityType } from '@/utils/securityType'
import { mergeGridTradingValue } from '@/utils/gridTradingDict'
import type {
  ConditionImageRow,
  ConditionCommitResult,
  DotImportDraft,
  HoldingImageRow,
  StockConfigChange,
  StockImportPlan,
} from '@/types/reviewImageImport'

/**
 * 图片识别结果 → 可确认的导入动作。
 * 识别阶段不写任何业务数据；所有计划都只是前端草稿，用户确认后才调用现有接口。
 */

const FIELD_LABELS: Record<string, string> = {
  stopLossPrice: '止损价',
  takeProfitPrice: '止盈价',
  pullbackSellPeak: '回落顶点',
  pullbackSellCumulative: '累计回落',
  orderQuantity: '委托数量',
  isPullbackSell: '是否回落卖出',
  pullbackSellPercent: '回落比例',
  gridBasePrice: '网格基准价',
  gridSellQty: '网格卖出数量',
  gridBuyQty: '网格买入数量',
  gridTrading: '网格涨/跌档',
  gridPriceLowerLimit: '网格价格下限',
  gridFreezePoints: '网格冻结点',
}

function keyOf(prefix: string, row: ConditionImageRow | HoldingImageRow, index: number) {
  return `${prefix}-${row.rowNo}-${index}`
}

function num(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function displayValue(field: string, value: unknown): string {
  if (value === undefined || value === null || value === '') return '不修改'
  if (field === 'gridFreezePoints') {
    try {
      const list = typeof value === 'string' ? JSON.parse(value) : value
      return `${Array.isArray(list) ? list.length : 0} 条冻结点`
    } catch {
      return '冻结点'
    }
  }
  if (field === 'isPullbackSell') return value === 'YES' ? '是' : String(value)
  return String(value)
}

function hashText(text: string): string {
  let hash = 0
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0
  }
  return `img-${(hash >>> 0).toString(36)}`
}

export function useReviewImageImport(reviewDate: () => string) {
  const recognizingRef = ref(false)
  const committingRef = ref(false)
  const holdingsRef = ref<HoldingImageRow[]>([])
  const conditionsRef = ref<ConditionImageRow[]>([])
  const warningsRef = ref<string[]>([])
  const activeKindRef = ref<'holdings' | 'conditions'>('holdings')
  const previewVisibleRef = ref(false)
  const diffVisibleRef = ref(false)
  const stockPlansRef = ref<StockImportPlan[]>([])
  const dotDraftsRef = ref<DotImportDraft[]>([])
  const commitResultRef = ref<ConditionCommitResult | null>(null)

  const selectedHoldingCount = computed(() => holdingsRef.value.filter((row) => row._selected && num(row.quantity) !== null).length)
  const excludedZeroCount = computed(() => holdingsRef.value.filter((row) => Number(row.quantity) === 0).length)
  const selectedConditionCount = computed(() => conditionsRef.value.filter((row) => row._selected).length)
  const canConfirmConditions = computed(() => stockPlansRef.value.some((p) => p.changes.length > 0) || dotDraftsRef.value.some((d) => !d.errors.length))

  async function recognize(kind: 'holdings' | 'conditions', files: File[]) {
    if (!files.length) return
    recognizingRef.value = true
    try {
      // 模型由后端读取 AI 设置中的默认模型，前端不再传模型名，避免覆盖正确配置
      const res = await recognizeReviewImages(kind, files)
      if (res.code !== 0 || !res.data) throw new Error(res.message || '识别失败')
      const data = res.data
      warningsRef.value = [...(data.warnings || []), ...(data.fileErrors || []).map((e) => `${e.fileName}：${e.message}`)]
      if (kind === 'holdings') {
        const startIndex = holdingsRef.value.length
        const incoming = data.holdings.map((row, index) => ({
          ...row,
          rowNo: startIndex + index + 1,
          _key: keyOf('h', row, startIndex + index),
          _selected: Number(row.quantity) > 0 && /^\d{6}$/.test(row.stockCode),
        }))
        holdingsRef.value = [...holdingsRef.value, ...incoming]
        activeKindRef.value = 'holdings'
      } else {
        const startIndex = conditionsRef.value.length
        const incoming = data.conditionOrders.map((row, index) => ({
          ...row,
          rowNo: startIndex + index + 1,
          _key: keyOf('c', row, startIndex + index),
          _selected: true,
        }))
        conditionsRef.value = [...conditionsRef.value, ...incoming]
        activeKindRef.value = 'conditions'
      }
      ElMessage.success(`识别完成：${kind === 'holdings' ? data.holdings.length : data.conditionOrders.length} 行，请逐行核对`)
      previewVisibleRef.value = true
    } catch (error: any) {
      ElMessage.error(error.response?.data?.message || error.message || '图片识别失败')
    } finally {
      recognizingRef.value = false
    }
  }

  /** 生成标准管道文本：第4列最新价、第5列成本价，与后端 parseMdTable 对齐 */
  function buildHoldingText(): string {
    // 多图可能重复拍到同一行：以最后一次人工校对值为准，避免同代码重复进入快照
    const byCode = new Map<string, HoldingImageRow>()
    holdingsRef.value
      .filter((row) => row._selected)
      .filter((row) => /^\d{6}$/.test(row.stockCode) && Number(row.quantity) > 0)
      .forEach((row) => byCode.set(row.stockCode, row))
    return [...byCode.values()]
      .map((row) => [
        row.stockCode,
        row.stockName || row.stockCode,
        Math.floor(Number(row.quantity)),
        Number(row.latestPrice) > 0 ? Number(row.latestPrice) : 0,
        Number(row.costPrice) > 0 ? Number(row.costPrice) : 0,
      ].join(' | '))
      .join('\n')
  }

  function clearResults() {
    holdingsRef.value = []
    conditionsRef.value = []
    warningsRef.value = []
    stockPlansRef.value = []
    dotDraftsRef.value = []
    commitResultRef.value = null
    previewVisibleRef.value = false
    diffVisibleRef.value = false
  }

  function buildDotDraft(row: ConditionImageRow): DotImportDraft {
    const errors: string[] = []
    const monitorPrice = num(row.monitorPrice)
    const bouncePct = num(row.bouncePct)
    const quantity = num(row.quantityValue)
    if (!/^\d{6}$/.test(row.stockCode)) errors.push('股票代码无效')
    if (!monitorPrice) errors.push('缺少监控价')
    if (!bouncePct) errors.push('缺少反弹幅度')
    if (!quantity) errors.push(row.quantityMode === 'AMOUNT' ? '金额委托不能直接换算股数' : '缺少委托数量')
    return {
      key: row._key || row.sourceOrderKey,
      rowNo: row.rowNo,
      stockCode: row.stockCode,
      stockName: row.stockName,
      monitorPrice,
      bouncePct,
      quantity,
      // 截图只给到期日，无法可靠换算交易日；0 与现有手工条件单“长期”口径一致，用户可在预览修改
      validDays: 0,
      note: `券商截图导入·非真实首腿·截图第${row.rowNo}行${row.createdAtText ? `·${row.createdAtText}` : ''}`.slice(0, 255),
      errors,
    }
  }

  /**
   * 生成股池配置计划：
   * - 每股最低止损价的一张 TP_SL/STOP_LOSS 进入主配置；
   * - 监控中网格进入主配置，同股多张时仅最新一张；
   * - 已暂停网格全部追加冻结点；
   * - DIP_BUY 不进股池，单独生成做T草稿。
   */
  async function buildConditionPlans() {
    const selected = conditionsRef.value.filter((row) => row._selected)
    const byCode = new Map<string, ConditionImageRow[]>()
    selected.forEach((row) => {
      if (!/^\d{6}$/.test(row.stockCode)) return
      const list = byCode.get(row.stockCode) || []
      list.push(row)
      byCode.set(row.stockCode, list)
    })

    const plans: StockImportPlan[] = []
    const dots: DotImportDraft[] = []
    for (const row of selected) {
      if (row.category === 'DIP_BUY') dots.push(buildDotDraft(row))
    }

    for (const [stockCode, rows] of byCode) {
      const poolRes = await getStockPoolByCode(stockCode).catch(() => null)
      const pool = poolRes?.data
      if (!pool?.id) {
        const candidates = rows.filter((r) => ['TP_SL', 'STOP_LOSS', 'GRID'].includes(r.category))
        if (candidates.length) {
          plans.push({
            key: stockCode, stockCode, stockName: rows[0].stockName, poolId: 0,
            changes: [], payload: {}, rowNos: candidates.map((r) => r.rowNo),
            warnings: ['股池不存在，无法回填条件交易配置；反弹买入仍可单独导入做T记录'],
            duplicateFreeze: false,
          })
        }
        continue
      }

      const payload: Record<string, any> = {}
      const changes: StockConfigChange[] = []
      const warnings: string[] = []
      const addChange = (field: string, next: unknown, force = false) => {
        if (!force && (next === null || next === undefined || next === '')) return
        const oldValue = (pool as any)[field]
        if (!force && oldValue != null && Number(oldValue) === Number(next)) return
        payload[field] = next
        changes.push({ field, label: FIELD_LABELS[field] || field, oldValue: displayValue(field, oldValue), newValue: displayValue(field, next) })
      }

      // 最低止损价：只比较有效 slPrice，缺失者不参与
      const stopCandidates = rows
        .filter((r) => ['TP_SL', 'STOP_LOSS', 'PULLBACK_SELL'].includes(r.category) && (num(r.slPrice) || num(r.tpPrice) || num(r.monitorPrice)))
        .sort((a, b) => {
          // 用户确认“最低止损价”：无止损价的候选排在有止损价之后，不能冒充 0 元最低价
          const aSl = num(a.slPrice)
          const bSl = num(b.slPrice)
          if (aSl && bSl) return aSl - bSl || a.rowNo - b.rowNo
          if (aSl) return -1
          if (bSl) return 1
          return Number(a.tpPrice || 0) - Number(b.tpPrice || 0) || a.rowNo - b.rowNo
        })
      const chosenStop = stopCandidates[0]
      if (chosenStop) {
        addChange('stopLossPrice', num(chosenStop.slPrice))
        if (chosenStop.quantityMode !== 'AMOUNT') addChange('orderQuantity', num(chosenStop.quantityValue))
        addChange('takeProfitPrice', num(chosenStop.tpPrice))
        if (chosenStop.category === 'PULLBACK_SELL' || /回落卖出/.test(chosenStop.typeText)) {
          addChange('pullbackSellPeak', num(chosenStop.monitorPrice))
          addChange('pullbackSellCumulative', num(chosenStop.pullbackPct))
        }
        if (chosenStop.pullbackPct && chosenStop.category === 'TP_SL') {
          addChange('isPullbackSell', 'YES')
          addChange('pullbackSellPercent', num(chosenStop.pullbackPct))
        }
      }
      const ignoredStops = stopCandidates.slice(1)
      if (ignoredStops.length) warnings.push(`另有 ${ignoredStops.length} 张止盈止损未选：按止损价最低规则仅回填第 ${chosenStop.rowNo} 行`)

      const grids = rows.filter((r) => r.category === 'GRID')
      const activeGrids = grids.filter((r) => !/暂停|终止|撤销|过期/.test(r.statusText))
      const pausedGrids = grids.filter((r) => /暂停/.test(r.statusText))
      const chosenGrid = activeGrids
        .slice()
        .sort((a, b) => String(b.createdAtText).localeCompare(String(a.createdAtText)) || b.rowNo - a.rowNo)[0]
      if (chosenGrid) {
        const gridRisePct = num(chosenGrid.risePct)
        const gridFallPct = num(chosenGrid.fallPct)
        addChange('gridBasePrice', num(chosenGrid.basePrice))
        if (chosenGrid.quantityMode !== 'AMOUNT') addChange('gridSellQty', num(chosenGrid.quantityValue))
        // 截图委托文本通常只显示卖出每笔数量；没有独立买入数量时不猜测，保留旧买入量
        // 涨/跌任一被截断时不生成“2.2/”这类单边字符串，避免覆盖原有完整档位
        if (gridRisePct && gridFallPct) {
          addChange('gridTrading', mergeGridTradingValue(gridRisePct, gridFallPct))
        }
        addChange('gridPriceLowerLimit', num(chosenGrid.priceLower))
        // 截图中的价格区间被省略时，不把 null/0 写入 gridPriceLowerLimit，保留用户旧值
        if (chosenGrid.fallPct === null) warnings.push(`第 ${chosenGrid.rowNo} 行下跌档/价格区间被截断，未覆盖这些字段；请在个人复盘网格配置中补全`)
        if (activeGrids.length > 1) warnings.push(`同股有 ${activeGrids.length} 张监控中网格，仅用创建时间最新的第 ${chosenGrid.rowNo} 行回填`)
      }

      let freezePoints: any[] = []
      try {
        const raw = pool.gridFreezePoints
        freezePoints = typeof raw === 'string' && raw ? JSON.parse(raw) : Array.isArray(raw) ? raw : []
      } catch {
        freezePoints = []
        warnings.push('原冻结点 JSON 无法解析，为避免覆盖，本次未追加冻结点')
      }
      let duplicateFreeze = false
      if (pausedGrids.length && !warnings.some((w) => w.includes('冻结点 JSON'))) {
        const nextPoints = freezePoints.slice()
        for (const row of pausedGrids) {
          const sourceOrderKey = hashText(row.sourceOrderKey)
          if (nextPoints.some((fp) => fp.sourceOrderKey === sourceOrderKey)) {
            duplicateFreeze = true
            continue
          }
          // 没有基准价的暂停单无法作为可恢复网格，交由用户在结果表补全后再生成
          if (!num(row.basePrice)) {
            warnings.push(`第 ${row.rowNo} 行暂停网格缺少基准价，未加入冻结点`)
            continue
          }
          const freezeRisePct = num(row.risePct)
          const freezeFallPct = num(row.fallPct)
          nextPoints.push({
            price: row.basePrice,
            sellQty: row.quantityMode === 'AMOUNT' ? null : row.quantityValue,
            // 暂停截图未提供买入量，不能拿卖出量冒充；恢复时由用户核对
            buyQty: null,
            frozenQty: 0,
            tier: freezeRisePct && freezeFallPct
              ? mergeGridTradingValue(freezeRisePct, freezeFallPct) || ''
              : '',
            createdAt: new Date().toISOString(),
            sourceOrderKey,
            sourceStatus: row.statusText,
            sourceRaw: row.conditionText,
            sourceRowNo: row.rowNo,
          })
        }
        if (nextPoints.length !== freezePoints.length) {
          addChange('gridFreezePoints', JSON.stringify(nextPoints), true)
        }
      }

      const unsupportedRows = rows.filter((r) => r.category === 'OTHER')
      if (unsupportedRows.length) {
        warnings.push(`第 ${unsupportedRows.map((r) => r.rowNo).join('、')} 行类型暂不支持自动导入，仅保留在识别结果中`)
      }

      if (changes.length || warnings.length) {
        plans.push({
          key: stockCode,
          stockCode,
          stockName: pool.stockName || rows[0].stockName || stockCode,
          poolId: Number(pool.id),
          changes,
          payload,
          rowNos: rows.map((r) => r.rowNo),
          warnings,
          duplicateFreeze,
        })
      }
    }
    stockPlansRef.value = plans
    dotDraftsRef.value = dots
    // 重新生成计划后，上一轮提交结果已过期；允许按最新勾选再次提交
    commitResultRef.value = null
  }

  async function openDiff() {
    await buildConditionPlans()
    diffVisibleRef.value = true
  }

  async function commitPlans(selectedCodes: string[], selectedDotKeys: string[], reviewTime: string) {
    committingRef.value = true
    const result: ConditionCommitResult = { updatedPools: 0, createdDots: 0, duplicatedDots: 0, skippedFreeze: 0, failed: [] }
    try {
      for (const plan of stockPlansRef.value) {
        if (!selectedCodes.includes(plan.stockCode) || !plan.poolId || !Object.keys(plan.payload).length) continue
        try {
          await updateStockPool(plan.poolId, plan.payload)
          result.updatedPools += 1
          window.dispatchEvent(new CustomEvent('qz:stock-pool-changed', { detail: { stockCode: plan.stockCode } }))
        } catch (error: any) {
          result.failed.push({ key: plan.stockCode, message: error.response?.data?.message || error.message || '股池更新失败' })
        }
      }

      for (const draft of dotDraftsRef.value) {
        if (!selectedDotKeys.includes(draft.key) || draft.errors.length) continue
        if (draft.monitorPrice === null || draft.quantity === null) {
          result.failed.push({ key: `反弹买入第${draft.rowNo}行`, message: '监控价或数量缺失' })
          continue
        }
        try {
          const res: any = await createDoTRecord({
            direction: 'BUY_FIRST',
            stockCode: draft.stockCode,
            stockName: draft.stockName,
            securityType: getSecurityType(draft.stockCode),
            openPrice: draft.monitorPrice,
            openQty: draft.quantity,
            openTime: reviewTime || undefined,
            targetMode: 'RATE',
            triggerMode: 'DIP_BUY',
            triggerParams: {
              monitorPrice: draft.monitorPrice,
              bouncePct: draft.bouncePct,
              priceMode: 'trigger',
              validDays: draft.validDays,
            },
            note: draft.note,
            source: 'FORM',
          })
          if (res.code !== 0) throw new Error(res.message || '创建失败')
          if (res.data?.duplicated) result.duplicatedDots += 1
          else result.createdDots += 1
        } catch (error: any) {
          result.failed.push({ key: `反弹买入第${draft.rowNo}行`, message: error.response?.data?.message || error.message || '做T条件单创建失败' })
        }
      }
      window.dispatchEvent(new CustomEvent('qz:dot-records-changed'))
      commitResultRef.value = result
      if (result.failed.length) ElMessage.warning(`完成：股池 ${result.updatedPools} 只，做T新增 ${result.createdDots} 条，失败 ${result.failed.length} 项`)
      else ElMessage.success(`导入完成：股池 ${result.updatedPools} 只，做T新增 ${result.createdDots} 条，已存在 ${result.duplicatedDots} 条`)
      return result
    } finally {
      committingRef.value = false
    }
  }

  return {
    recognizingRef,
    committingRef,
    holdingsRef,
    conditionsRef,
    warningsRef,
    activeKindRef,
    previewVisibleRef,
    diffVisibleRef,
    stockPlansRef,
    dotDraftsRef,
    commitResultRef,
    selectedHoldingCount,
    excludedZeroCount,
    selectedConditionCount,
    canConfirmConditions,
    recognize,
    buildHoldingText,
    clearResults,
    openDiff,
    commitPlans,
  }
}
