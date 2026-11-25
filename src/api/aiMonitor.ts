import { get } from './request'
import type {
  AiMonitorModeRunItem,
  AiMonitorOverview,
  AiMonitorSkillUsageItem,
  AiMonitorWorkflowRunItem,
  SystemAlertItem,
} from '@/types'

/** 公共时间范围参数（与审计查询同口径：YYYY-MM-DD 或完整时间戳） */
export interface MonitorTimeRange {
  startTime?: string
  endTime?: string
}

/** 查询执行监控总览统计（工作流 + 智能体两来源聚合） */
export function getAiMonitorOverview(params?: MonitorTimeRange) {
  return get<AiMonitorOverview>('/ai-monitor/overview', params)
}

/** 查询工作流执行列表（瘦投影 + 服务端分页） */
export function getAiMonitorWorkflowRuns(params: MonitorTimeRange & {
  page?: number
  pageSize?: number
  status?: string
  keyword?: string
  workflowId?: number
}) {
  return get<{ list: AiMonitorWorkflowRunItem[]; total: number; page: number; pageSize: number }>(
    '/ai-monitor/workflow-runs',
    params,
  )
}

/** 查询智能体执行列表（瘦投影 + 服务端分页） */
export function getAiMonitorModeRuns(params: MonitorTimeRange & {
  page?: number
  pageSize?: number
  status?: string
  keyword?: string
  modeId?: number
}) {
  return get<{ list: AiMonitorModeRunItem[]; total: number; page: number; pageSize: number }>(
    '/ai-monitor/mode-runs',
    params,
  )
}

/** 查询技能使用统计（间接推导口径，全量返回不分页） */
export function getAiMonitorSkillUsage(params?: MonitorTimeRange & { keyword?: string }) {
  return get<AiMonitorSkillUsageItem[]>('/ai-monitor/skill-usage', params)
}

/** 查询系统告警列表（最近 N 条，按发生时间倒序） */
export function getAiMonitorAlerts(params?: { limit?: number; alertType?: string }) {
  return get<SystemAlertItem[]>('/ai-monitor/alerts', params)
}
