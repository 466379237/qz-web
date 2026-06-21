<!--
 * 周计划管理模块
 * 支持翻周查看、状态筛选、CRUD、状态流转
 * 无 /weekly-plans/current 接口，前端用 weekYear+weekNumber 传参
-->
<template>
  <div>
    <!-- 顶部操作栏 -->
    <el-card shadow="never" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 16px;">
          <el-button @click="prevWeek" text><</el-button>
          <span style="font-size: 14px; font-weight: 500;">
            {{ store.currentWeek.weekYear }} 年第 {{ store.currentWeek.weekNumber }} 周
          </span>
          <el-button @click="nextWeek" text>></el-button>
          <el-select v-model="store.statusFilter" placeholder="全部状态" clearable size="small" style="width: 110px;" @change="store.fetchPlans()">
            <el-option label="待执行" value="PENDING" />
            <el-option label="已执行" value="EXECUTED" />
            <el-option label="已取消" value="CANCELLED" />
          </el-select>
        </div>
        <el-button type="primary" size="small" @click="showCreate">+ 新建计划</el-button>
      </div>
    </el-card>

    <!-- 统计栏 -->
    <div style="display: flex; gap: 16px; margin-bottom: 12px; font-size: 12px; color: var(--text-secondary);">
      <span>本周计划: <strong>{{ store.stats.total }}</strong></span>
      <span>待执行: <strong style="color: var(--info);">{{ store.stats.pending }}</strong></span>
      <span>已执行: <strong style="color: var(--success);">{{ store.stats.executed }}</strong></span>
      <span>已取消: <strong style="color: var(--text-tertiary);">{{ store.stats.cancelled }}</strong></span>
    </div>

    <!-- 列表 -->
    <el-card shadow="never">
      <el-table :data="store.plans" v-loading="store.loading" stripe style="width: 100%; font-size: 13px;">
        <el-table-column label="股票" min-width="140">
          <template #default="{ row }"><strong>{{ row.stockName }}</strong> {{ row.stockCode }}</template>
        </el-table-column>
        <el-table-column label="操作" width="70">
          <template #default="{ row }">
            <span class="badge" :class="{ 'badge-buy': row.action === 'BUY', 'badge-sell': row.action === 'SELL' }">
              {{ actionMap[row.action as keyof typeof actionMap] || row.action }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="targetPrice" label="目标价" width="100" align="right">
          <template #default="{ row }">{{ row.targetPrice ? formatMoney(row.targetPrice) : '-' }}</template>
        </el-table-column>
        <el-table-column prop="note" label="备注" min-width="160">
          <template #default="{ row }">{{ row.note || '-' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <span class="badge" :class="{
              'badge-wait': row.status === 'PENDING',
              'badge-done': row.status === 'EXECUTED',
              'badge-cancel': row.status === 'CANCELLED',
            }">
              {{ planStatusMap[row.status as keyof typeof planStatusMap] || row.status }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <template v-if="row.status === 'PENDING'">
              <el-button size="small" text type="primary" @click="showEdit(row)">编辑</el-button>
              <el-button size="small" text type="success" @click="handleExec(row)">完成</el-button>
              <el-button size="small" text type="danger" @click="handleCancel(row)">取消</el-button>
            </template>
            <template v-else-if="row.status === 'EXECUTED'">
              <el-button size="small" text type="primary" @click="handleDelete(row)">删除</el-button>
            </template>
            <template v-else>
              <el-button size="small" text type="danger" @click="handleDelete(row)">删除</el-button>
            </template>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <WeeklyPlanDialog v-model="dialogVisible" :plan="editingPlan" @confirm="handleConfirm" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useWeeklyPlanStore } from '@/stores/weeklyPlan'
import { updateWeeklyPlan, deleteWeeklyPlan } from '@/api/weeklyPlan'
import { ElMessage, ElMessageBox } from 'element-plus'
import { formatMoney } from '@/utils/format'
import type { WeeklyPlan, WeeklyPlanDto } from '@/types'
import WeeklyPlanDialog from './WeeklyPlanDialog.vue'

const actionMap: Record<string, string> = { BUY: '买入', SELL: '卖出', WATCH: '观望' }
const planStatusMap: Record<string, string> = { PENDING: '待执行', EXECUTED: '已执行', CANCELLED: '已取消' }

const store = useWeeklyPlanStore()
const dialogVisible = ref(false)
const editingPlan = ref<WeeklyPlan | null>(null)

onMounted(() => store.fetchPlans())

function prevWeek() {
  const { weekYear, weekNumber } = store.currentWeek
  if (weekNumber <= 1) {
    store.setWeek(weekYear - 1, 52)
  } else {
    store.setWeek(weekYear, weekNumber - 1)
  }
  store.fetchPlans()
}

function nextWeek() {
  const { weekYear, weekNumber } = store.currentWeek
  if (weekNumber >= 52) {
    store.setWeek(weekYear + 1, 1)
  } else {
    store.setWeek(weekYear, weekNumber + 1)
  }
  store.fetchPlans()
}

function showCreate() {
  editingPlan.value = null
  dialogVisible.value = true
}

function showEdit(row: WeeklyPlan) {
  editingPlan.value = row
  dialogVisible.value = true
}

async function handleConfirm(data: WeeklyPlanDto) {
  try {
    if (editingPlan.value) {
      await updateWeeklyPlan(editingPlan.value.id, data)
      ElMessage.success('更新成功')
    } else {
      await store.createPlan(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
  } catch { /* ignore */ }
}

async function handleExec(row: WeeklyPlan) {
  try {
    await ElMessageBox.confirm(`标记「${row.stockName}」为已执行？`, '确认执行')
    await store.updatePlanStatus(row.id, 'EXECUTED')
    ElMessage.success('已标记为已执行')
  } catch { /* cancelled */ }
}

async function handleCancel(row: WeeklyPlan) {
  try {
    await ElMessageBox.confirm(`取消计划「${row.stockName}」？`, '确认取消')
    await store.updatePlanStatus(row.id, 'CANCELLED')
    ElMessage.success('计划已取消')
  } catch { /* cancelled */ }
}

async function handleDelete(row: WeeklyPlan) {
  try {
    await ElMessageBox.confirm(`确定删除「${row.stockName}」计划吗？`, '确认删除')
    await deleteWeeklyPlan(row.id)
    ElMessage.success('删除成功')
    await store.fetchPlans()
  } catch { /* cancelled */ }
}
</script>
