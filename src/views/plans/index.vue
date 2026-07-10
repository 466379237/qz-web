<!--
 * 计划管理模块
 * 支持翻月查看、状态筛选、CRUD、状态流转
 * 使用 el-calendar 显示当月日历
 * 前端用 planYear+planMonth 传参
-->
<template>
  <div>
    <!-- 顶部操作栏：BaseCard 替换 el-card -->
    <BaseCard body-padding="20px" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 16px;">
          <el-button @click="prevMonth" text><</el-button>
          <span style="font-size: 14px; font-weight: 500;">
            {{ store.currentMonth.planYear }}年{{ store.currentMonth.planMonth }}月
          </span>
          <el-button @click="nextMonth" text>></el-button>
          <el-select v-model="store.statusFilter" placeholder="全部状态" clearable size="small" style="width: 110px;" @change="store.fetchPlans()">
            <el-option label="待执行" value="PENDING" />
            <el-option label="已执行" value="EXECUTED" />
            <el-option label="已取消" value="CANCELLED" />
          </el-select>
        </div>
        <el-button type="primary" size="small" @click="showCreate">+ 新建计划</el-button>
      </div>
    </BaseCard>

    <!-- 日历区域 -->
    <CalendarPanel
      v-model="calendarDate"
      :date-badges="badgeMap"
      :events="eventStore.eventMap"
      @dblclick-date="handleDblclickDate"
    />

    <!-- 统计栏 -->
    <div style="display: flex; gap: 16px; margin-bottom: 12px; font-size: 12px; color: var(--text-secondary);">
      <span>本月计划: <strong>{{ store.stats.total }}</strong></span>
      <span>待执行: <strong style="color: var(--info);">{{ store.stats.pending }}</strong></span>
      <span>已执行: <strong style="color: var(--success);">{{ store.stats.executed }}</strong></span>
      <span>已取消: <strong style="color: var(--text-tertiary);">{{ store.stats.cancelled }}</strong></span>
    </div>

    <!-- 交割日预警：计算当前月附近的交割日 -->
    <div v-if="deliveryWarnings.length" class="delivery-warn">
      <span class="dt">&#9200; 本月交割日预警</span>
      <span v-for="(w, i) in deliveryWarnings" :key="i" style="margin-left: 12px;">
        {{ w.date }} {{ w.name }}
      </span>
      <span style="margin-left: 12px; color: var(--text-secondary);">建议交割日前2天降低仓位</span>
    </div>

    <!-- 列表：el-card 保留，el-table 改用 BaseTable -->
    <el-card shadow="never">
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 14px 20px; border-bottom: 1px solid var(--border);">
        <span style="font-size: 14px; font-weight: 500;">计划列表</span>
        <span class="action-link" @click="handleExportCsv">导出 CSV</span>
      </div>
      <BaseTable
        :columns="tableColumns"
        :data="store.plans"
        :loading="store.loading"
        :stripe="true"
        :show-actions="true"
        :action-width="200"
        :total="store.total"
        :page="store.page"
        :page-size="store.pageSize"
        @page-change="onPlanPageChange"
        @size-change="handlePlanSizeChange"
      >
        <!-- 股票列：自定义渲染 -->
        <template #col-stockCode="{ row }"><strong>{{ row.stockName }}</strong> {{ row.stockCode }}</template>
        <!-- 操作列：状态按钮组 -->
        <template #action="{ row }">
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
      </BaseTable>
    </el-card>

    <WeeklyPlanDialog v-model="dialogVisible" :plan="editingPlan" @confirm="handleConfirm" />

    <!-- 日历事件弹窗 -->
    <EventDialog
      v-model="eventDialogVisible"
      :date="selectedDate"
      :events="eventStore.getEventsByDate(selectedDate)"
      @add="handleAddEvent"
      @delete="handleDeleteEvent"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { BaseCard, BaseTable, CalendarPanel } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import { useWeeklyPlanStore } from '@/stores/weeklyPlan'
import { updateWeeklyPlan, deleteWeeklyPlan } from '@/api/weeklyPlan'
import { ElMessage, ElMessageBox } from 'element-plus'
import { formatMoney } from '@/utils/format'
import { getDictLabelByValue, getCachedDictOptions } from '@/composables/useDataDict'
import type { WeeklyPlan, WeeklyPlanDto, CalendarEvent } from '@/types'
import { useCalendarEventStore } from '@/stores/calendarEvent'
import WeeklyPlanDialog from './WeeklyPlanDialog.vue'
import EventDialog from '@/components/EventDialog.vue'

/** 操作方向映射（数据字典 + WATCH 兜底） */
const tradeDirectionOpts = getCachedDictOptions('trade_direction')
function getActionLabel(action: string): string {
  if (action === 'WATCH') return '观望'
  return getDictLabelByValue(tradeDirectionOpts, action) || action
}
/** 计划状态映射 */
const planStatusMap: Record<string, string> = { PENDING: '待执行', EXECUTED: '已执行', CANCELLED: '已取消' }

const store = useWeeklyPlanStore()
const dialogVisible = ref(false)
const editingPlan = ref<WeeklyPlan | null>(null)

/* 日历事件管理 */
const eventStore = useCalendarEventStore()
const eventDialogVisible = ref(false)
const selectedDate = ref('')

/**
 * 表格列配置：使用 BaseTable 配置化声明
 * 股票列通过 #col-stockCode 插槽自定义渲染
 * 操作列通过 #action 插槽渲染状态按钮组
 */
const tableColumns: ColumnConfig[] = [
  {
    prop: 'stockCode',
    label: '股票',
    minWidth: 140,
  },
  {
    prop: 'action',
    label: '操作',
    width: 70,
    badge: (row: any) => ({
      text: getActionLabel(row.action),
      class: row.action === 'BUY' ? 'badge-buy' : row.action === 'SELL' ? 'badge-sell' : '',
    }),
  },
  {
    prop: 'targetPrice',
    label: '目标价',
    width: 100,
    align: 'right',
    formatter: (row: any) => row.targetPrice ? formatMoney(row.targetPrice) : '-',
  },
  {
    prop: 'note',
    label: '备注',
    minWidth: 160,
    formatter: (row: any) => row.note || '-',
  },
  {
    prop: 'status',
    label: '状态',
    width: 80,
    badge: (row: any) => {
      const statusClassMap: Record<string, string> = {
        PENDING: 'badge-wait',
        EXECUTED: 'badge-done',
        CANCELLED: 'badge-cancel',
      }
      return {
        text: planStatusMap[row.status] || row.status,
        class: statusClassMap[row.status] || '',
      }
    },
  },
]

// 日历日期，默认选中今天
const calendarDate = ref(new Date())

// 监听日历日期变化，同步更新 store 的月份并加载事件
watch(calendarDate, (newVal) => {
  const year = newVal.getFullYear()
  const month = newVal.getMonth() + 1
  store.setMonth(year, month)
  store.fetchPlans()
  eventStore.fetchEvents(year, month)
})

/* 生成日历角标映射（预留扩展，后续可按日期统计计划数量） */
const badgeMap = computed<Record<string, number>>(() => ({}))

/* 点击日历日期 */
function handleDateClick(dateStr: string) {
  // 可选：实现日期点击后的筛选逻辑
}

/* 计算当前月附近的交割日 */
const deliveryWarnings = computed(() => {
  const year = store.currentMonth.planYear
  const month = store.currentMonth.planMonth - 1 // 0-based
  const warnings: { date: string; name: string }[] = []

  // 每月第2个周五 = 期权交割日
  const secondFriday = getNthWeekday(year, month, 2, 5)
  if (secondFriday) {
    warnings.push({ date: formatDateShort(secondFriday), name: '期权交割日' })
  }

  // 每月第4个周五 = A50交割日
  const fourthFriday = getNthWeekday(year, month, 4, 5)
  if (fourthFriday) {
    warnings.push({ date: formatDateShort(fourthFriday), name: 'A50交割日' })
  }

  // 去重并排序
  warnings.sort((a, b) => a.date.localeCompare(b.date))
  return warnings
})

/* 获取某月第n个指定星期几 */
function getNthWeekday(year: number, month: number, n: number, weekday: number): Date | null {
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
    action: getActionLabel(p.action),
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
  a.download = `月计划_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

onMounted(() => {
  store.fetchPlans()
  const now = new Date()
  eventStore.fetchEvents(now.getFullYear(), now.getMonth() + 1)
})

/** 双击日历日期：打开事件管理弹窗 */
function handleDblclickDate(dateStr: string) {
  selectedDate.value = dateStr
  eventDialogVisible.value = true
}

/** 添加日历事件 */
function handleAddEvent(data: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>) {
  eventStore.addEvent(data)
}

/** 删除日历事件 */
function handleDeleteEvent(id: number) {
  eventStore.deleteEvent(id)
}

function prevMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth <= 1) {
    store.setMonth(planYear - 1, 12)
  } else {
    store.setMonth(planYear, planMonth - 1)
  }
  store.fetchPlans()
}

function nextMonth() {
  const { planYear, planMonth } = store.currentMonth
  if (planMonth >= 12) {
    store.setMonth(planYear + 1, 1)
  } else {
    store.setMonth(planYear, planMonth + 1)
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

/** 计划列表分页切换 */
function onPlanPageChange(p: number) {
  store.page = p
  store.fetchPlans()
}

/** 每页条数变化：重置第一页后重新查询 */
function handlePlanSizeChange(size: number) {
  store.pageSize = size
  store.page = 1
  store.fetchPlans()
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
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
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
