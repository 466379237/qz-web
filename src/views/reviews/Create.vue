<template>
  <div>
    <BaseCard body-padding="10px" style="margin-bottom: 8px;">
      <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 10px;">
        <el-button text @click="goBack">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
        <span style="font-size: 16px; font-weight: 500;">新建复盘</span>
      </div>

      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="复盘标题" prop="title">
          <el-input v-model="form.title" placeholder="请输入复盘标题，如：2024-01-15 持仓复盘" />
        </el-form-item>

        <el-form-item label="复盘日期" prop="reviewTime">
          <el-date-picker
            v-model="form.reviewTime"
            type="date"
            placeholder="选择复盘日期"
            style="width: 100%;"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>

        <el-form-item label="今天总体感受">
          <el-input
            v-model="form.overallFeeling"
            type="textarea"
            :rows="2"
            placeholder="记录今日交易的整体感受..."
            maxlength="255"
            show-word-limit
          />
        </el-form-item>

        <el-form-item label="今日持仓" prop="positionPercent">
          <el-input-number
            v-model="form.positionPercent"
            :min="0"
            :max="100"
            :precision="1"
            controls-position="right"
            style="width: 200px;"
          />
        </el-form-item>

        <el-divider content-position="left">上传持股数据</el-divider>

        <el-tabs v-model="uploadType" type="card">
          <el-tab-pane label="文本粘贴" name="text">
            <el-form-item label="持股数据">
              <el-input
                v-model="holdingText"
                type="textarea"
                :rows="10"
                placeholder="请粘贴持股数据，支持管道分隔或CSV/逗号分隔：&#10;格式一：证券代码 | 证券名称 | 持仓数量 | 最新价格（元） | 成本价（元）&#10;000063 | [中兴通讯](encyclopedia://xxx) | 1300 | 32.010 | 32.487&#10;格式二：代码,名称,数量,最新价,成本价,市值,盈亏,盈亏率&#10;000001,平安银行,1000,11.20,10.50,11200,700,6.67"
              />
            </el-form-item>
          </el-tab-pane>
          <el-tab-pane label="图片识别填充" name="image">
            <ReviewImageImportPanel
              v-model:preview-visible="imagePreviewVisible"
              :recognizing="imageRecognizing"
              :holdings="imageHoldings"
              :conditions="imageConditions"
              :warnings="imageWarnings"
              :selected-holding-count="selectedImageHoldingCount"
              :excluded-zero-count="excludedZeroHoldingCount"
              :selected-condition-count="selectedImageConditionCount"
              @recognize="handleRecognizeImage"
              @confirm-holdings="applyRecognizedHoldings"
              @review-conditions="openConditionDiff"
              @clear-results="clearImageResults"
            />
          </el-tab-pane>
          <el-tab-pane label="操作记录导入" name="ops">
            <el-form-item label="成交日期">
              <el-date-picker
                v-model="opsTradeDate"
                type="date"
                placeholder="选择成交日期"
                style="width: 240px;"
                value-format="YYYY-MM-DD"
                @change="handleOpsDateChange"
              />
              <el-button
                style="margin-left: 6px;"
                :loading="opsLoading"
                :disabled="!opsTradeDate"
                @click="loadOpsPreview"
              >
                加载预览
              </el-button>
            </el-form-item>
            <el-alert
              :type="opsAlertType"
              :closable="false"
              show-icon
              style="margin-bottom: 6px;"
              :title="opsAlertTitle"
            />
            <el-form-item v-if="opsTradeDate" label="操作明细">
              <el-table
                :data="opsPreviewList"
                v-loading="opsLoading"
                size="small"
                stripe
                max-height="240"
                empty-text="该日暂无操作记录"
                style="width: 100%;"
              >
                <el-table-column prop="tradeTime" label="时间" width="90" />
                <el-table-column prop="stockCode" label="代码" width="90" />
                <el-table-column prop="stockName" label="名称" min-width="100" />
                <el-table-column prop="direction" label="方向" width="90" />
                <el-table-column prop="quantity" label="数量" width="80" align="right" />
                <el-table-column prop="avgPrice" label="均价" width="90" align="right">
                  <template #default="{ row }">
                    {{ formatPrice(row.avgPrice, row.stockCode) }}
                  </template>
                </el-table-column>
                <el-table-column prop="shareBalance" label="股份余额" width="90" align="right">
                  <template #default="{ row }">
                    {{ row.shareBalance ?? '—' }}
                  </template>
                </el-table-column>
              </el-table>
            </el-form-item>
            <el-form-item v-if="opsHoldingSummary.length > 0" label="混合持股">
              <el-table :data="opsHoldingSummary" size="small" stripe max-height="240" style="width: 100%;">
                <el-table-column prop="stockCode" label="代码" width="100" />
                <el-table-column prop="stockName" label="名称" min-width="120" />
                <el-table-column prop="quantity" label="数量" width="100" align="right" />
                <el-table-column prop="brokerCostPrice" label="混合成本价" width="120" align="right">
                  <template #default="{ row }">
                    {{ formatPrice(row.brokerCostPrice, row.stockCode) }}
                  </template>
                </el-table-column>
                <el-table-column prop="source" label="来源" width="100">
                  <template #default="{ row }">
                    {{ opsSourceLabel(row.source) }}
                  </template>
                </el-table-column>
              </el-table>
              <div style="margin-top: 8px; font-size: 12px; color: var(--el-text-color-secondary);">
                共 {{ opsHoldingSummary.length }} 只（含无成交结转）；成本为券商成本，上传后仍会摊入资金持有成本
              </div>
            </el-form-item>
          </el-tab-pane>
        </el-tabs>

        <el-form-item>
          <el-button type="primary" @click="handleSubmit" :loading="submitting">
            {{ submitting ? '正在创建复盘...' : '提交并开始个人复盘' }}
          </el-button>
          <el-button @click="goBack">取消</el-button>
        </el-form-item>
      </el-form>
    </BaseCard>

    <ReviewImageResultDialog
      v-model="imagePreviewVisible"
      :holdings="imageHoldings"
      :conditions="imageConditions"
      :initial-tab="imageActiveKind"
      @confirm="handleImageResultConfirm"
    />
    <ReviewImportDiffDialog
      v-model="conditionDiffVisible"
      :plans="stockImportPlans"
      :dots="dotImportDrafts"
      :committing="conditionCommitting"
      :result="conditionCommitResult"
      @confirm="handleConditionCommit"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewCreate' })

import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import type { FormInstance, FormRules } from 'element-plus'
import { BaseCard } from '@/components/base'
import { createReview } from '@/api/review'
import { getLatestTradingDay } from '@/api/tradingCalendar'
import { uploadSnapshot, checkSnapshotDate } from '@/api/holding'
import { getOpsMergePreview, uploadSnapshotFromOperationRecords } from '@/api/operationRecord'
import { detectBuyPlans } from '@/api/buyPlan'
import { getMissingQuotes, confirmNewListings } from '@/composables/useNewListingConfirm'
import { formatPrice } from '@/utils/format'
import ReviewImageImportPanel from '@/views/reviews/components/ReviewImageImportPanel.vue'
import ReviewImageResultDialog from '@/views/reviews/components/ReviewImageResultDialog.vue'
import ReviewImportDiffDialog from '@/views/reviews/components/ReviewImportDiffDialog.vue'
import { useReviewImageImport } from '@/views/reviews/composables/useReviewImageImport'
import type { OpsHoldingSource, OpsMergedHolding, OpsMergePreviewResult } from '@/types'
import { nowBeijing as dayjs } from '@/utils/dayjs'

const router = useRouter()
const route = useRoute()
const formRef = ref<FormInstance>()
const submitting = ref(false)
const uploadType = ref<'text' | 'ops' | 'image'>('text')
const holdingText = ref('')

/** 截图识别只先填充表单；条件单在独立 diff 弹窗确认后才写股池/做T */
const {
  recognizingRef: imageRecognizing,
  committingRef: conditionCommitting,
  holdingsRef: imageHoldings,
  conditionsRef: imageConditions,
  warningsRef: imageWarnings,
  activeKindRef: imageActiveKind,
  previewVisibleRef: imagePreviewVisible,
  diffVisibleRef: conditionDiffVisible,
  stockPlansRef: stockImportPlans,
  dotDraftsRef: dotImportDrafts,
  commitResultRef: conditionCommitResult,
  selectedHoldingCount: selectedImageHoldingCount,
  excludedZeroCount: excludedZeroHoldingCount,
  selectedConditionCount: selectedImageConditionCount,
  recognize: recognizeImage,
  buildHoldingText,
  clearResults: clearImageResults,
  openDiff: openConditionDiff,
  commitPlans: commitConditionPlans,
} = useReviewImageImport(() => form.reviewTime)
/** 从上传记录跳转时传入的 batchId（跳过上传步骤） */
const batchId = ref('')

/** 操作记录导入 */
const opsTradeDate = ref('')
const opsLoading = ref(false)
const opsPreview = ref<OpsMergePreviewResult | null>(null)

const form = reactive({
  title: '',
  reviewTime: '',
  note: '',
  overallFeeling: '',
  positionPercent: null as number | null,
})

const rules: FormRules = {
  title: [{ required: true, message: '请输入复盘标题', trigger: 'blur' }],
  positionPercent: [{ required: true, message: '请输入今日持仓百分比', trigger: 'blur' }],
}

// 设置默认值（先按今天渲染，接口返回后校正为最近交易日）
form.title = `${dayjs().format('YYYY-MM-DD')} 持仓复盘`
form.reviewTime = dayjs().format('YYYY-MM-DD')

/** 路由 query 带入的标题（上传记录跳转时优先使用） */
const queryTitle = typeof route.query.title === 'string' ? route.query.title : ''

// 从路由 query 中读取 batchId 和标题（覆盖默认值）
if (route.query.batchId) {
  batchId.value = route.query.batchId as string
  if (queryTitle) {
    form.title = queryTitle
  }
}

/**
 * 默认复盘日期取「最近交易日」：当天为交易日取当天，周末/节假日取上一交易日
 * 接口异常时保留同步默认值（今天），不阻塞页面
 */
async function initDefaultReviewDate() {
  try {
    const res = await getLatestTradingDay()
    const latest = res.data?.date
    if (!latest) return
    form.reviewTime = latest
    form.title = queryTitle || `${latest} 持仓复盘`
  } catch {
    // 请求拦截器已统一提示，保留今日默认
  }
}

onMounted(initDefaultReviewDate)

const DEFAULT_OPS_ALERT =
  '与上一复盘持仓混合计算真实券商成本；当日无成交股票自动结转；导入日须为上一复盘后的下一交易日（会更新股池）'

const opsPreviewList = computed(() => opsPreview.value?.records || [])
const opsHoldingSummary = computed<OpsMergedHolding[]>(() => opsPreview.value?.holdings || [])
const opsCanSubmit = computed(() => {
  if (!opsPreview.value) return false
  return opsPreview.value.continuityOk && opsHoldingSummary.value.length > 0
})
const opsAlertType = computed<'info' | 'success' | 'warning' | 'error'>(() => {
  if (!opsPreview.value) return 'info'
  if (!opsPreview.value.continuityOk) return 'error'
  if (opsHoldingSummary.value.length === 0) return 'warning'
  return 'success'
})
const opsAlertTitle = computed(() => {
  if (!opsPreview.value) return DEFAULT_OPS_ALERT
  return opsPreview.value.message || DEFAULT_OPS_ALERT
})

function opsSourceLabel(source: OpsHoldingSource) {
  if (source === 'carry') return '结转'
  if (source === 'new') return '新开'
  return '混合'
}

function goBack() {
  router.back()
}

async function handleRecognizeImage(kind: 'holdings' | 'conditions', files: File[]) {
  imageActiveKind.value = kind
  await recognizeImage(kind, files)
}

/** 持仓识别结果只回填文本，不提前上传；用户仍可在文本框继续修改 */
function applyRecognizedHoldings() {
  const text = buildHoldingText()
  if (!text) {
    ElMessage.warning('没有可导入的正持仓，请检查勾选与股票代码')
    return
  }
  holdingText.value = text
  uploadType.value = 'text'
  ElMessage.success(`已填充 ${text.split('\n').length} 只正持仓，请核对后提交`)
}

/** 在当前识别结果弹窗中确认：持仓填充文本；条件单继续打开差异确认 */
function handleImageResultConfirm(kind: 'holdings' | 'conditions') {
  if (kind === 'holdings') {
    applyRecognizedHoldings()
  } else {
    void openConditionDiff()
  }
}

async function handleConditionCommit(payload: { stockCodes: string[]; dotKeys: string[] }) {
  await commitConditionPlans(payload.stockCodes, payload.dotKeys, form.reviewTime)
}

async function handleOpsDateChange(val: string | null) {
  opsPreview.value = null
  if (!val) return
  // 同步复盘日期与标题
  form.reviewTime = val
  form.title = `${val} 持仓复盘`
  await loadOpsPreview()
}

async function loadOpsPreview() {
  if (!opsTradeDate.value) {
    ElMessage.warning('请先选择成交日期')
    return
  }
  opsLoading.value = true
  try {
    const res = await getOpsMergePreview(opsTradeDate.value)
    opsPreview.value = res.data || null
    if (!opsPreview.value) {
      ElMessage.warning('预检无返回数据')
      return
    }
    if (!opsPreview.value.continuityOk) {
      ElMessage.error(opsPreview.value.message || '连续交易日校验未通过')
    } else if (opsPreview.value.records.length === 0) {
      ElMessage.warning(`成交日期 ${opsTradeDate.value} 没有操作记录`)
    } else if (opsHoldingSummary.value.length === 0) {
      ElMessage.warning(opsPreview.value.message || '混合后无剩余持仓')
    }
  } catch (e: any) {
    opsPreview.value = null
    ElMessage.error(e.response?.data?.message || e.message || '加载操作记录预检失败')
  } finally {
    opsLoading.value = false
  }
}

/**
 * 上传快照同日预检（一个日期只能有一个快照）：
 * 该日期已存在快照时弹出覆盖确认框，用户确认后返回 'overwrite'，取消返回 'cancel'，无冲突返回 'ok'
 * @param dateStr 快照日期 YYYY-MM-DD
 */
async function checkAndConfirmOverwrite(dateStr: string): Promise<'overwrite' | 'ok' | 'cancel'> {
  try {
    const checkRes = await checkSnapshotDate(dateStr)
    if (!checkRes.data?.exists) return 'ok'
    const { stockCount, title, reviewExists } = checkRes.data
    const titleText = title ? `（标题：${title}）` : ''
    const reviewText = reviewExists ? '，且该批次已关联复盘，覆盖后复盘将被删除' : ''
    const confirmed = await ElMessageBox.confirm(
      `${dateStr} 已有快照${titleText}（${stockCount ?? 0} 条记录）${reviewText}，是否覆盖？`,
      '快照日期重复',
      {
        confirmButtonText: '覆盖上传',
        cancelButtonText: '取消',
        type: 'warning',
      }
    ).catch(() => false)
    return confirmed ? 'overwrite' : 'cancel'
  } catch {
    // 预检失败不阻塞上传（后端 uploadSnapshot 会做兜底校验）
    return 'ok'
  }
}

async function handleSubmit() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return

    submitting.value = true
    try {
      let finalBatchId = batchId.value
      // 累计文本粘贴 / 操作记录导入 两种快照上传方式的渠道商匹配数量（用于最后统一提示）
      let totalChannelMatched = 0
      // 用户已确认为「新股/新债」的证券代码：上传与建复盘共用，一次提交只确认一次
      let newListingCodes: string[] | undefined

      if (!finalBatchId) {
        if (uploadType.value === 'text' || uploadType.value === 'image') {
          // 图片识别确认后会切回 text；若用户未切换直接提交，也按已回填的文本处理
          const content = holdingText.value.trim()
          if (!content) {
            ElMessage.warning('请粘贴持股数据')
            submitting.value = false
            return
          }
          const snapshotDate = form.reviewTime || dayjs().format('YYYY-MM-DD')
          // 同日唯一快照校验：已有则弹框确认是否覆盖；取消则中止
          const action = await checkAndConfirmOverwrite(snapshotDate)
          if (action === 'cancel') {
            submitting.value = false
            return
          }
          let snapshotRes = await uploadSnapshot(
            content,
            snapshotDate,
            form.title || undefined,
            action === 'overwrite',
            newListingCodes,
          )
          // 存在无行情证券（新股/新债）→ 确认后带 newListingCodes 重试
          const missing = getMissingQuotes(snapshotRes)
          if (missing) {
            const codes = await confirmNewListings(missing)
            if (!codes) {
              submitting.value = false
              return
            }
            newListingCodes = codes
            snapshotRes = await uploadSnapshot(
              content,
              snapshotDate,
              form.title || undefined,
              action === 'overwrite',
              newListingCodes,
            )
          }
          if (snapshotRes.code !== 0 || !snapshotRes.data) {
            throw new Error(snapshotRes.message || '上传快照失败，请重试')
          }
          finalBatchId = snapshotRes.data.batchId
          if (snapshotRes.data.channelMatchedCount && snapshotRes.data.channelMatchedCount > 0) {
            totalChannelMatched += snapshotRes.data.channelMatchedCount
          }
        } else {
          // 操作记录导入（须通过连续交易日校验且已混合出持股）
          if (!opsTradeDate.value) {
            ElMessage.warning('请选择成交日期')
            submitting.value = false
            return
          }
          if (!opsPreview.value) {
            ElMessage.warning('请先加载预览')
            submitting.value = false
            return
          }
          if (!opsCanSubmit.value) {
            ElMessage.warning(opsPreview.value.message || '预检未通过，无法提交')
            submitting.value = false
            return
          }
          // 同日唯一快照校验：成交日已有快照则弹框确认是否覆盖；取消则中止
          const action = await checkAndConfirmOverwrite(opsTradeDate.value)
          if (action === 'cancel') {
            submitting.value = false
            return
          }
          let snapshotRes = await uploadSnapshotFromOperationRecords(
            opsTradeDate.value,
            form.title || undefined,
            action === 'overwrite',
            newListingCodes,
          )
          // 存在无行情证券（新股/新债）→ 确认后带 newListingCodes 重试
          const missing = getMissingQuotes(snapshotRes)
          if (missing) {
            const codes = await confirmNewListings(missing)
            if (!codes) {
              submitting.value = false
              return
            }
            newListingCodes = codes
            snapshotRes = await uploadSnapshotFromOperationRecords(
              opsTradeDate.value,
              form.title || undefined,
              action === 'overwrite',
              newListingCodes,
            )
          }
          if (snapshotRes.code !== 0 || !snapshotRes.data) {
            throw new Error(snapshotRes.message || '操作记录上传快照失败，请重试')
          }
          finalBatchId = snapshotRes.data.batchId
          if (snapshotRes.data.channelMatchedCount && snapshotRes.data.channelMatchedCount > 0) {
            totalChannelMatched += snapshotRes.data.channelMatchedCount
          }
          // 买入计划 / 违纪检测：必须在快照上传成功之后、createReview 之前
          // （预览阶段股池还没有新股票，提前检测会误判；失败只提示，不阻断复盘创建）
          try {
            const detectRes = await detectBuyPlans({ tradeDate: opsTradeDate.value })
            if (detectRes.data && !detectRes.data.skipped && detectRes.data.violations.length > 0) {
              ElMessage.info(`已登记 ${detectRes.data.violations.length} 条买入计划/违纪提醒，可在个股复盘页查看`)
            }
          } catch {
            ElMessage.warning('违纪检测未执行，可在个股复盘页手动设为基数')
          }
        }
      }

      // 已有 batchId（从上传记录跳转或刚上传），直接创建复盘
      let reviewRes = await createReview({
        title: form.title,
        reviewTime: form.reviewTime || undefined,
        note: form.note || undefined,
        batchId: finalBatchId,
        overallFeeling: form.overallFeeling || undefined,
        positionPercent: form.positionPercent || undefined,
        newListingCodes,
      })

      // 从既有批次建复盘时（上传阶段未触发）同样可能遇到无行情证券 → 确认后重试
      const missingReviewQuotes = getMissingQuotes(reviewRes)
      if (missingReviewQuotes) {
        const codes = await confirmNewListings(missingReviewQuotes)
        if (!codes) {
          submitting.value = false
          return
        }
        newListingCodes = codes
        reviewRes = await createReview({
          title: form.title,
          reviewTime: form.reviewTime || undefined,
          note: form.note || undefined,
          batchId: finalBatchId,
          overallFeeling: form.overallFeeling || undefined,
          positionPercent: form.positionPercent || undefined,
          newListingCodes,
        })
      }
      if (reviewRes.code !== 0 || !reviewRes.data) {
        throw new Error(reviewRes.message || '创建复盘失败')
      }

      // AI 分析在后端异步执行：跳转个人复盘页先展示「渠道商股票确认」环节，
      // 确认期间个人复盘 AI 在后台并行执行，进度在该页轮询展示
      ElMessage.success('复盘创建成功，AI 分析已在后台启动，请先确认渠道商股票')
      // 渠道商自动匹配提示：快照上传时若有股票来源为空且被渠道商匹配成功，则提示数量
      if (totalChannelMatched > 0) {
        ElMessage.info(`本次快照共 ${totalChannelMatched} 只股票从渠道商自动匹配了来源与参考价格`)
      }
      // 清仓股票条件单清理提醒：常驻文案（不自动消失），ElMessage 挂 body 层跨路由跳转仍可见
      const reminders = reviewRes.data.conditionOrderReminders || []
      if (reminders.length) {
        ElMessage.warning({ message: reminders.join('；'), duration: 0, showClose: true })
      }
      // 个人复盘拆分多路由改造：新建复盘直接进入环节1（渠道商确认）子路由
      router.push({ path: '/reviews/personal/channel-confirm', query: { uuid: reviewRes.data.uuid } })
    } catch (e: any) {
      ElMessage.error(e.response?.data?.message || e.message || '创建失败')
      console.error('创建复盘失败', e)
    } finally {
      submitting.value = false
    }
  })
}
</script>
