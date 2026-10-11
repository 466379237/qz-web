<template>
  <!-- 环节1：渠道商股票确认（新建复盘流程首先展示，确认后直接进入个股复盘环节） -->
  <ChannelConfirmStep
    data-toc-key="channelConfirm"
    :check="store.channelHoldingCheck"
    :loading="store.channelHoldingCheckLoading"
    @confirm="handleConfirm"
    @add-stock="handleAddChannelStock"
    @remove-stock="store.removeChannelStock"
  />

  <!-- 渠道商新增股票弹窗：标题携带渠道商名称，明确操作对象 -->
  <ChannelStockDialog
    v-model="addStockDialogVisible"
    :channel-name="addStockChannelName"
    :loading="addStockSaving"
    @confirm="handleAddStockConfirm"
  />
</template>

<script setup lang="ts">
/**
 * 环节1（渠道商股票确认）页面 —— /reviews/personal/channel-confirm?uuid=xxx
 * 个人复盘拆分多路由改造：本页只读渠道商检查候选数据（store 检查域，父壳已预载），
 * 零个股数据（不加载行情/快照/股池表单）——个股提醒弹窗（冻结上涨/跌破价格线/市场状态确认）
 * 的触发 watch 只存在于环节2 页，本页从源头上不弹第二环节的弹窗。
 * 确认后经 store.exitChannelConfirm 跳转环节2 并启动检查项 AI 自动链。
 */
defineOptions({ name: 'ChannelConfirmPage' })

import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import ChannelConfirmStep from '@/components/reviews/ChannelConfirmStep.vue'
import ChannelStockDialog from '@/components/investment/ChannelStockDialog.vue'
// @ts-ignore - ChannelStockDialog 类型导出
import type { ChannelStockFormData } from '@/components/investment/ChannelStockDialog.vue'
import { addChannelStock } from '@/api/channel'
import { useReviewFlowStore } from '@/stores/reviewFlow'

const store = useReviewFlowStore()

/** 确认按钮：退出确认环节 → 跳转环节2（个股复盘）+ 启动检查项 AI 自动链（store 跨页持有） */
function handleConfirm() {
  store.exitChannelConfirm()
}

// 渠道商候选未就绪时兜底加载（父壳 loadCommonData 已预载，此处幂等）
onMounted(() => {
  if (!store.channelHoldingCheck) {
    store.loadChannelHoldingCheck()
  }
})

/* ===== 渠道商新增股票弹窗 ===== */

const addStockDialogVisible = ref(false)
const addStockChannelId = ref<number | null>(null)
/** 当前正在操作的渠道商名称（弹窗标题展示，明确操作对象） */
const addStockChannelName = ref('')
const addStockSaving = ref(false)

/** 打开渠道商新增股票弹窗（记录渠道商 id 与名称） */
function handleAddChannelStock(channelId: number, channelName: string) {
  addStockChannelId.value = channelId
  addStockChannelName.value = channelName || ''
  addStockDialogVisible.value = true
}

/**
 * 提交渠道商新增股票：组件已完成妙想校验与回填，直接落库并刷新
 */
async function handleAddStockConfirm(data: ChannelStockFormData) {
  if (!addStockChannelId.value) return
  addStockSaving.value = true
  try {
    await addChannelStock(addStockChannelId.value, {
      stockCode: data.stockCode.trim(),
      stockName: data.stockName.trim(),
      buyRange: data.buyRange.trim() || undefined,
      stopLossRange: data.stopLossRange.trim() || undefined,
      position: data.position.trim() || undefined,
      note: data.note.trim() || undefined,
    })
    ElMessage.success('已添加，请对新增股票进行 AI 分析')
    addStockDialogVisible.value = false
    // 强制刷新合并：新股票立即出现在对应渠道商分组
    await store.refreshChannelHoldingCheck()
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    addStockSaving.value = false
  }
}
</script>
