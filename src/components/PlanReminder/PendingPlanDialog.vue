<template>
  <el-dialog
    :model-value="visible"
    title="待办计划提醒"
    width="720px"
    append-to-body
    @update:model-value="emit('update:visible', $event)"
  >
    <div class="pending-plan-dialog">
      <p class="pending-plan-dialog__tip">
        当前有 {{ plans.length }} 条今日待办计划，请确认是否执行：
      </p>
      <el-table :data="plans" size="small" border>
        <el-table-column label="标题" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.title || row.stockName || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="股票" min-width="120">
          <template #default="{ row }">
            <span>{{ row.stockName }}</span>
            <span class="pending-plan-dialog__code">{{ row.stockCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="动作" width="70" align="center">
          <template #default="{ row }">
            <!-- 颜色沿用计划日历约定：买入红 / 卖出绿 / 关注灰 -->
            <el-tag :type="actionTagType(row.action)" size="small" effect="light">
              {{ actionLabel(row.action) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="80" align="center">
          <template #default="{ row }">
            {{ priorityLabel(row.priority) }}
          </template>
        </el-table-column>
        <el-table-column label="内容" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.content || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button type="primary" size="small" text :loading="handlingIdRef === row.id" @click="handleExecute(row)">
              执行
            </el-button>
            <el-button type="warning" size="small" text :loading="handlingIdRef === row.id" @click="handleSkip(row)">
              跳过
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <template #footer>
      <el-button @click="emit('update:visible', false)">稍后处理</el-button>
      <el-button type="primary" @click="goCalendar">查看日历</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * 待办计划提醒弹框（全局提示系统）
 * 到配置时间点（默认 10:00 / 14:30）由 usePlanReminder 触发弹出，
 * 列出当日 PENDING 计划，支持弹框内直接「执行 / 跳过」或跳转计划日历处理
 */
defineOptions({ name: 'PendingPlanDialog' })

import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { updatePlanStatus } from '@/api/weeklyPlan'
import type { WeeklyPlan } from '@/types'

const props = defineProps<{
  /** 弹框显隐（v-model） */
  visible: boolean
  /** 当日待办计划列表 */
  plans: WeeklyPlan[]
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  /** 单条计划处理完成后通知父组件移除该条 */
  'plan-handled': [planId: number]
}>()

const router = useRouter()
/** 当前正在提交状态变更的计划 id，防止重复提交 */
const handlingIdRef = ref<number | null>(null)

function actionLabel(action: string) {
  const map: Record<string, string> = { BUY: '买入', SELL: '卖出', WATCH: '关注' }
  return map[action] || action
}

function actionTagType(action: string) {
  const map: Record<string, string> = { BUY: 'danger', SELL: 'success', WATCH: 'info' }
  return map[action] || 'info'
}

function priorityLabel(priority?: number) {
  if (priority === 1) return '高'
  if (priority === 3) return '低'
  return '中'
}

/** 更新计划状态；成功后通知父组件移除该条，全部处理完自动收起弹框 */
async function changeStatus(plan: WeeklyPlan, status: 'EXECUTED' | 'SKIPPED') {
  handlingIdRef.value = plan.id
  try {
    const res = await updatePlanStatus(plan.id, status)
    if (res.code !== 0) return
    ElMessage.success(`计划「${plan.title || plan.stockName}」已${status === 'EXECUTED' ? '执行' : '跳过'}`)
    emit('plan-handled', plan.id)
    if (props.plans.filter(p => p.id !== plan.id).length === 0) {
      ElMessage.success('今日待办计划已全部处理')
      emit('update:visible', false)
    }
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    handlingIdRef.value = null
  }
}

function handleExecute(plan: WeeklyPlan) {
  void changeStatus(plan, 'EXECUTED')
}

function handleSkip(plan: WeeklyPlan) {
  void changeStatus(plan, 'SKIPPED')
}

function goCalendar() {
  emit('update:visible', false)
  router.push('/plans/calendar')
}
</script>

<style scoped>
.pending-plan-dialog__tip {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--text-secondary, var(--text-tertiary));
}

.pending-plan-dialog__code {
  margin-left: 6px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}
</style>
