<!--
 * 训练交易弹窗：一个入口承载「手动交易 / 条件单」两块内容
 * 复用原有面板组件，弹窗只负责容器与 Tab，不改变交易逻辑
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="交易"
    class="training-trade-dialog"
    width="min(640px, 94vw)"
    top="6vh"
    :close-on-click-modal="false"
    @update:model-value="handleVisible"
  >
    <el-tabs :model-value="tab" @update:model-value="handleTab">
      <el-tab-pane label="手动交易" name="manual">
        <ManualTradePanel
          :session="session"
          :close="close"
          :disabled="disabled"
          @trade="(side, qty) => emit('trade', side, qty)"
        />
      </el-tab-pane>
      <el-tab-pane label="条件单" name="order">
        <ConditionOrderPanel
          ref="orderPanelRef"
          :session="session"
          :price="price"
          :prev-close="prevClose"
          :disabled="disabled"
          @submit="emit('submit-order', $event)"
        />
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <el-button @click="handleVisible(false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import ManualTradePanel from './ManualTradePanel.vue'
import ConditionOrderPanel from './ConditionOrderPanel.vue'
import type { CreateTrainingOrderDto, TrainingSession } from '@/types'

defineOptions({ name: 'TrainingTradingDialog' })

defineProps<{
  modelValue: boolean
  tab: 'manual' | 'order'
  session: TrainingSession
  /** 当前交易日收盘价（手动交易成交价） */
  close: number
  /** 当前价（条件单默认价格） */
  price: number
  /** 前一交易日收盘价（计算涨跌幅） */
  prevClose?: number
  disabled: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:tab': [value: 'manual' | 'order']
  trade: [side: 'buy' | 'sell', qty: number]
  'submit-order': [dto: CreateTrainingOrderDto]
}>()

const orderPanelRef = ref<InstanceType<typeof ConditionOrderPanel> | null>(null)

function handleVisible(value: boolean): void {
  emit('update:modelValue', value)
}

/** el-tabs 的 name 类型为 string | number，这里收敛为业务 Tab */
function handleTab(name: string | number): void {
  emit('update:tab', name === 'order' ? 'order' : 'manual')
}

/** 条件单提交成功后由页面调用，重置价格类默认值 */
function resetOrderForm(): void {
  orderPanelRef.value?.reset()
}

defineExpose({ resetOrderForm })
</script>

<!--
 * 弹窗 Teleport 到 body，scoped 的 :deep 无法命中；
 * 这里用非 scoped 样式并限定 .training-trade-dialog 作用域，禁止 !important。
-->
<style>
.training-trade-dialog .el-dialog__body {
  max-height: 68vh;
  padding: 8px 10px;
  overflow-y: auto;
  background: var(--bg-main);
}

.training-trade-dialog .el-dialog__header {
  padding: 12px 16px;
  background: var(--bg-card);
  border-bottom: 1px solid var(--border-light);
}

.training-trade-dialog .el-dialog__footer {
  padding: 8px 16px 12px;
  background: var(--bg-card);
  border-top: 1px solid var(--border-light);
}
</style>
