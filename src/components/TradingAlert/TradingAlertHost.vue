<template>
  <!-- 做T 盘中提醒宿主：无 DOM 展示，仅负责登录态下的未读提醒轮询与 ElNotification 弹窗 -->
</template>

<script setup lang="ts">
/**
 * 做T 盘中提醒宿主
 * 挂载在 AppLayout 中（与 PlanReminderHost 同级），登录后所有页面生效。
 * 通知由 ElNotification 传送到 body，故样式写在非 scoped 的 style 中。
 */
import { onMounted, onUnmounted } from 'vue'
import { useTradingAlerts } from '@/composables/useTradingAlerts'

defineOptions({ name: 'TradingAlertHost' })

const { startAlerts, stopAlerts } = useTradingAlerts()

onMounted(() => {
  startAlerts()
})

/* 退出登录/布局卸载时停止轮询，防止定时器泄漏与越权轮询 */
onUnmounted(() => {
  stopAlerts()
})
</script>

<style>
/* ElNotification 内容模板样式（弹窗被 teleport 到 body，scoped 选择器无法命中） */
.trading-alert-notification {
  min-width: 280px;
}

.trading-alert-notification__stock {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.trading-alert-notification__message {
  margin-bottom: 10px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
}

.trading-alert-notification__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
