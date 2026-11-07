import { get, post, put } from './request'
import type {
  AiWorkflowCreateResult,
  AiWorkflowDefinition,
  AiWorkflowDefinitionEdge,
  AiWorkflowDefinitionNode,
  AiWorkflowDraftResponse,
  AiWorkflowDraftSaveResult,
  AiWorkflowEditorMeta,
  AiWorkflowNodeTestResult,
  AiWorkflowPublishResult,
  AiWorkflowRollbackResult,
  AiWorkflowTrialRunResult,
} from '@/types'

/**
 * AI 工作流编辑器接口（E1 画布 + 草稿；E2 发布 + 回滚）
 *
 * 约定：
 *   - 请求体只允许 { definition, remark }，节点里只允许 tool_key + params，
 *     前端永远不传 url/method（后端 config 白名单会拒绝）；
 *   - 发布 = 草稿转 PUBLISHED 并切 current_version_id；回滚 = 只把指针指回历史版本；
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

/** 发布：把当前草稿转 PUBLISHED，旧线上版本降级为 ARCHIVED（不改 enabled） */
export function publishAiWorkflow(idOrKey: string | number) {
  return post<AiWorkflowPublishResult>(`/ai-workflows/workflows/${idOrKey}/publish`, {})
}

/** 回滚：只把 current_version_id 指回历史发布版本，不复制版本 */
export function rollbackAiWorkflow(
  idOrKey: string | number,
  data: { versionId?: number; versionNo?: number },
) {
  return post<AiWorkflowRollbackResult>(`/ai-workflows/workflows/${idOrKey}/rollback`, data)
}

/**
 * 草稿试运行（U2）
 * - mode=validate_only（默认）：只校验，不建 run、不调模型；非法时仍是 HTTP 200，结果里 valid=false + errors[]
 * - mode=live：真实调用模型，落 run_scene=TRIAL 且强制 shadowMode，返回完整 outcome
 * - definition 不传时后端取库里最新草稿；编辑器传当前画布内容（含未保存改动）
 */
export function trialRunAiWorkflow(
  idOrKey: string | number,
  data: {
    mode?: 'validate_only' | 'live'
    definition?: AiWorkflowDefinition
    input?: Record<string, any>
    bizKey?: string | null
  },
) {
  return post<AiWorkflowTrialRunResult>(`/ai-workflows/workflows/${idOrKey}/trial-run`, data)
}

/**
 * 单节点单测（U2）
 * 不建 run/step；写节点强制 propose；validate_only 的 llm 节点返回 llmSkipped=true 且 metrics 全 0
 */
export function testAiWorkflowNode(data: {
  node: AiWorkflowDefinitionNode
  edges?: AiWorkflowDefinitionEdge[]
  mode?: 'validate_only' | 'live'
  input?: Record<string, any>
  vars?: Record<string, any>
  workflowKey?: string
}) {
  return post<AiWorkflowNodeTestResult>('/ai-workflows/nodes/test', data)
}
