<!--
 * 做T 监听名单 - 添加 / 编辑 / 续期弹窗
 *
 * 添加时股票默认「从当前持仓选择」（可搜索、显示持仓数量/成本），
 * 需要补录非持仓股票时打开开关，改走 /stocks/lookup 联想并打「非持仓」标签；
 * 监听时长三档必选，底部即时显示「预计监听到 YYYY-MM-DD 15:00」（口径见 utils/doTWatchWindow.ts）。
 * 表单状态与提交分支在 composables/useDoTWatchForm.ts，本组件只负责模板与事件接线。
-->
<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="520px"
    destroy-on-close
    @close="handleClose"
  >
    <el-form label-width="96px" @submit.prevent="handleSubmit">
      <el-form-item label="股票" required>
        <template v-if="stockLocked">
          <span class="dot-watch-dialog__stock">{{ stockDisplay }}</span>
          <el-tag v-if="item && !item.inHolding" size="small" type="info">非持仓</el-tag>
        </template>

        <template v-else-if="!manualModeRef">
          <el-select
            v-model="selectedHoldingCodeRef"
            class="dot-watch-dialog__control"
            filterable
            clearable
            :loading="holdingsLoadingRef"
            placeholder="从当前持仓选择（可搜索名称或代码）"
            no-data-text="暂无可选持仓"
            :disabled="submittingRef"
          >
            <el-option
              v-for="h in holdingsRef"
              :key="h.stockCode"
              :label="`${h.stockName} ${h.stockCode}`"
              :value="h.stockCode"
            >
              <div class="dot-watch-dialog__option">
                <span>{{ h.stockName }} <span class="dot-watch-dialog__code">{{ h.stockCode }}</span></span>
                <span class="dot-watch-dialog__meta">
                  持仓 {{ h.holdingQuantity }} 股 / 成本 {{ formatPrice(h.avgCostPrice, h.stockCode) }}
                </span>
              </div>
            </el-option>
          </el-select>
        </template>

        <template v-else>
          <el-autocomplete
            v-model="keywordRef"
            class="dot-watch-dialog__control"
            :fetch-suggestions="fetchSuggestions"
            :disabled="submittingRef"
            placeholder="输入代码或名称，如 600519 / 贵州茅台"
            value-key="value"
            clearable
            @select="handleSelect"
          >
            <template #default="{ item: suggestion }">
              <span class="dot-watch-dialog__code">{{ suggestion.code }}</span>
              <span>{{ suggestion.name }}</span>
            </template>
          </el-autocomplete>
          <el-tag size="small" type="info" class="dot-watch-dialog__tag">非持仓</el-tag>
        </template>
      </el-form-item>

      <el-form-item v-if="!stockLocked" label=" ">
        <el-switch
          v-model="manualModeRef"
          active-text="手动添加非持仓代码"
          :disabled="submittingRef"
        />
        <span v-if="!manualModeRef && holdingsRef.length === 0 && !holdingsLoadingRef" class="dot-watch-dialog__hint">
          暂无持仓，请先上传快照，或打开开关手动添加
        </span>
      </el-form-item>

      <el-form-item label="监听时长" required>
        <el-radio-group v-model="durationRef" :disabled="submittingRef || isEdit">
          <el-radio-button v-for="opt in DOT_MONITOR_DURATION_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </el-radio-button>
        </el-radio-group>
        <span v-if="isEdit" class="dot-watch-dialog__hint">修改时长请用列表的「续期」</span>
      </el-form-item>

      <el-form-item label="预计到期">
        <span :class="['dot-watch-dialog__preview', previewWarnRef && 'dot-watch-dialog__preview--warn']">
          {{ previewTextRef }}
        </span>
      </el-form-item>

      <el-form-item label="备注">
        <el-input
          v-model="noteRef"
          type="textarea"
          :rows="2"
          maxlength="128"
          show-word-limit
          placeholder="可选，如：等回调到 9.8 / 盯突破 10.2"
          :disabled="submittingRef"
        />
      </el-form-item>

      <el-form-item label="目标买入价">
        <el-input-number
          v-model="targetPriceRef"
          :precision="3"
          :min="0.001"
          :step="0.01"
          :controls="false"
          :disabled="submittingRef"
          placeholder="可选"
          class="dot-watch-dialog__number"
        />
        <div class="dot-watch-dialog__hint">仅作记录与展示，P0 不触发行情提醒</div>
      </el-form-item>

      <el-alert v-if="errorRef" :title="errorRef" type="error" :closable="false" show-icon />
    </el-form>

    <template #footer>
      <el-button :disabled="submittingRef" @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submittingRef" @click="handleSubmit">
        {{ isRenew ? '续期' : isEdit ? '保存' : '确定' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTWatchDialog' })

import { computed, watch } from 'vue'
import { useDoTWatchForm } from '@/composables/useDoTWatchForm'
import { formatPrice } from '@/utils/format'
import { DOT_MONITOR_DURATION_OPTIONS } from '@/utils/doTWatchWindow'
import type { DoTWatchItem } from '@/types/doT'

const props = withDefaults(defineProps<{
  modelValue: boolean
  /** 传入表示编辑或续期模式（代码不可改） */
  item?: DoTWatchItem | null
  /** 续期模式：只改时长并重置窗口 */
  renew?: boolean
}>(), {
  item: null,
  renew: false,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  success: [item: DoTWatchItem | null]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

const isEdit = computed(() => Boolean(props.item?.id) && !props.renew)
const isRenew = computed(() => Boolean(props.item?.id) && props.renew)
const stockLocked = computed(() => isEdit.value || isRenew.value)
const dialogTitle = computed(() => (isRenew.value ? '续期监听' : isEdit.value ? '编辑监听股票' : '添加监听股票'))
const stockDisplay = computed(() => (props.item ? `${props.item.stockName} ${props.item.stockCode}` : ''))

const {
  holdingsRef,
  holdingsLoadingRef,
  manualModeRef,
  selectedHoldingCodeRef,
  keywordRef,
  durationRef,
  noteRef,
  targetPriceRef,
  submittingRef,
  errorRef,
  previewTextRef,
  previewWarnRef,
  reset,
  fetchSuggestions,
  handleSelect,
  submit,
} = useDoTWatchForm()

/** 每次打开按当前模式初始化表单（添加时顺带拉取持仓） */
watch(() => props.modelValue, (open) => {
  if (open) reset(props.item)
})

async function handleSubmit() {
  const result = await submit({ item: props.item, renew: props.renew })
  if (!result.ok) return
  emit('success', result.item)
  visible.value = false
}

function handleClose() {
  visible.value = false
}
</script>

<style scoped>
.dot-watch-dialog__control {
  width: 100%;
}

.dot-watch-dialog__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dot-watch-dialog__code {
  margin-right: 4px;
  font-weight: 600;
  font-family: var(--font-mono, monospace);
}

.dot-watch-dialog__meta {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-watch-dialog__stock {
  margin-right: 8px;
  font-weight: 600;
}

.dot-watch-dialog__tag {
  margin-left: 8px;
}

.dot-watch-dialog__preview {
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-watch-dialog__preview--warn {
  color: var(--el-color-warning);
}

.dot-watch-dialog__hint {
  margin-left: 8px;
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-watch-dialog__number {
  width: 160px;
}
</style>
