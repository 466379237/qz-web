<!--
 * SmsDetailDialog 短信详情弹窗
 * 展示原始短信内容 + AI 解析结果对照
-->
<template>
  <el-dialog v-model="visible" title="短信详情" width="700px" @close="handleClose">
    <div v-if="sms" style="display: flex; gap: 16px;">
      <!-- 原始内容 -->
      <div style="flex: 1;">
        <h4 style="font-size: 13px; margin-bottom: 8px; color: var(--text-secondary);">原始短信</h4>
        <div style="background: var(--bg-main); padding: 12px; border-radius: var(--radius); font-size: 12px; line-height: 1.6; white-space: pre-wrap; word-break: break-all;">
          {{ sms.body }}
        </div>
        <div style="margin-top: 8px; font-size: 11px; color: var(--text-tertiary);">
          发送号码：{{ sms.address }} | 时间：{{ sms.smsDate }}
        </div>
      </div>
      <!-- 解析结果 -->
      <div style="flex: 1;">
        <h4 style="font-size: 13px; margin-bottom: 8px; color: var(--text-secondary);">AI 解析结果</h4>
        <div v-if="sms.parseStatus === 'PARSED' && sms.parseResult" style="background: var(--success-light); padding: 12px; border-radius: var(--radius); font-size: 12px;">
          <div v-for="(val, key) in parseResultDisplay" :key="key" style="margin-bottom: 6px;">
            <span style="color: var(--text-secondary);">{{ key }}：</span>
            <span>{{ val }}</span>
          </div>
        </div>
        <div v-else-if="sms.parseStatus === 'FAILED'" style="background: var(--danger-light); padding: 12px; border-radius: var(--radius); font-size: 12px; color: var(--danger);">
          解析失败
        </div>
        <div v-else style="background: var(--warning-light); padding: 12px; border-radius: var(--radius); font-size: 12px; color: var(--warning);">
          待解析中...
        </div>
      </div>
    </div>
    <div v-else style="text-align: center; padding: 40px;">
      <el-skeleton :rows="4" animated />
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { getSmsDetail } from '@/api/sms'
import type { SmsRecord } from '@/types'

const props = defineProps<{
  modelValue: boolean
  smsId?: number | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
}>()

const visible = ref(false)
const sms = ref<SmsRecord | null>(null)

const parseResultDisplay = computed(() => {
  if (!sms.value?.parseResult) return {}
  const r = sms.value.parseResult
  return {
    '股票代码': r.stockCode || '-',
    '股票名称': r.stockName || '-',
    '交易方向': r.action || r.tradeType || '-',
    '数量': r.quantity ? `${r.quantity}股` : '-',
    '价格': r.price ? `¥${r.price}` : '-',
    '金额': r.amount ? `¥${r.amount}` : '-',
    '来源': r.sourceName || '-',
  }
})

watch(() => props.modelValue, async (v) => {
  visible.value = v
  if (v && props.smsId) {
    try {
      const res = await getSmsDetail(props.smsId)
      sms.value = res.data
    } catch {
      sms.value = null
    }
  }
})

function handleClose() {
  emit('update:modelValue', false)
}
</script>
