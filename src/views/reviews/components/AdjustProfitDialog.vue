<template>
  <!-- 调整最高盈利弹窗：手动修改最高盈利锚点，重新计算警戒/撤离价格 -->
  <el-dialog
    v-model="visible"
    title="调整本轮最高盈利"
    width="560px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <el-form
      ref="adjustFormRef"
      :model="adjustForm"
      :rules="adjustFormRules"
      label-width="110px"
      class="adjust-highest-profit-form"
    >
      <!-- 当前最高盈利（只读） -->
      <el-form-item label="当前最高盈利">
        <span class="read-only-value" :class="formatPnlClass(currentHighestProfit)">
          {{ formatHighestProfit(currentHighestProfit) }}
        </span>
      </el-form-item>
      <!-- 当前盈亏（只读，参考） -->
      <el-form-item label="当前盈亏">
        <span class="read-only-value" :class="pnlInfo?.isProfit ? 'profit' : 'loss'">
          {{ pnlInfo?.text ?? '-' }}
        </span>
      </el-form-item>
      <!-- 输入新最高盈利 -->
      <el-form-item label="新最高盈利" prop="newHighestProfit">
        <el-input-number
          v-model="adjustForm.newHighestProfit"
          :precision="2"
          :step="100"
          :min="-10000000"
          :max="100000000"
          controls-position="right"
          style="width: 220px"
          placeholder="输入新的最高盈利（元）"
        />
        <div class="form-tip">
          支持任意数字（含负数/低于当前盈亏）。常用于：错过警戒线、新一轮买入重置。
        </div>
      </el-form-item>
    </el-form>

    <!-- 实时预览区块 -->
    <div v-if="adjustPreview" class="adjust-preview-block">
      <div class="preview-title">调整预览</div>

      <!-- 输入值低于当前盈亏：场景提示 -->
      <el-alert
        v-if="adjustPreview.belowCurrentUnrealized"
        type="warning"
        :closable="false"
        show-icon
        title="输入值低于当前实际盈亏"
        description="此操作通常用于「上午卖完下午又买入」新一轮持仓场景。后续若当日上传快照，实际盈亏超过该值时系统会自动覆盖回更高值。"
      />

      <!-- 模式切换或线%变化：醒目提示 -->
      <el-alert
        v-if="adjustPreview.lineChangedWarning.switched"
        :type="adjustPreview.mode === 'profit' ? 'success' : 'warning'"
        :closable="false"
        show-icon
      >
        <template #title>
          模式切换：{{ adjustPreview.oldMode === 'profit' ? '盈利模式' : '亏损模式' }}
          → {{ adjustPreview.mode === 'profit' ? '盈利模式' : '亏损模式' }}
        </template>
        <div class="line-change-details">
          <div>
            警戒线：{{ adjustPreview.lineChangedWarning.oldWarning.toFixed(2) }}%
            <el-icon><ArrowRight /></el-icon>
            <b>{{ adjustPreview.lineChangedWarning.newWarning.toFixed(2) }}%</b>
            <el-tag
              v-if="adjustPreview.lineChangedWarning.userPreservedWarning"
              size="small"
              type="info"
              class="preserve-tag"
            >保留用户自定义</el-tag>
            <el-tag v-else size="small" type="success" class="preserve-tag">同步字典默认</el-tag>
          </div>
          <div>
            撤离线：{{ adjustPreview.lineChangedWarning.oldWithdrawal.toFixed(2) }}%
            <el-icon><ArrowRight /></el-icon>
            <b>{{ adjustPreview.lineChangedWarning.newWithdrawal.toFixed(2) }}%</b>
            <el-tag
              v-if="adjustPreview.lineChangedWarning.userPreservedWithdrawal"
              size="small"
              type="info"
              class="preserve-tag"
            >保留用户自定义</el-tag>
            <el-tag v-else size="small" type="success" class="preserve-tag">同步字典默认</el-tag>
          </div>
        </div>
      </el-alert>

      <!-- 指标对比表：警戒/撤离价格、回撤比例 -->
      <div class="preview-grid">
        <div class="preview-row preview-row--header">
          <span>指标</span>
          <span>调整前</span>
          <span>调整后</span>
          <span>变化</span>
        </div>
        <div class="preview-row">
          <span class="row-label">警戒价格</span>
          <span>{{ formatPrice(adjustPreview.oldWarningPrice, currentHolding?.stockCode) }}</span>
          <span class="new-val warning-price">{{ formatPrice(adjustPreview.warningPrice, currentHolding?.stockCode) }}</span>
          <span :class="priceChangeClass(adjustPreview.warningPrice, adjustPreview.oldWarningPrice)">
            {{ formatDeltaPercent(adjustPreview.warningPrice, adjustPreview.oldWarningPrice) }}
          </span>
        </div>
        <div class="preview-row">
          <span class="row-label">撤离价格</span>
          <span>{{ formatPrice(adjustPreview.oldWithdrawalPrice, currentHolding?.stockCode) }}</span>
          <span class="new-val withdrawal-price">{{ formatPrice(adjustPreview.withdrawalPrice, currentHolding?.stockCode) }}</span>
          <span :class="priceChangeClass(adjustPreview.withdrawalPrice, adjustPreview.oldWithdrawalPrice)">
            {{ formatDeltaPercent(adjustPreview.withdrawalPrice, adjustPreview.oldWithdrawalPrice) }}
          </span>
        </div>
        <div class="preview-row">
          <span class="row-label">当前跌落</span>
          <span>{{ Number(adjustPreview.oldDrawdown || 0).toFixed(2) }}%</span>
          <span class="new-val">{{ adjustPreview.currentDrawdown.toFixed(2) }}%</span>
          <span :class="Number(adjustPreview.currentDrawdown) > Number(adjustPreview.oldDrawdown) ? 'down' : 'up'">
            {{ formatDeltaPercent(adjustPreview.currentDrawdown, adjustPreview.oldDrawdown, true) }}
          </span>
        </div>
      </div>

      <!-- 操作说明：明确告知用户后续快照覆盖行为 -->
      <div class="adjust-operation-tip">
        <el-icon><WarningFilled /></el-icon>
        <span>
          注意：后续上传快照时，若实际盈亏（unrealizedPnl）超过手动设置值，
          系统会自动保留更高值（符合「最高盈利」语义）。如需重置，请在快照后再次调整。
        </span>
      </div>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button
        type="primary"
        :loading="adjustSubmittingRef"
        :disabled="!adjustPreview"
        @click="confirmAdjustHighestProfit"
      >
        确认调整
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
defineOptions({ name: 'AdjustProfitDialog' })

import { ref, reactive, watch, nextTick } from 'vue'
import { ArrowRight, WarningFilled } from '@element-plus/icons-vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import {
  formatHighestProfit, formatPnlClass, priceChangeClass, formatDeltaPercent, formatPrice,
} from '../reviewFormatters'

/** 弹窗显隐（v-model） */
const visible = defineModel({ type: Boolean, default: false })

/** 个人复盘共享上下文 */
const {
  currentHolding, currentHighestProfit, pnlInfo, adjustSubmittingRef,
  previewAdjustHighestProfit, handleAdjustHighestProfit,
} = usePersonalReviewContext()

/** 调整弹窗表单 ref（ElementPlus 校验用） */
const adjustFormRef = ref()
/** 调整弹窗表单值 */
const adjustForm = reactive({
  newHighestProfit: 0,
})
/** 调整弹窗表单校验规则 */
const adjustFormRules = {
  newHighestProfit: [
    {
      required: true,
      validator: (_rule, value, cb) => {
        if (value === null || value === undefined || value === '') {
          cb(new Error('请输入新最高盈利值'))
          return
        }
        if (Number.isNaN(Number(value))) {
          cb(new Error('必须是有效数字'))
          return
        }
        cb()
      },
      trigger: ['change', 'blur'],
    },
  ],
}

/** 弹窗本地预览结果（watch adjustForm.newHighestProfit 计算） */
const adjustPreview = ref(null)

/** 打开时初始化：默认值 = 当前最高盈利；若为空用当前盈亏兜底 */
watch(visible, (val) => {
  if (!val) return
  const hp = Number(currentHighestProfit.value)
  const fallback = Number(currentHolding.value?.unrealizedPnl) || 0
  adjustForm.newHighestProfit = Number.isFinite(hp) ? hp : fallback
  const code = currentHolding.value?.stockCode
  adjustPreview.value = code ? previewAdjustHighestProfit(code, adjustForm.newHighestProfit) : null
  nextTick(() => adjustFormRef.value?.clearValidate?.())
})

/** 输入变化时实时刷新预览 */
watch(
  () => adjustForm.newHighestProfit,
  (val) => {
    const code = currentHolding.value?.stockCode
    if (!code) { adjustPreview.value = null; return }
    adjustPreview.value = previewAdjustHighestProfit(code, val)
  },
  { immediate: false }
)

/** 提交确认：调用 composable 的 handleAdjustHighestProfit 并关闭弹窗 */
async function confirmAdjustHighestProfit() {
  if (!adjustFormRef.value) return
  try {
    const valid = await adjustFormRef.value.validate()
    if (!valid) return
  } catch {
    return
  }
  const code = currentHolding.value?.stockCode
  if (!code) return
  const result = await handleAdjustHighestProfit(code, adjustForm.newHighestProfit)
  if (result) {
    visible.value = false
  }
}
</script>

<style scoped>
/* 盈亏颜色：红涨绿跌 */
.profit { color: var(--rise); }
.loss   { color: var(--fall); }

.read-only-value {
  font-weight: 600;
  font-size: 14px;
}

.adjust-highest-profit-form .form-tip {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  line-height: 1.6;
  margin-top: 6px;
}

.adjust-preview-block {
  margin-top: 8px;
  padding: 7px 8px;
  background: var(--el-bg-color-page, #f5f7fa);
  border-radius: 6px;
  border: 1px solid var(--el-border-color-lighter, var(--border));
}

.adjust-preview-block .preview-title {
  font-weight: 600;
  font-size: 14px;
  color: var(--text-primary, var(--text-primary));
  margin-bottom: 10px;
  padding-left: 6px;
  border-left: 3px solid var(--el-color-primary, var(--info));
}

.adjust-preview-block .line-change-details {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}
.adjust-preview-block .line-change-details > div {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.adjust-preview-block .preserve-tag {
  margin-left: 6px;
}

.preview-grid {
  margin-top: 6px;
  border: 1px solid var(--el-border-color-lighter, var(--border));
  border-radius: 6px;
  overflow: hidden;
  background: #fff;
}
.preview-row {
  display: grid;
  grid-template-columns: 0.8fr 1fr 1fr 1fr;
  gap: 8px;
  padding: 8px 6px;
  font-size: 13px;
  align-items: center;
}
.preview-row + .preview-row {
  border-top: 1px dashed var(--el-border-color-extra-light, #f2f6fc);
}
.preview-row--header {
  background: var(--el-bg-color-page, #f5f7fa);
  color: var(--text-secondary, var(--text-tertiary));
  font-weight: 600;
  font-size: 12px;
}
.preview-row .row-label {
  color: var(--text-secondary, var(--text-secondary));
  font-weight: 500;
}
.preview-row .new-val.warning-price {
  color: var(--el-color-warning, var(--warning));
  font-weight: 600;
}
.preview-row .new-val.withdrawal-price {
  color: var(--rise);
  font-weight: 600;
}
.preview-row .profit {
  color: var(--rise);
}
.preview-row .loss {
  color: var(--fall);
}
.preview-row .up {
  color: var(--rise);
}
.preview-row .down {
  color: var(--fall);
}

.adjust-operation-tip {
  margin-top: 7px;
  padding: 10px 6px;
  background: #fff8e6;
  color: #b88230;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.6;
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.adjust-operation-tip .el-icon {
  margin-top: 2px;
  flex-shrink: 0;
}
</style>
