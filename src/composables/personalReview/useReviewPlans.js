/**
 * 个人复盘 - 关联计划域
 * 从 usePersonalReview.js 抽离（拆分计划步骤 2）：
 * 每股关联计划查询/缓存、添加计划弹窗、计划复盘弹窗。
 *
 * 同时服务于两类场景：
 * 1) 个股复盘（依赖 currentHolding/currentNote：handleAddPlan() 无参调用，从当前持股笔记提取默认内容）
 * 2) 检查面板 / 独立渠道商持仓检查页（handleAddPlan(stock) 显式传入目标股票，默认内容留空）
 */
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { createWeeklyPlan, createBatchPlans, getWeeklyPlans, reviewWeeklyPlan } from '@/api/weeklyPlan'
import { createMemo } from '@/api/memo'
import { extractTomorrowPlanContent } from './noteParser'

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef|null} deps.currentHolding 当前股票（独立页可传 null）
 * @param {import('vue').ComputedRef<string>|null} deps.currentNote 当前股票复盘笔记（提取明天计划默认值；独立页可传 null）
 */
export function useReviewPlans({ currentHolding, currentNote }) {
  /** 添加计划弹框显隐 */
  const showPlanDialog = ref(false)
  /** 添加计划提交中状态 */
  const planSubmitting = ref(false)
  /** 添加计划弹窗的默认计划内容（取自复盘笔记【明天计划】段落） */
  const planDefaultContent = ref('')
  /**
   * 本次「添加计划」的目标股票（{ stockCode, stockName } | null）
   * 检查面板/独立页显式传入；个股复盘场景为 null（回退 currentHolding）
   */
  /** @type {import('vue').Ref<{ stockCode: string; stockName: string } | null>} */
  const planStock = ref(null)

  /** 当前股票的关联计划列表（按股票代码缓存，避免重复查询） */
  const stockPlansMap = ref({})
  /** 关联计划加载状态 */
  const stockPlansLoading = ref(false)
  /** 计划复盘弹窗显隐 */
  const showReviewPlanDialog = ref(false)
  /** 当前复盘的计划对象 */
  const currentReviewPlan = ref(null)
  /** 计划复盘提交状态 */
  const reviewPlanSubmitting = ref(false)

  /** 当前股票的全部关联计划 */
  const currentStockPlans = computed(() => {
    const code = currentHolding.value?.stockCode
    return code ? (stockPlansMap.value[code] || []) : []
  })

  /** 待复盘计划（PENDING + EXECUTED） */
  const pendingReviewPlans = computed(() => {
    return currentStockPlans.value.filter(p => p.status === 'PENDING' || p.status === 'EXECUTED')
  })

  /** 已复盘计划（REVIEWED） */
  const reviewedPlans = computed(() => {
    return currentStockPlans.value.filter(p => p.status === 'REVIEWED')
  })

  /**
   * 将计划日期归一为 YYYY-MM-DD（接口可能返回 ISO 时间串）
   */
  function normalizePlanDate(planDate) {
    if (!planDate) return ''
    return String(planDate).slice(0, 10)
  }

  /**
   * 查询当前股票的关联计划
   * - 默认 force=false（页面切股票、首次加载等「允许走缓存」场景）
   * - 复盘保存/新建计划后必须**显式传 { force: true }**，否则无法消除陈旧缓存
   * - ⭐ 服务器返回数据**全量替换**数组（而非 append），杜绝旧 PENDING 对象残留
   * - 返回最终 plans 数组，方便调用方链式消费
   */
  async function fetchStockPlans(stockCode, { force = false } = {}) {
    if (!stockCode) return []
    if (!force && stockPlansMap.value[stockCode]) return stockPlansMap.value[stockCode]
    try {
      stockPlansLoading.value = true
      const res = await getWeeklyPlans({ stockCode, pageSize: 100 })
      const plans = (res.data?.list || []).sort((a, b) => {
        return normalizePlanDate(b.planDate).localeCompare(normalizePlanDate(a.planDate))
      })
      // ⭐ 全量替换：即使 res 为空也用空数组覆盖，不再使用旧 { ...obj, [code]: plans } 但不清除旧 PENDING
      stockPlansMap.value[stockCode] = plans
      return plans
    } catch {
      stockPlansMap.value[stockCode] = []
      return []
    } finally {
      stockPlansLoading.value = false
    }
  }

  /** 打开计划复盘弹窗（已复盘计划禁止修改） */
  function handleReviewPlan(plan) {
    if (plan.status === 'REVIEWED') {
      ElMessage.info('该计划已复盘，无法修改')
      return
    }
    currentReviewPlan.value = plan
    showReviewPlanDialog.value = true
  }

  /** 计划复盘提交确认：调用 API 保存并强制刷新计划列表
   *  ⭐ 关键修复（保存成功→卡片立刻消失）：
   *   1. 乐观更新内存：API 成功后先替换内存中的 plan 对象（即使后续 force fetch 还没返回，UI 也已经是 REVIEWED）
   *   2. 明确 await fetchStockPlans(force=true)：用服务器权威值覆盖内存，避免竞态
   *   3. 返回 true/false 给子组件 ReviewPlanDialog：true → 子关弹窗；false → 子不关门，用户知道保存失败
   */
  async function handleReviewPlanConfirm(planId, data) {
    reviewPlanSubmitting.value = true
    try {
      const res = await reviewWeeklyPlan(planId, data)
      if (res?.code != null && res.code !== 0) {
        ElMessage.error(res.message || '计划复盘保存失败')
        return false  // ⭐ 子组件弹窗保持打开
      }
      ElMessage.success('计划复盘已保存')

      // 1. ⭐ 乐观更新内存：立刻把这只股票对应的 planId 替换为服务器返回的 REVIEWED 对象
      //    不依赖后续 fetchStockPlans 网络是否及时返回
      const code = currentHolding.value?.stockCode
      if (code) {
        const list = stockPlansMap.value[code]
        if (Array.isArray(list) && list.length) {
          const reviewedObj = res?.data
            ? { ...list[0], ...res.data, status: 'REVIEWED' }
            : null
          const idx = list.findIndex(p => p?.id === planId)
          if (idx >= 0) {
            if (reviewedObj) list.splice(idx, 1, reviewedObj)
            else list[idx] = { ...list[idx], status: 'REVIEWED', reviewedAt: new Date().toISOString() }
          }
        }

        // 2. ⭐ 强制刷新服务器权威值：全量替换，避免乐观更新时的信息不完整
        //    必须 await，避免「跳到下一只股票」的 watch 触发非强制 fetch 塞回旧值
        await fetchStockPlans(code, { force: true })
      }

      showReviewPlanDialog.value = false
      return true
    } catch (err) {
      ElMessage.error('计划复盘保存失败')
      return false
    } finally {
      reviewPlanSubmitting.value = false
    }
  }

  /**
   * 打开添加计划弹框
   * - 传入 stock（检查面板/独立页场景）：以该股票为目标，默认内容留空（无复盘笔记）
   * - 无参（个股复盘场景）：目标股票为当前持股，默认预填复盘笔记中的【明天计划】段落
   * @param {{ stockCode?: string; stockName?: string } | null} [stock]
   */
  const handleAddPlan = (stock = null) => {
    if (stock?.stockCode) {
      planStock.value = { stockCode: stock.stockCode, stockName: stock.stockName || '' }
      planDefaultContent.value = ''
    } else {
      planStock.value = null
      planDefaultContent.value = extractTomorrowPlanContent(currentNote.value)
    }
    showPlanDialog.value = true
  }

  /** 弹窗关闭时清空目标股票，避免下次打开残留 */
  watch(showPlanDialog, (v) => {
    if (!v) planStock.value = null
  })

  /** 计划表单确认提交 */
  const handlePlanConfirm = async (data) => {
    planSubmitting.value = true
    try {
      if (data.planEndDate) {
        // 多天计划：调用批量创建接口，后端按日期范围展开并跳过周末
        await createBatchPlans(data)
      } else {
        // 单日计划
        await createWeeklyPlan(data)
      }
      showPlanDialog.value = false
      ElMessage.success('计划已创建')
      // 计划归属股票：优先显式传入的目标股票，其次当前持股，最后表单自带的 stockCode
      const code = planStock.value?.stockCode || currentHolding.value?.stockCode || data.stockCode
      if (code) {
        await fetchStockPlans(code, { force: true })
      }
    } catch {
      ElMessage.error('创建计划失败')
    } finally {
      planSubmitting.value = false
    }
  }

  /** 备忘确认提交：调 memos API，成功关弹窗提示；备忘不参与计划缓存刷新 */
  const handleMemoConfirm = async (payload) => {
    planSubmitting.value = true
    try {
      await createMemo(payload)
      showPlanDialog.value = false
      ElMessage.success('备忘已保存')
    } catch {
      ElMessage.error('保存备忘失败')
    } finally {
      planSubmitting.value = false
    }
  }

  return {
    showPlanDialog, planSubmitting, planDefaultContent, planStock,
    stockPlansMap, stockPlansLoading,
    showReviewPlanDialog, currentReviewPlan, reviewPlanSubmitting,
    currentStockPlans, pendingReviewPlans, reviewedPlans, normalizePlanDate,
    fetchStockPlans, handleReviewPlan, handleReviewPlanConfirm,
    handleAddPlan, handlePlanConfirm, handleMemoConfirm,
  }
}
