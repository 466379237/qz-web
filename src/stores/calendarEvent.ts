/**
 * 日历事件 Store
 * 通过后端 API 持久化存储日历事件
 * 支持 CRUD 操作，按日期查询
 */
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { CalendarEvent } from '@/types'
import { getCalendarEvents, createCalendarEvent, deleteCalendarEvent } from '@/api/calendarEvent'

export const useCalendarEventStore = defineStore('calendarEvent', () => {
  /** 全部事件列表 */
  const events = ref<CalendarEvent[]>([])
  /** 加载状态 */
  const loading = ref(false)

  /** 按日期分组的映射 { "2026-07-15": CalendarEvent[] } */
  const eventMap = computed<Record<string, CalendarEvent[]>>(() => {
    const map: Record<string, CalendarEvent[]> = {}
    for (const evt of events.value) {
      if (!map[evt.date]) {
        map[evt.date] = []
      }
      map[evt.date].push(evt)
    }
    // 按状态排序：todo 优先 → 按优先级排序：高→中→低
    for (const date in map) {
      map[date].sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'todo' ? -1 : b.status === 'todo' ? 1 : 0
        }
        return a.priority - b.priority
      })
    }
    return map
  })

  /**
   * 按月获取事件列表（调用后端 API）
   */
  async function fetchEvents(year: number, month: number) {
    loading.value = true
    try {
      const res = await getCalendarEvents({ year, month })
      events.value = res.data || []
    } finally {
      loading.value = false
    }
  }

  /**
   * 获取某日期的所有事件（已排序）
   */
  function getEventsByDate(dateStr: string): CalendarEvent[] {
    return (events.value
      .filter(e => e.date === dateStr)
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'todo' ? -1 : b.status === 'todo' ? 1 : 0
        }
        return a.priority - b.priority
      }))
  }

  /**
   * 添加事件（调用后端 API 后刷新列表）
   */
  async function addEvent(data: Omit<CalendarEvent, 'id' | 'uuid' | 'createdAt' | 'updatedAt'>) {
    const res = await createCalendarEvent(data)
    if (res.data) {
      events.value.push(res.data as CalendarEvent)
    }
  }

  /**
   * 删除事件（调用后端 API 后从本地移除）
   */
  async function deleteEventAction(id: number) {
    await deleteCalendarEvent(id)
    events.value = events.value.filter(e => e.id !== id)
  }

  return {
    events,
    loading,
    eventMap,
    fetchEvents,
    getEventsByDate,
    addEvent,
    deleteEvent: deleteEventAction,
  }
})
