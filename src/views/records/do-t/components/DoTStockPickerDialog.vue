<!--
 * 做T 持仓选股弹窗
 *
 * 为什么只允许从当前持仓选择：后端创建做T 记录强校验股票必须在当前持仓（quantity>0），
 * 非持仓会返回 2001；且反T 需要可卖底仓、正T 需要可卖底仓 + 可用资金，故不提供手输非持仓代码。
 * 持仓下拉样式与「添加监听」弹窗保持一致（可搜索、展示持仓数量/成本）。
-->
<template>
  <el-dialog
    v-model="visible"
    title="选择做T股票"
    width="480px"
    destroy-on-close
    :close-on-click-modal="false"
  >
    <el-form label-position="top" @submit.prevent>
      <el-form-item label="股票" required>
        <el-select
          v-model="selectedCodeRef"
          class="dot-stock-picker__control"
          filterable
          clearable
          :loading="loadingRef"
          placeholder="从当前持仓选择（可搜索名称或代码）"
          no-data-text="暂无可选持仓，请先上传持仓快照"
        >
          <el-option
            v-for="h in holdingsRef"
            :key="h.stockCode"
            :label="`${h.stockName} ${h.stockCode}`"
            :value="h.stockCode"
          >
            <div class="dot-stock-picker__option">
              <span>{{ h.stockName }} <span class="dot-stock-picker__code">{{ h.stockCode }}</span></span>
              <span class="dot-stock-picker__meta">
                持仓 {{ h.holdingQuantity }} 股 / 成本 {{ formatPrice(h.avgCostPrice, h.stockCode) }}
              </span>
            </div>
          </el-option>
        </el-select>
      </el-form-item>

      <!-- 空持仓：引导去上传快照（做T 以持仓底仓为前提） -->
      <el-alert
        v-if="!loadingRef && !loadErrorRef && holdingsRef.length === 0"
        title="当前没有持仓股票，做T 需要先上传持仓快照"
        type="info"
        :closable="false"
        show-icon
      >
        <div class="dot-stock-picker__empty-action">
          <el-button type="primary" size="small" @click="goUpload">去上传持仓</el-button>
        </div>
      </el-alert>

      <!-- 加载失败：允许重试，避免一次网络抖动封死入口 -->
      <el-alert
        v-if="loadErrorRef"
        :title="loadErrorRef"
        type="error"
        :closable="false"
        show-icon
      >
        <div class="dot-stock-picker__empty-action">
          <el-button size="small" @click="loadHoldings">重试</el-button>
        </div>
      </el-alert>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :disabled="!selectedCodeRef" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTStockPickerDialog' })

import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getHoldings } from '@/api/holding'
import { formatPrice } from '@/utils/format'
import type { HoldingItem } from '@/types'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [stock: { stockCode: string; stockName: string }]
}>()

const router = useRouter()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const holdingsRef = ref<HoldingItem[]>([])
const selectedCodeRef = ref('')
const loadingRef = ref(false)
const loadErrorRef = ref('')

/** 每次打开重新拉取，保证持仓新鲜；同时重置上次选择，避免串股 */
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    selectedCodeRef.value = ''
    loadErrorRef.value = ''
    void loadHoldings()
  },
)

async function loadHoldings(): Promise<void> {
  loadingRef.value = true
  try {
    const res = await getHoldings()
    if (res.code === 0) {
      holdingsRef.value = res.data ?? []
      loadErrorRef.value = ''
    } else {
      holdingsRef.value = []
      loadErrorRef.value = res.message || '持仓加载失败，请重试'
    }
  } catch {
    holdingsRef.value = []
    loadErrorRef.value = '网络异常，持仓加载失败，请重试'
  } finally {
    loadingRef.value = false
  }
}

function handleConfirm() {
  const hit = holdingsRef.value.find((h) => h.stockCode === selectedCodeRef.value)
  if (!hit) return
  emit('confirm', { stockCode: hit.stockCode, stockName: hit.stockName })
  visible.value = false
}

/** 空持仓引导：跳上传记录页并关闭弹窗 */
function goUpload() {
  visible.value = false
  void router.push('/trades')
}
</script>

<style scoped>
.dot-stock-picker__control {
  width: 100%;
}

.dot-stock-picker__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dot-stock-picker__code {
  margin-right: 4px;
  font-weight: 600;
  font-family: var(--font-mono, monospace);
}

.dot-stock-picker__meta {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-stock-picker__empty-action {
  margin-top: 8px;
}
</style>
