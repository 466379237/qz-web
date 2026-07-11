<!--
 * CalendarPanel 日历面板组件
 * 基于 el-calendar 封装，支持 v-model 双向绑定日期
 * 支持 dateBadges 属性传递日期角标数据
 * 支持 events 属性按优先级显示事件，带颜色和悬浮提示
 * 支持 #date-cell 插槽自定义日期单元格内容
 * 双击日期触发 dblclick-date 事件
-->
<template>
  <el-card shadow="never" style="margin-bottom: 16px;">
    <el-calendar v-model="currentDate">
      <template #date-cell="{ data }">
        <!-- 优先使用外部插槽 -->
        <slot name="date-cell" :data="data">
          <!-- 默认渲染：日期数字 + 事件预览 + 角标 -->
          <div
            class="calendar-cell"
            @dblclick.stop="handleDblclick(data.day)"
          >
            <!-- 交割日/节假日标签：交割日优先，日期上、文字下 -->
            <template v-if="deliveryMap?.has(data.day)">
              <span class="date-num date-num--delivery">{{ data.day.split('-')[2] }}</span>
              <span class="date-label date-label--delivery">{{ deliveryMap.get(data.day) }}</span>
            </template>
            <template v-else-if="holidayMap?.has(data.day)">
              <span class="date-num date-num--holiday">{{ data.day.split('-')[2] }}</span>
              <span class="date-label date-label--holiday">{{ holidayMap.get(data.day) }}</span>
            </template>
            <template v-else>
              <span class="date-num">{{ data.day.split('-')[2] }}</span>
            </template>
            <!-- 事件列表（按优先级排序，最多显示2条） -->
            <div v-if="dateEvents[data.day]?.length" class="event-list">
              <el-tooltip
                placement="right"
                :show-after="300"
                :content="tooltipContent(data.day)"
              >
                <template v-for="evt in visibleEvents(data.day)" :key="evt.id">
                  <div
                    class="event-item"
                    :style="{ color: evt.color || 'inherit' }"
                  >
                    {{ evt.title }}
                  </div>
                </template>
              </el-tooltip>
              <div v-if="dateEvents[data.day]?.length > MAX_VISIBLE_EVENTS" class="event-more">
                +{{ dateEvents[data.day].length - MAX_VISIBLE_EVENTS }} 更多
              </div>
            </div>
            <!-- 角标 -->
            <span v-if="dateBadges[data.day]" class="plan-badge">
              {{ dateBadges[data.day] }}
            </span>
          </div>
        </slot>
      </template>
    </el-calendar>
  </el-card>
</template>

<script setup lang="ts">
/**
 * CalendarPanel 公共日历组件
 * @prop modelValue - v-model 绑定值，当前选中日期
 * @prop dateBadges - 日期角标映射，如 { "2026-07-15": 3 }
 * @prop events - 日期 → 事件列表映射
 * @slot date-cell - 完全自定义日期单元格，作用域 { data: { day: string, date: Date } }
 * @emit update:modelValue - 日期变化
 * @emit dblclick-date - 双击日期 (dateStr: string)
 */
import { computed } from 'vue'
import type { CalendarEvent } from '@/types'

const MAX_VISIBLE_EVENTS = 2

const props = withDefaults(defineProps<{
  modelValue: Date
  dateBadges?: Record<string, number>
  events?: Record<string, CalendarEvent[]>
  /** 交割日 Map：key=YYYY-MM-DD, value=交割类型名称 */
  deliveryMap?: Map<string, string>
  /** 法定节假日 Map：key=YYYY-MM-DD, value=节假日名称 */
  holidayMap?: Map<string, string>
}>(), {
  dateBadges: () => ({}),
  events: () => ({}),
})

const emit = defineEmits<{
  'update:modelValue': [date: Date]
  'dblclick-date': [dateStr: string]
}>()

// 双向绑定：el-calendar 的 v-model 与外部同步
const currentDate = computed({
  get: () => props.modelValue,
  set: (val: Date) => emit('update:modelValue', val),
})

/** 获取日期的事件列表 */
const dateEvents = computed(() => props.events)

/** 获取某日期的可见事件（前 N 条） */
function visibleEvents(dateStr: string): CalendarEvent[] {
  const list = dateEvents.value[dateStr]
  if (!list) return []
  return list.slice(0, MAX_VISIBLE_EVENTS)
}

/** 生成 tooltip 内容：显示该日期的所有事件 */
function tooltipContent(dateStr: string): string {
  const list = dateEvents.value[dateStr]
  if (!list || list.length === 0) return ''
  return list.map((evt: CalendarEvent) => {
    const priorityLabel = evt.priority === 1 ? '高' : evt.priority === 2 ? '中' : '低'
    const statusLabel = evt.status === 'todo' ? '待办' : evt.status === 'done' ? '已完成' : '已取消'
    return `[${priorityLabel}] ${evt.title}${evt.content ? ': ' + evt.content : ''} (${statusLabel})`
  }).join('\n')
}

/** 双击日期处理 */
function handleDblclick(dateStr: string) {
  emit('dblclick-date', dateStr)
}
</script>

<style scoped>
/* 日历单元格样式 */
.calendar-cell {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding-top: 4px;
  cursor: pointer;
}
/* 日期数字 */
.date-num {
  font-size: 14px;
  font-weight: 500;
}
.date-num--delivery {
  color: var(--danger);
  font-weight: 700;
}
.date-num--holiday {
  color: var(--warning);
  font-weight: 700;
}
/* 交割日/节假日名称标签 */
.date-label {
  font-size: 10px;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.date-label--delivery {
  color: var(--danger);
  font-weight: 600;
}
.date-label--holiday {
  color: var(--warning);
  font-weight: 600;
}
.plan-badge {
  position: absolute;
  bottom: 4px;
  background: var(--info);
  color: white;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 10px;
  min-width: 16px;
  text-align: center;
}
/* 事件列表 */
.event-list {
  width: 100%;
  padding: 2px 4px;
  box-sizing: border-box;
}
.event-item {
  font-size: 10px;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.event-more {
  font-size: 10px;
  color: var(--text-tertiary);
  line-height: 1.4;
}
</style>
