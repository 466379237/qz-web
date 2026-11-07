/**
 * AI 工作流审计的展示映射
 * 动作值以后端写入为准（aiWorkflowAuthoring / aiPromptAsset 服务）：
 * 未知值原样输出，避免后端新增动作时页面空白。
 */

/** 动作 -> 文案 */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  CREATE_WORKFLOW: '创建工作流',
  SAVE_DRAFT: '保存草稿',
  PUBLISH: '发布',
  ROLLBACK: '回滚',
  PROMPT_ASSET_CREATE: '提示词资产创建',
  PROMPT_VERSION_CREATE: '提示词版本创建',
  PROMPT_STATUS: '提示词状态变更',
}

export function actionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action
}

/** 动作 -> el-tag 类型：写操作越重颜色越醒目 */
export function actionTagType(action: string): 'success' | 'warning' | 'danger' | 'info' {
  if (action === 'CREATE_WORKFLOW' || action === 'PROMPT_ASSET_CREATE' || action === 'PROMPT_VERSION_CREATE') {
    return 'success'
  }
  if (action === 'SAVE_DRAFT') return 'info'
  if (action === 'PUBLISH' || action === 'PROMPT_STATUS') return 'warning'
  if (action === 'ROLLBACK') return 'danger'
  return 'info'
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  WORKFLOW: '工作流',
  PROMPT_ASSET: '提示词资产',
}

export function targetTypeLabel(targetType: string): string {
  return TARGET_TYPE_LABELS[targetType] ?? targetType
}
