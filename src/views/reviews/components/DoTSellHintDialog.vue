<!--
 * 卖出做T 聊天式引导弹窗
 * 位置：个人复盘-个股复盘页（仅本页挂载）
 * 口径：检测到当日卖出但未登记反T首腿时弹出；用户确认后复用现有做T 预览/落库接口
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="做T 提示"
    width="520px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <div class="dot-sell-hint">
      <!-- AI 引导气泡：把检测事实说清楚，用户只需判断是否做T -->
      <div class="dot-sell-hint__bubble">
        <el-icon class="dot-sell-hint__bubble-icon"><ChatDotRound /></el-icon>
        <div class="dot-sell-hint__bubble-body">
          <template v-if="hint">
            <template v-if="hint.source === 'SNAPSHOT'">
              <p class="dot-sell-hint__line">
                检测到
                <strong>{{ hint.stockName }}（{{ hint.stockCode }}）</strong>
                持股数较上一交易日减少
                <strong>{{ hint.uncoveredQty }}</strong> 股（按持股快照对比），卖出价按当日现价估算为
                <strong>{{ formatPrice(hint.avgPrice) }}</strong> 元。
              </p>
            </template>
            <template v-else>
              <p class="dot-sell-hint__line">
                检测到今日卖出
                <strong>{{ hint.stockName }}（{{ hint.stockCode }}）</strong>
                <strong>{{ hint.totalSellQty }}</strong> 股，未登记做T部分
                <strong>{{ hint.uncoveredQty }}</strong> 股，均价
                <strong>{{ formatPrice(hint.avgPrice) }}</strong> 元，持股数已减少。
              </p>
            </template>
            <p class="dot-sell-hint__line">是否为反T（先卖后买）首腿？</p>
            <p
              v-if="hint.eligible && hint.suggestedQty < hint.uncoveredQty"
              class="dot-sell-hint__line dot-sell-hint__line--muted"
            >
              受冻结/可卖底仓限制，本次最多可登记 {{ hint.suggestedQty }} 股。
            </p>
          </template>
          <p v-else class="dot-sell-hint__line">暂无可登记的卖出记录。</p>
        </div>
      </div>

      <!-- 卖出明细：按成交时间展示，便于用户核对 -->
      <div v-if="hint && stage === 'guide'" class="dot-sell-hint__sells">
        <div
          v-for="sell in hint.sells"
          :key="sell.recordId"
          class="dot-sell-hint__sell"
        >
          <span>{{ sell.tradeTime || '持股数变化' }}</span>
          <span>{{ formatPrice(sell.price) }} 元 × {{ sell.qty }} 股</span>
        </div>
      </div>

      <!-- 预览：与落库同一算价内核 -->
      <div v-if="stage === 'preview' && preview" class="dot-sell-hint__preview">
        <div class="dot-sell-hint__metric">
          <span class="dot-sell-hint__metric-label">不亏价</span>
          <span class="dot-sell-hint__metric-value">{{ formatPrice(preview.breakevenClosePrice) }}</span>
        </div>
        <div class="dot-sell-hint__metric">
          <span class="dot-sell-hint__metric-label">目标价</span>
          <span class="dot-sell-hint__metric-value">{{ formatPrice(preview.targetClosePrice) }}</span>
        </div>
        <div class="dot-sell-hint__metric">
          <span class="dot-sell-hint__metric-label">预计费用</span>
          <span class="dot-sell-hint__metric-value">{{ formatMoney(preview.openFee?.total) }}</span>
        </div>
        <div class="dot-sell-hint__metric">
          <span class="dot-sell-hint__metric-label">可卖底仓</span>
          <span class="dot-sell-hint__metric-value">{{ preview.sellableQty ?? '-' }} 股</span>
        </div>
      </div>

      <!-- 数量/价格可调整：默认取后端建议值，价格可直接改成实际成交价 -->
      <div v-if="hint && stage !== 'success'" class="dot-sell-hint__qty">
        <span class="dot-sell-hint__qty-label">卖出价</span>
        <el-input-number
          :model-value="price"
          :min="0.01"
          :precision="priceDigits"
          :step="priceDigits === 2 ? 0.01 : 0.001"
          :disabled="previewing || submitting || stage === 'preview'"
          controls-position="right"
          @update:model-value="onPriceChange"
        />
        <span class="dot-sell-hint__qty-unit">元</span>
      </div>
      <div v-if="hint && stage !== 'success'" class="dot-sell-hint__qty">
        <span class="dot-sell-hint__qty-label">登记数量</span>
        <el-input-number
          :model-value="qty"
          :min="1"
          :step="100"
          :disabled="previewing || submitting || stage === 'preview'"
          controls-position="right"
          @update:model-value="onQtyChange"
        />
        <span class="dot-sell-hint__qty-unit">股</span>
      </div>

      <el-alert
        v-if="error"
        :title="error"
        type="warning"
        :closable="false"
        show-icon
        class="dot-sell-hint__error"
      />

      <div v-if="stage === 'success'" class="dot-sell-hint__success">
        已登记反T首腿，可在「记录管理-做T」中查看回补进度。
      </div>
    </div>

    <template #footer>
      <template v-if="stage === 'guide'">
        <el-button :disabled="previewing" @click="emit('dismiss')">这是减仓，不用登记</el-button>
        <el-button type="primary" :loading="previewing" @click="emit('preview')">登记做T</el-button>
      </template>
      <template v-else-if="stage === 'preview'">
        <el-button :disabled="submitting" @click="backToGuide">返回</el-button>
        <el-button
          type="primary"
          :loading="submitting"
          :disabled="!preview?.feasible || Boolean(error)"
          @click="emit('submit')"
        >
          确认登记
        </el-button>
      </template>
      <template v-else>
        <el-button type="primary" @click="emit('update:modelValue', false)">知道了</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ChatDotRound } from '@element-plus/icons-vue'
import { getPriceDigits } from '@/utils/format'
import type { DoTChatPreviewResult, DoTSellHint } from '@/types/doT'
import type { DoTSellHintStage } from '../composables/useDoTSellHint'

defineOptions({ name: 'DoTSellHintDialog' })

const props = defineProps<{
  modelValue: boolean
  hint: DoTSellHint | null
  stage: DoTSellHintStage
  qty: number
  price: number
  preview: DoTChatPreviewResult | null
  error: string
  previewing: boolean
  submitting: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'update:qty', value: number): void
  (e: 'update:price', value: number): void
  (e: 'preview'): void
  (e: 'submit'): void
  (e: 'dismiss'): void
  (e: 'back'): void
}>()

/** 当前股票价格小数位（股票 2 位 / ETF、可转债 3 位） */
const priceDigits = computed(() => getPriceDigits(props.hint?.stockCode))

function formatPrice(value?: number | null): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return n.toFixed(priceDigits.value)
}

function formatMoney(value?: number | null): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return `¥${n.toFixed(2)}`
}

function onQtyChange(value: number | undefined): void {
  emit('update:qty', Number(value) || 0)
}

function onPriceChange(value: number | undefined): void {
  emit('update:price', Number(value) || 0)
}

/** 返回引导步骤：由 composable 清空错误与预览，数量保留当前输入 */
function backToGuide(): void {
  emit('back')
}

/** 关闭弹窗：仅收起，不写「已忽略」标记 */
function handleVisibleChange(value: boolean): void {
  emit('update:modelValue', value)
}
</script>

<style scoped>
.dot-sell-hint {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dot-sell-hint__bubble {
  display: flex;
  gap: 8px;
  padding: 12px;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 10px;
}

.dot-sell-hint__bubble-icon {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--el-color-primary, #409eff);
}

.dot-sell-hint__bubble-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dot-sell-hint__line {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-primary, #303133);
}

.dot-sell-hint__line--muted {
  font-size: 12px;
  color: var(--el-text-color-secondary, #909399);
}

.dot-sell-hint__sells {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 12px;
  border: 1px dashed var(--el-border-color-light, #e4e7ed);
  border-radius: 8px;
}

.dot-sell-hint__sell {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--el-text-color-secondary, #909399);
}

.dot-sell-hint__preview {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 12px;
  background: var(--el-fill-color-lighter, #fafafa);
  border-radius: 8px;
}

.dot-sell-hint__metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dot-sell-hint__metric-label {
  font-size: 12px;
  color: var(--el-text-color-secondary, #909399);
}

.dot-sell-hint__metric-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary, #303133);
}

.dot-sell-hint__qty {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dot-sell-hint__qty-label {
  font-size: 13px;
  color: var(--el-text-color-regular, #606266);
}

.dot-sell-hint__qty-unit {
  font-size: 13px;
  color: var(--el-text-color-secondary, #909399);
}

.dot-sell-hint__error {
  margin-top: 4px;
}

.dot-sell-hint__success {
  padding: 12px;
  font-size: 13px;
  color: var(--el-color-success, #67c23a);
  background: var(--el-color-success-light-9, #f0f9eb);
  border-radius: 8px;
}
</style>
