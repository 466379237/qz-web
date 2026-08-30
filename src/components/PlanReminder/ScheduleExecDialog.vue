<template>
  <el-dialog
    :model-value="visible"
    title="定时任务执行完成"
    width="480px"
    append-to-body
    @update:model-value="emit('update:visible', $event)"
  >
    <div class="schedule-exec-dialog">
      <p class="schedule-exec-dialog__tip">
        以下定时任务已于今天自动执行完成：
      </p>
      <ul class="schedule-exec-dialog__list">
        <li v-for="item in items" :key="item.id" class="schedule-exec-dialog__item">
          <el-tag :type="taskTypeTagType(item.taskType)" size="small" effect="light">
            {{ taskTypeLabel(item.taskType) }}
          </el-tag>
          <span class="schedule-exec-dialog__name">{{ item.name }}</span>
          <span class="schedule-exec-dialog__time">{{ item.lastRunDate }}</span>
        </li>
      </ul>
    </div>
    <template #footer>
      <el-button @click="emit('update:visible', false)">知道了</el-button>
      <el-button type="primary" @click="goScheduledPlans">查看定时计划</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * 定时任务执行完成弹框（全局提示系统）
 * 由 usePlanReminder 轮询检测到今日新执行完成的规则后弹出，
 * 展示规则名称与任务类型，支持跳转「定时计划」页查看详情
 */
defineOptions({ name: 'ScheduleExecDialog' })

import { useRouter } from 'vue-router'
import type { ScheduledPlan } from '@/types'

const props = defineProps<{
  /** 弹框显隐（v-model） */
  visible: boolean
  /** 今日已执行完成的规则列表 */
  items: ScheduledPlan[]
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
}>()

const router = useRouter()

/** 任务类型 → 中文标签（与定时计划页约定一致） */
function taskTypeLabel(taskType?: string) {
  if (taskType === 'HOTSPOT_REFRESH') return '热点刷新'
  if (taskType === 'AI_ANALYSIS') return 'AI盯盘'
  return '计划'
}

/** 任务类型 → Tag 颜色：不同类型视觉区分 */
function taskTypeTagType(taskType?: string) {
  if (taskType === 'HOTSPOT_REFRESH') return 'warning'
  if (taskType === 'AI_ANALYSIS') return 'success'
  return 'primary'
}

function goScheduledPlans() {
  emit('update:visible', false)
  router.push('/plans/scheduled')
}
</script>

<style scoped>
.schedule-exec-dialog__tip {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--text-secondary, var(--text-tertiary));
}

.schedule-exec-dialog__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.schedule-exec-dialog__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 6px;
  border-radius: 6px;
  background: var(--bg-main, #f5f7fa);
}

.schedule-exec-dialog__item + .schedule-exec-dialog__item {
  margin-top: 8px;
}

.schedule-exec-dialog__name {
  flex: 1;
  font-size: 14px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.schedule-exec-dialog__time {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}
</style>
