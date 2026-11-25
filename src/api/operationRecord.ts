import { get, del, post, postForm } from './request'
import type {
  OperationRecord,
  OperationRecordQuery,
  OperationRecordImportResult,
  OpsMergePreviewResult,
  UploadSnapshotResult,
  PaginatedData,
} from '@/types'

/** 分页查询操作记录 */
export function getOperationRecords(params?: OperationRecordQuery) {
  return get<PaginatedData<OperationRecord>>('/operation-records', params)
}

/** 操作记录混合成本预检（连续性校验 + 混合后持股） */
export function getOpsMergePreview(tradeDate: string) {
  return get<OpsMergePreviewResult>('/operation-records/ops-preview', { tradeDate })
}

/** 导入券商成交明细 Excel */
export function importOperationRecords(file: File) {
  const formData = new FormData()
  formData.append('file', file)
  return postForm<OperationRecordImportResult>('/operation-records/import', formData)
}

/** 按成交日汇总操作记录并完整上传快照（更新股池；overwrite=true 表示覆盖同日期已有快照） */
export function uploadSnapshotFromOperationRecords(
  tradeDate: string,
  title?: string,
  overwrite?: boolean,
  newListingCodes?: string[],
) {
  return post<UploadSnapshotResult>('/operation-records/upload-snapshot', {
    tradeDate,
    title,
    overwrite,
    newListingCodes,
  })
}

/** 按 id 列表硬删除 */
export function deleteOperationRecords(ids: number[]) {
  return del<{ deleted: number }>('/operation-records/batch', { data: { ids } })
}

/** 单条硬删除 */
export function deleteOperationRecord(id: number) {
  return del<{ deleted: number }>(`/operation-records/${id}`)
}

/** 按导入批次硬删除 */
export function deleteOperationRecordBatch(batchId: string) {
  return del<{ deleted: number; batchId: string }>(`/operation-records/batches/${batchId}`)
}
