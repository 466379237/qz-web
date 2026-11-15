import { get, post, put, del } from './request'
import type {
  PaginatedData,
  RagChunkRecord,
  RagConfig,
  RagConfigTestResult,
  RagDocumentRecord,
  RagSearchResult,
  SaveRagConfigDto,
} from '@/types'

/**
 * RAG 个人知识库接口
 * 入库/检索会同步调用多次 embedding，必须覆盖全局 15s 超时
 */

/** 查询 RAG 配置（未保存时返回默认基址） */
export function getRagConfig() {
  return get<RagConfig>('/rag/config')
}

/** 保存 RAG 配置（apiKey 留空表示不修改） */
export function saveRagConfig(data: SaveRagConfigDto) {
  return put<RagConfig>('/rag/config', data)
}

/** 连通性测试（可传草稿值，未传则用已保存配置） */
export function testRagConfig(data?: SaveRagConfigDto) {
  return post<RagConfigTestResult>('/rag/config/test', data || {}, { timeout: 60000 })
}

/** 知识文档分页列表 */
export function getRagDocuments(params: { page: number; pageSize: number; keyword?: string }) {
  return get<PaginatedData<RagDocumentRecord>>('/rag/documents', params)
}

/** 粘贴文本入库 */
export function createRagDocumentFromText(data: { title: string; content: string }) {
  return post<RagDocumentRecord>('/rag/documents/text', data, { timeout: 120000 })
}

/** 上传 .md / .txt 入库 */
export function uploadRagDocument(data: FormData) {
  return post<RagDocumentRecord>('/rag/documents/upload', data, { timeout: 120000 })
}

/** 查看文档分块（最多 200 条） */
export function getRagChunks(id: number) {
  return get<RagChunkRecord[]>(`/rag/documents/${id}/chunks`)
}

/** 删除文档 */
export function deleteRagDocument(id: number) {
  return del(`/rag/documents/${id}`)
}

/** 检索测试（只召回片段，不调用对话模型） */
export function searchRag(data: { query: string; topK?: number; minScore?: number }) {
  return post<RagSearchResult>('/rag/search', data, { timeout: 60000 })
}
