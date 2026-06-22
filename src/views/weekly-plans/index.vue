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

    <!-- 交割日预警：计算当前周附近（前后2周）的交割日 -->
    <div v-if="deliveryWarnings.length" class="delivery-warn">
      <span class="dt">&#9200; 下周交割日预警</span>
      <span v-for="(w, i) in deliveryWarnings" :key="i" style="margin-left: 12px;">
        {{ w.date }} {{ w.name }}
      </span>
      <span style="margin-left: 12px; color: var(--text-secondary);">建议交割日前2天降低仓位</span>
    </div>

    <!-- 列表 -->
    <el-card shadow="never">
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 14px 20px; border-bottom: 1px solid var(--border);">
        <span style="font-size: 14px; font-weight: 500;">周计划列表</span>
        <span class="action-link" @click="handleExportCsv">导出 CSV</span>
      </div>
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
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <template v-if="row.status === 'PENDING'">
              <el-button size="small" text type="primary" @click="showEdit(row)">编辑</el-button>
              <el-button size="small" text type="success" @click="handleExec(row)">完成</el-button>
              <el-button size="small" text type="danger" @click="handleCancel(row)">取消</el-button>
            </template>
            <template v-else-if="row.status === 'EXECUTED'">
              <el-button size="small" text type="primary" @click="handleViewTrade(row)">查看交易</el-button>
              <el-button size="small" text type="success" @click="handleReview(row)">复盘</el-button>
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
import { ref, computed, onMounted } from 'vue'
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

/* 计算当前周附近（前后2周）的交割日 */
const deliveryWarnings = computed(() => {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth()
  const warnings: { date: string; name: string }[] = []

  for (let offset = -1; offset <= 2; offset++) {
    const targetMonth = (currentMonth + offset + 12) % 12
    const targetYear = currentYear + Math.floor((currentMonth + offset) / 12)

    // 每月第2个周五 = 期权交割日
    const secondFriday = getNthWeekday(targetYear, targetMonth, 2, 5)
    if (secondFriday) {
      const diff = Math.abs(secondFriday.getTime() - now.getTime())
      if (diff <= 21 * 24 * 60 * 60 * 1000) { // 前后3周内
        warnings.push({ date: formatDateShort(secondFriday), name: '期权交割日' })
      }
    }

    // 每月第4个周五 = A50交割日
    const fourthFriday = getNthWeekday(targetYear, targetMonth, 4, 5)
    if (fourthFriday) {
      const diff = Math.abs(fourthFriday.getTime() - now.getTime())
      if (diff <= 21 * 24 * 60 * 60 * 1000) {
        warnings.push({ date: formatDateShort(fourthFriday), name: 'A50交割日' })
      }
    }
  }

  // 去重并排序
  warnings.sort((a, b) => a.date.localeCompare(b.date))
  return warnings
})

/* 获取某月第n个指定星期几 */
function getNthWeekday(year: number, month: number, n: number, weekday: number): Date | null {
  const firstDay = new Date(year, month, 1)
  let count = 0
  for (let day = 1; day <= 31; day++) {
    const date = new Date(year, month, day)
    if (date.getMonth() !== month) break
    if (date.getDay() === weekday) {
      count++
      if (count === n) return date
    }
  }
  return null
}

function formatDateShort(date: Date): string {
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')
  return `${month}/${day} ${['日', '一', '二', '三', '四', '五', '六'][date.getDay()]}`
}

/* 导出 CSV */
function handleExportCsv() {
  const columns = [
    { key: 'stockCode', label: '代码' },
    { key: 'stockName', label: '名称' },
    { key: 'action', label: '操作' },
    { key: 'targetPrice', label: '目标价' },
    { key: 'note', label: '备注' },
    { key: 'status', label: '状态' },
  ]
  const data = store.plans.map(p => ({
    ...p,
    action: actionMap[p.action] || p.action,
    status: planStatusMap[p.status] || p.status,
    targetPrice: p.targetPrice ? p.targetPrice.toFixed(2) : '-',
  }))
  const header = columns.map(c => c.label).join(',')
  const rows = data.map(row => columns.map(c => String(row[c.key as keyof typeof row] ?? '')).join(','))
  const bom = '\uFEFF'
  const blob = new Blob([bom + header + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `周计划_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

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

/* 查看交易：跳转到交易流水页面（占位功能） */
function handleViewTrade(row: WeeklyPlan) {
  ElMessage.info(`查看「${row.stockName}」交易记录功能待实现`)
}

/* 复盘（占位功能） */
function handleReview(row: WeeklyPlan) {
  ElMessage.info(`「${row.stockName}」复盘功能待实现`)
}
</script>

<style scoped>
.delivery-warn {
  border-left: 3px solid var(--warning);
  padding: 8px 12px;
  background: var(--warning-light);
  border-radius: 4px;
  margin-bottom: 12px;
  font-size: 12px;
}
.delivery-warn .dt {
  font-weight: 500;
  color: var(--warning);
}
.action-link {
  font-size: 12px;
  color: var(--info);
  cursor: pointer;
}
</style>
