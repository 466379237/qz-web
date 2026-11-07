/**
 * 诊断错误文案（U2）
 *
 * 后端业务错误走 HTTP 200 + code != 0，message 形如「[QUOTA_DAILY_EXCEEDED] 日级配额触顶…」。
 * request.ts 的拦截器只负责 HTTP 层错误，所以这里统一把 errorCode 翻译成人话，
 * 避免配额这类明确原因在界面上显示成「未知错误」。
 */

/** errorCode → 人话前缀（只翻译需要额外解释的码，其余透传后端文案） */
const ERROR_CODE_LABELS: Record<string, string> = {
  QUOTA_DAILY_EXCEEDED: '今日 AI 配额已用尽',
  QUOTA_EXCEEDED: '本次执行超出配额，已提前停止',
  QUOTA_PREFLIGHT_EXCEEDED: '开跑前配额预检未通过',
  INVALID_DEFINITION: '工作流定义不合法',
  INVALID_INPUT: '入参不合法',
  NODE_TIMEOUT: '节点执行超时',
}

export interface ParsedDiagnosticsMessage {
  /** 后端细分错误码；文案里没有 [CODE] 时为空串 */
  errorCode: string
  /** 人话前缀（未登记的码为空串） */
  label: string
  /** 去掉 [CODE] 之后的原文 */
  detail: string
}

/**
 * 拆解 message。
 * 兼容两种后端格式：
 *   - 「[QUOTA_DAILY_EXCEEDED] 日级配额触顶…」（业务 fail 的包装）
 *   - 「[2001] QUOTA_PREFLIGHT_EXCEEDED: 配额预检失败…」（run 的 errorMessage）
 */
export function parseDiagnosticsMessage(message: string, fallbackCode = ''): ParsedDiagnosticsMessage {
  const text = String(message ?? '').trim()
  let errorCode = fallbackCode
  let detail = text

  const bracket = /^\[([A-Za-z0-9_]+)\]\s*([\s\S]*)$/.exec(text)
  if (bracket) {
    const inner = bracket[1]
    detail = bracket[2].trim()
    if (/^\d+$/.test(inner)) {
      // 数字码后面可能还跟着细分错误码：「[2001] QUOTA_PREFLIGHT_EXCEEDED: …」
      const nested = /^([A-Z][A-Z0-9_]*)\s*:\s*([\s\S]*)$/.exec(detail)
      if (nested) {
        errorCode = nested[1]
        detail = nested[2].trim()
      }
    } else {
      errorCode = inner
    }
  }

  return { errorCode, label: ERROR_CODE_LABELS[errorCode] ?? '', detail }
}

/** 是否配额类错误：界面要给出「未花费 / 已拒绝」的确定信息，不能混成通用失败 */
export function isQuotaError(errorCode: string): boolean {
  return errorCode.startsWith('QUOTA_')
}

/** 业务错误 → 可读文案（配额类优先展示人话前缀） */
export function formatBusinessError(res: { code?: number; message?: string }): string {
  const parsed = parseDiagnosticsMessage(res?.message ?? '')
  if (parsed.label) return parsed.detail ? `${parsed.label}：${parsed.detail}` : parsed.label
  return parsed.detail || '操作失败，请稍后重试'
}

/** 单条诊断错误 → 展示文案（列表 / 节点单测共用） */
export function formatDiagnosticsError(error: { errorCode?: string; message?: string }): string {
  const parsed = parseDiagnosticsMessage(error?.message ?? '', error?.errorCode ?? '')
  if (parsed.label) return parsed.detail ? `${parsed.label}：${parsed.detail}` : parsed.label
  return parsed.detail || '未知错误'
}
