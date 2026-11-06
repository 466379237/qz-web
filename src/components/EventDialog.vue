<!--
 * EventDialog 日历事件列表弹窗（第1级）
 * 双击日历日期后弹出，显示事件列表
 * 点击"添加"打开第2级表单弹窗 EventFormDialog
-->
<template>
  <el-dialog
    v-model="visible"
    :title="`日期事件 - ${props.date}`"
    width="700px"
    :draggable="true"
    :resizable="true"
    @close="handleClose"
  >
    <!-- 事件列表 -->
    <el-table :data="props.events" stripe size="small" style="width: 100%;" max-height="350">
      <el-table-column label="优先级" width="80">
        <template #default="{ row }">
          <el-tag :type="priorityTagType(row.priority)" size="small" effect="plain">
            {{ priorityLabel(row.priority) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="title" label="标题" min-width="100" show-overflow-tooltip />
      <el-table-column prop="content" label="事件" min-width="140" show-overflow-tooltip />
      <el-table-column label="状态" width="80">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small" effect="plain">
            {{ statusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="颜色" width="60">
        <template #default="{ row }">
          <div class="color-block" :style="{ background: row.color || '#ccc' }" />
        </template>
      </el-table-column>
      <el-table-column prop="note" label="备注" min-width="100" show-overflow-tooltip />
      <el-table-column label="操作" width="60" fixed="right">
        <template #default="{ row }">
          <el-button size="small" text type="danger" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 底部操作 -->
    <div class="dialog-footer">
      <el-button size="small" type="primary" @click="showFormDialog = true">+ 添加事件</el-button>
    </div>

    <!-- 空状态 -->
    <el-empty v-if="!props.events.length" description="暂无事件，点击上方按钮添加" :image-size="80" />

    <!-- 第2级：事件表单弹窗 -->
    <EventFormDialog
      v-model="showFormDialog"
      @confirm="handleFormConfirm"
    />
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * EventDialog 日历事件管理弹窗（第1级）
 * @prop modelValue - 是否显示（v-model）
 * @prop date - 目标日期 "YYYY-MM-DD"
 * @prop events - 该日期的事件列表
 * @emit update:modelValue - 显示状态变化
 * @emit add - 添加事件（携带表单数据）
 * @emit delete - 删除事件（携带事件ID）
 */
import { ref, watch } from 'vue'
import type { CalendarEvent } from '@/types'
import EventFormDialog from './EventFormDialog.vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  date: string
  events: CalendarEvent[]
}>(), {
  date: '',
  events: () => [],
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  add: [data: Omit<CalendarEvent, 'id' | 'uuid' | 'createdAt' | 'updatedAt'>]
  delete: [id: number]
}>()

const visible = ref(false)
/** 第2级表单弹窗显示状态 */
const showFormDialog = ref(false)

watch(() => props.modelValue, (v) => {
  visible.value = v
})

watch(visible, (v) => {
  emit('update:modelValue', v)
})

/** 优先级标签 */
function priorityLabel(p: number): string {
  return p === 1 ? '高' : p === 2 ? '中' : '低'
}

/** 优先级 Tag 类型 */
function priorityTagType(p: number): 'danger' | 'warning' | 'info' {
  return p === 1 ? 'danger' : p === 2 ? 'warning' : 'info'
}

/** 状态标签 */
function statusLabel(s: string): string {
  return s === 'todo' ? '待办' : s === 'done' ? '已完成' : '已取消'
}

/** 状态 Tag 类型 */
function statusTagType(s: string): 'warning' | 'success' | 'info' {
  return s === 'todo' ? 'warning' : s === 'done' ? 'success' : 'info'
}

/** 第2级表单确认：组装日期后 emit add */
function handleFormConfirm(data: Omit<CalendarEvent, 'id' | 'uuid' | 'createdAt' | 'updatedAt' | 'date'>) {
  emit('add', {
    ...data,
    date: props.date,
  })
}

/** 删除事件 */
function handleDelete(row: CalendarEvent) {
  emit('delete', row.id)
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>

<style scoped>
.dialog-footer {
  margin-top: 8px;
  display: flex;
  justify-content: flex-start;
}
.color-block {
  width: 20px;
  height: 20px;
  border-radius: 4px;
  border: 1px solid var(--border);
}
</style>
