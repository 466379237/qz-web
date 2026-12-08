import { postForm } from './request'
import type { RecognizeReviewImageResult, ReviewImageKind } from '@/types/reviewImageImport'

/**
 * 识别券商持仓/条件单截图；模型长图输出较慢，单独放宽到 180 秒。
 * 不传模型参数：由后端读取 AI 设置中的默认启用模型。
 */
export function recognizeReviewImages(kind: ReviewImageKind, files: File[]) {
  const formData = new FormData()
  formData.append('kind', kind)
  files.forEach((file) => formData.append('files', file))
  return postForm<RecognizeReviewImageResult>('/review-import/recognize', formData, { timeout: 180000 })
}
