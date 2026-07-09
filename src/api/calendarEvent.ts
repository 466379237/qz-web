/**
 * 日历事件 API 模块
 * 对接后端 /api/v1/calendarEvents 接口
 */
import { get, post, put as putReq, del } from './request'
import type { CalendarEvent } from '@/types'

/**
 * 按月查询日历事件
 * @param params.year 年份
 * @param params.month 月份
 */
export function getCalendarEvents(params: { year: number; month: number }) {
  return get<CalendarEvent[]>('/calendarEvents', params)
}

/**
 * 创建日历事件
 */
export function createCalendarEvent(data: Partial<CalendarEvent>) {
  return post<CalendarEvent>('/calendarEvents', data)
}

/**
 * 更新日历事件
 */
export function updateCalendarEvent(id: number, data: Partial<CalendarEvent>) {
  return putReq<CalendarEvent>(`/calendarEvents/${id}`, data)
}

/**
 * 删除日历事件
 */
export function deleteCalendarEvent(id: number) {
  return del<{ id: number; deletedAt: string }>(`/calendarEvents/${id}`)
}
