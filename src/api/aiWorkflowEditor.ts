import { get, post, put } from './request'
import type {
  AiWorkflowCreateResult,
  AiWorkflowDefinition,
  AiWorkflowDraftResponse,
  AiWorkflowDraftSaveResult,
  AiWorkflowEditorMeta,
} from '@/types'

/**
 * AI 工作流编辑器接口（E1：画布 + 草稿）
 *
 * 约定：
 *   - 只暴露「元数据 / 新建 / 读草稿 / 存草稿」四个入口，发布与回滚属于 E2，这里没有；
 *   - 请求体只允许 { definition, remark }，节点里只允许 tool_key + params，
 *     前端永远不传 url/method（后端 config 白名单会拒绝）；
 *   - 所有写接口在后端都要求 SUPER_ADMIN。
 */

/** 编辑元数据：节点闭集 + config 键白名单 + 可用 tool_key（后端下发，前端不复制常量） */
export function getAiWorkflowEditorMeta() {
  return get<AiWorkflowEditorMeta>('/ai-workflows/meta')
}

/** 读取当前草稿；没有草稿时 draft=null（前端回退当前生效版本） */
export function getAiWorkflowDraft(idOrKey: string | number) {
  return get<AiWorkflowDraftResponse>(`/ai-workflows/workflows/${idOrKey}/draft`)
}

/** 新建工作流（后端同时落 v1 草稿，不设置 current_version_id） */
export function createAiWorkflow(data: {
  workflowKey: string
  workflowName: string
  description?: string
  bizScene?: string
  definition?: AiWorkflowDefinition
}) {
  return post<AiWorkflowCreateResult>('/ai-workflows/workflows', data)
}

/** 保存草稿（只写 DRAFT 版本，不动线上 current_version_id） */
export function saveAiWorkflowDraft(
  idOrKey: string | number,
  data: { definition: AiWorkflowDefinition; remark?: string },
) {
  return put<AiWorkflowDraftSaveResult>(`/ai-workflows/workflows/${idOrKey}/draft`, data)
}
