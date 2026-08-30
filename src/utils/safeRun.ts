import { ElMessage } from 'element-plus'

/**
 * 统一封装「操作类」异步请求的错误处理。
 * 目的：避免操作失败时只有 console.log、用户毫无感知。
 * 用法：await safeRun(() => xxxApi(), '保存失败')
 * 注意：会保留 console.error 便于排查；返回值原样透传（成功时）。
 */
export async function safeRun<T>(
  fn: () => Promise<T>,
  tip = '操作失败',
): Promise<T | undefined> {
  try {
    return await fn()
  } catch (e) {
    console.error(`[safeRun] ${tip}:`, e)
    ElMessage.error(`${tip}，请重试`)
    return undefined
  }
}
