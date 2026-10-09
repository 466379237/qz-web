<template>
  <!-- 市场状态确认弹窗：切股时 AI 推断状态与上次保存不一致（或首次）弹出，
       可手动改选，确认后保存状态并按状态自动调整网格档位（独立组件符合弹窗规范） -->
  <el-dialog
    :model-value="modelValue"
    title="市场状态确认"
    width="460px"
    :close-on-click-modal="false"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-alert
      type="info"
      :closable="false"
      show-icon
      :title="`股票「${stockName}（${stockCode}）」市场状态可能已变更`"
      :description="alertDesc"
    />
    <div class="market-status-dialog__options">
      <span class="market-status-dialog__label">当前市场状态：</span>
      <el-radio-group v-model="localSelected">
        <el-radio-button
          v-for="opt in MARKET_STATUS_OPTIONS"
          :key="opt.value"
          :value="opt.value"
        >
          {{ opt.label }}
        </el-radio-button>
      </el-radio-group>
    </div>
    <!-- 档位调整预览：随选择联动（确认前所见即所得），无调整时展示基准说明 -->
    <div v-if="tierTip" class="market-status-dialog__tier-tip">
      <el-icon><Grid /></el-icon>
      {{ tierTip }}
    </div>
    <div class="market-status-dialog__hint">
      确认后立即保存状态；该股已启动网格交易时，将按此状态自动调整「涨/跌」档位（可再手动修改）。
    </div>
    <template #footer>
      <el-button @click="handleSkip">本次跳过</el-button>
      <el-button type="primary" :disabled="!localSelected" @click="handleConfirm">确认</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
defineOptions({ name: 'MarketStatusDialog' })

import { computed, ref, watch } from 'vue'
import { Grid } from '@element-plus/icons-vue'
import { MARKET_STATUS_OPTIONS } from '@/constants/marketStatus'

const props = defineProps({
  /** 弹窗显隐（v-model） */
  modelValue: { type: Boolean, default: false },
  stockCode: { type: String, default: '' },
  stockName: { type: String, default: '' },
  /** AI 分析建议推断的状态 */
  aiStatus: { type: String, default: '' },
  /** 上次保存的状态（空=首次设置） */
  savedStatus: { type: String, default: '' },
  /** 选中状态（v-model:selected，弹窗内改选联动档位预览） */
  selected: { type: String, default: '' },
  /** 档位调整预览文案（由 useMarketStatus 按选中状态实时计算） */
  tierTip: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue', 'update:selected', 'confirm', 'skip'])

/** 弹窗内本地选中值：打开时同步 props.selected，改选实时上报驱动档位预览 */
const localSelected = ref('')

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) localSelected.value = props.selected
  },
)

/** 提示描述：AI 建议 + 上次保存对比（首次无保存值单独说明） */
const alertDesc = computed(() => {
  const saved = props.savedStatus
    ? `上次保存为「${props.savedStatus}」`
    : '尚未设置过市场状态'
  return `AI 分析建议：「${props.aiStatus || '-'}」；${saved}。请确认或修改后保存。`
})

/** 本次跳过：不保存、不改档位（会话内不再提示该股） */
function handleSkip() {
  emit('skip')
  emit('update:modelValue', false)
}

/** 确认：上报选中状态，由 useMarketStatus 统一处理保存与档位调整 */
function handleConfirm() {
  if (!localSelected.value) return
  emit('update:selected', localSelected.value)
  emit('confirm', localSelected.value)
}
</script>

<style scoped>
/* ===== 市场状态确认弹窗 ===== */
.market-status-dialog__options {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 10px 0 8px;
}

.market-status-dialog__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* 档位调整预览行：与 hint 弱化区分，突出可执行的档位结果 */
.market-status-dialog__tier-tip {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-color-primary);
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.market-status-dialog__hint {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
