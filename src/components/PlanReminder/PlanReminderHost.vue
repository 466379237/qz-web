<template>
  <!-- 定时任务执行完成弹框：轮询检测到今日新执行完成的规则时弹出 -->
  <ScheduleExecDialog v-model:visible="scheduleExecVisibleRef" :items="scheduleExecPlansRef" />

  <!-- 待办计划提醒弹框：到配置时间点且当日存在 PENDING 计划时弹出 -->
  <PendingPlanDialog
    v-model:visible="pendingVisibleRef"
    :plans="pendingPlansRef"
    @plan-handled="removePendingPlan"
  />

  <!-- 今日盯盘 AI 分析结果通知：轮询检测到新生成的分析时弹出（独立于通用完成弹框） -->
  <AiAnalysisDialog
    v-model:visible="aiAnalysisVisibleRef"
    :items="aiAnalysisItemsRef"
    @seen="markAiAnalysisSeen"
  />
</template>

<script setup lang="ts">
/**
 * 全局提示系统宿主组件
 * 挂载在 AppLayout 中，登录后所有页面生效；
 * 两个弹框独立 v-model，互不阻塞，可同时弹出（Element Dialog 自然叠加）
 */
defineOptions({ name: 'PlanReminderHost' })

import { onMounted, onUnmounted } from 'vue'
import { usePlanReminder } from '@/composables/usePlanReminder'
import ScheduleExecDialog from './ScheduleExecDialog.vue'
import PendingPlanDialog from './PendingPlanDialog.vue'
import AiAnalysisDialog from './AiAnalysisDialog.vue'

const {
  scheduleExecPlansRef,
  scheduleExecVisibleRef,
  pendingPlansRef,
  pendingVisibleRef,
  aiAnalysisItemsRef,
  aiAnalysisVisibleRef,
  markAiAnalysisSeen,
  startReminder,
  stopReminder,
  removePendingPlan,
} = usePlanReminder()

onMounted(() => {
  startReminder()
})

/* 组件卸载时清理全部轮询定时器，防止内存泄漏 */
onUnmounted(() => {
  stopReminder()
})
</script>
