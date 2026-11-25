/**
 * 错误提示「人话化」
 *
 * 背景：原来很多地方直接 `ElMessage.error(e.message)`，用户看到的是
 * 「Request failed with status code 500」「Cannot read properties of undefined」这类英文/堆栈。
 *
 * 约定：
 * 1. 后端返回的中文文案优先（它最具体，比如「该股票已存在」）；
 * 2. 其次按业务码 / HTTP 状态码查表翻译；
 * 3. 最后兜底一句通用文案 —— 绝不再把 error.message 直接给用户看；
 * 4. 技术细节请 `console.error` 留给自己排查。
 */

/** 业务码 → 人话（与后端约定的 code 对应） */
const BIZ_MESSAGES: Record<number, string> = {
  1005: '这项配置还没设置，请先到「常用设置」里配置',
  4002: '行情数据服务暂时不可用，请稍后重试',
  4092: '这个日期已经有快照了，请确认是否覆盖',
}

/** HTTP 状态码 → 人话 */
const HTTP_MESSAGES: Record<number, string> = {
  400: '提交的内容有问题，检查一下再试',
  401: '登录已过期，请重新登录',
  403: '没有权限操作这个内容',
  404: '要找的内容不存在了，可能已被删除',
  409: '数据刚被改过，请刷新页面后重试',
  422: '有几个必填项没填对，检查一下再提交',
  429: '操作太频繁了，歇一下再试',
  500: '服务器开小差了，稍等再试一次',
  502: '服务暂时连不上，稍等再试一次',
  503: '服务暂时不可用，稍后再试',
  504: '服务响应超时了，稍后再试',
}

/** 判断是否包含中文字符（后端中文文案可直接透出，英文/堆栈一律不展示） */
function hasChinese(text: string): boolean {
  return /[\u4e00-\u9fa5]/.test(text)
}

/**
 * 把任意异常翻译成一句用户能看懂的话
 * @param error axios 异常 / Error / 任意抛出物
 * @param fallback 兜底文案
 */
export function toFriendlyMessage(error: any, fallback = '操作失败，请重试'): string {
  if (!error) return fallback

  const response = error?.response
  const bizCode = response?.data?.code
  const serverMessage = response?.data?.message

  // 1. 业务码优先（比 HTTP 状态码更具体）
  if (typeof bizCode === 'number' && BIZ_MESSAGES[bizCode]) return BIZ_MESSAGES[bizCode]

  // 2. 后端返回的中文文案（最贴近具体场景）
  if (typeof serverMessage === 'string' && serverMessage.trim() && hasChinese(serverMessage)) {
    return serverMessage.trim()
  }

  // 3. HTTP 状态码
  const status = response?.status
  if (typeof status === 'number' && HTTP_MESSAGES[status]) return HTTP_MESSAGES[status]

  // 4. 网络层
  const rawMessage = String(error?.message || '')
  if (error?.code === 'ECONNABORTED' || /timeout/i.test(rawMessage)) return '请求超时了，检查一下网络再试'
  if (/network error/i.test(rawMessage)) return '网络连不上了，检查一下网络'

  // 5. 兜底
  return fallback
}
