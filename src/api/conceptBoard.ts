/**
 * 概念板块库 API
 */
import { get, post, put, del } from './request'
import type {
  ConceptBoardItem,
  ConceptBoardDto,
  ConceptBoardStockItem,
  ConceptBoardStockDto,
  PaginatedData,
} from '@/types'

/** 分页查询概念板块 */
export function getConceptBoardList(params?: Record<string, any>) {
  return get<PaginatedData<ConceptBoardItem>>('/conceptBoards', params)
}

/** 概念详情 */
export function getConceptBoardById(id: number) {
  return get<ConceptBoardItem>(`/conceptBoards/${id}`)
}

/** 创建概念 */
export function createConceptBoard(data: ConceptBoardDto) {
  return post<ConceptBoardItem>('/conceptBoards', data)
}

/** 更新概念 */
export function updateConceptBoard(id: number, data: Partial<ConceptBoardDto>) {
  return put<ConceptBoardItem>(`/conceptBoards/${id}`, data)
}

/** 删除概念 */
export function deleteConceptBoard(id: number) {
  return del<{ id: number }>(`/conceptBoards/${id}`)
}

/** 成分股列表 */
export function getConceptBoardStocks(id: number) {
  return get<ConceptBoardStockItem[]>(`/conceptBoards/${id}/stocks`)
}

/** 添加成分股 */
export function addConceptBoardStock(id: number, data: ConceptBoardStockDto) {
  return post<ConceptBoardStockItem>(`/conceptBoards/${id}/stocks`, data)
}

/** 更新成分股 */
export function updateConceptBoardStock(id: number, memberId: number, data: Partial<ConceptBoardStockDto>) {
  return put<ConceptBoardStockItem>(`/conceptBoards/${id}/stocks/${memberId}`, data)
}

/** 删除成分股 */
export function deleteConceptBoardStock(id: number, memberId: number) {
  return del<{ id: number }>(`/conceptBoards/${id}/stocks/${memberId}`)
}

/** 整表替换成分股 */
export function replaceConceptBoardStocks(id: number, stocks: ConceptBoardStockDto[]) {
  return put<ConceptBoardStockItem[]>(`/conceptBoards/${id}/stocks`, { stocks })
}
