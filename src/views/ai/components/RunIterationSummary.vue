<!--
 * run 详情「按项汇总」视图（batch 容器专用）
 *
 * 数据来源：run 详情 step 投影的 iterationNo / iterationKey / parentStepId
 *   - 只有 batch 容器子步骤带 parentStepId，主链步骤与容器父步骤均为 null
 *   - 因此本组件天然不会在没有 batch 的 run 上产生内容，父组件按 hasIterationSteps 决定是否渲染
 *
 * 与原始 step trace 并存：这里按「一次迭代（一只股票/一个数组项）」聚合多个子节点，
 * 回答「第几项成了、第几项败了、花了多久、为什么败」，不替代逐条 trace。
-->
<template>
  <div class="run-iterations">
    <div class="run-iterations__head">
      <span class="run-iterations__title">按项汇总（{{ rows.length }} 项）</span>
      <span class="run-iterations__hint">按批次容器分组，逐项展示执行结局</span>
    </div>

    <BaseTable
      :columns="columns"
      :data="rows"
      :show-pagination="false"
      empty-text="暂无批量迭代记录"
    >
      <template #col-status="{ row }">
        <el-tag size="small" :type="statusTagType(row.status)">{{ statusLabel(row.status) }}</el-tag>
      </template>
      <template #col-durationMs="{ row }">
        {{ formatDuration(row.durationMs) }}
      </template>
      <template #col-reason="{ row }">
        <span v-if="row.reason" class="run-iterations__reason" :title="row.reason">{{ row.reason }}</span>
        <span v-else class="run-iterations__muted">—</span>
      </template>
    </BaseTable>
  </div>
</template>

<script setup lang="ts">
/**
 * 聚合规则：
 *   1. 子步骤按「父步骤 id + 迭代序号」分组，一个组 = 一个数组项
 *   2. 同一项可能有多个节点（如 llm + 格式化），状态取最差、耗时求和
 *   3. 项标识优先取输入摘要里的 6 位股票代码，取不到则回落到迭代键 / 序号
 */
import { computed } from 'vue'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import type { AiWorkflowStepItem } from '@/types'

const props = defineProps<{
  /** run 详情返回的 step trace（含 iteration 字段） */
  steps: AiWorkflowStepItem[]
}>()

interface IterationRow {
  /** 稳定行 key */
  key: string
  /** 项标识：股票代码或「第 N 项」 */
  itemLabel: string
  /** 迭代键（b#0 这类） */
  iterationKey: string
  /** 所属批次容器节点 */
  parentNodeKey: string
  /** 聚合后的状态 */
  status: string
  /** 同一项全部子节点的耗时之和 */
  durationMs: number
  /** 失败/跳过的原因（取首个异常子节点的摘要） */
  reason: string
  /** 排序用：父步骤 id 与迭代序号 */
  parentStepId: number
  iterationNo: number
}

const STATUS_LABELS: Record<string, string> = {
  SUCCESS: '成功',
  FAILED: '失败',
  SKIPPED: '跳过',
  RUNNING: '执行中',
  PENDING: '待执行',
}

const columns: ColumnConfig[] = [
  { prop: 'itemLabel', label: '项标识', width: 140 },
  { prop: 'iterationKey', label: '迭代', width: 90, align: 'center' },
  { prop: 'parentNodeKey', label: '所属批次', minWidth: 140 },
  { prop: 'status', label: '状态', width: 90 },
  { prop: 'durationMs', label: '耗时', width: 100, align: 'right' },
  { prop: 'reason', label: '失败原因', minWidth: 240, ellipsis: true },
]

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status
}

function statusTagType(status: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'FAILED') return 'danger'
  if (status === 'RUNNING' || status === 'PENDING') return 'warning'
  return 'info'
}

function formatDuration(ms: number): string {
  return `${Math.max(0, Math.round(Number(ms) || 0))} ms`
}

/**
 * 从输出摘要里提取股票代码
 * 只读 outputSummary：batch 子节点的 inputSummary 会带上整批 items，首项代码对所有迭代都相同，
 * 用它提取会把所有项都标成同一只股票；prompt 节点的输出里固定有「代码 002039」，llm 输出里有 "code"
 */
function pickStockCode(step: AiWorkflowStepItem): string {
  const text = String(step.outputSummary || '')
  const named = text.match(/"(?:stockCode|code|keyword)"\s*:\s*"(\d{6})"/)
  if (named) return named[1]
  const parsed = text.match(/代码\s*[:：]?\s*(\d{6})/)
  if (parsed) return parsed[1]
  const loose = text.match(/\b(\d{6})\b/)
  return loose ? loose[1] : ''
}

/** 同一项多个子节点的状态合并：异常优先，全部成功才算成功 */
function mergeStatus(list: AiWorkflowStepItem[]): string {
  const statuses = new Set(list.map((step) => step.status))
  if (statuses.has('FAILED')) return 'FAILED'
  if (statuses.has('RUNNING')) return 'RUNNING'
  if (statuses.has('SKIPPED')) return 'SKIPPED'
  if (statuses.size === 1) return list[0]?.status || 'UNKNOWN'
  return list[0]?.status || 'UNKNOWN'
}

/** 失败原因：取该迭代下首个失败/跳过子节点的输出摘要（后端 lean 投影不含 errorMessage） */
function pickReason(list: AiWorkflowStepItem[]): string {
  const abnormal = list.find((step) => step.status === 'FAILED') || list.find((step) => step.status === 'SKIPPED')
  if (!abnormal) return ''
  return String(abnormal.outputSummary || '').trim()
}

const rows = computed<IterationRow[]>(() => {
  // 父步骤 id → 容器节点名，用于「所属批次」列
  const nodeKeyById = new Map<number, string>()
  for (const step of props.steps) nodeKeyById.set(step.id, step.nodeKey)

  const groups = new Map<string, AiWorkflowStepItem[]>()
  for (const step of props.steps) {
    if (step.parentStepId == null) continue
    const key = `${step.parentStepId}::${step.iterationNo ?? step.iterationKey ?? step.id}`
    const list = groups.get(key) ?? []
    list.push(step)
    groups.set(key, list)
  }

  const result: IterationRow[] = []
  for (const [key, list] of groups) {
    const first = list[0]
    const iterationNo = Number(first.iterationNo ?? 0)
    const iterationKey = first.iterationKey ?? `#${iterationNo}`
    const stockCode = list.map(pickStockCode).find(Boolean) || ''
    result.push({
      key,
      itemLabel: stockCode || `第 ${iterationNo + 1} 项`,
      iterationKey,
      parentNodeKey: nodeKeyById.get(Number(first.parentStepId)) ?? `step#${first.parentStepId}`,
      status: mergeStatus(list),
      durationMs: list.reduce((sum, step) => sum + Number(step.durationMs || 0), 0),
      reason: pickReason(list),
      parentStepId: Number(first.parentStepId),
      iterationNo,
    })
  }

  // 先按容器、再按迭代序号稳定排序
  return result.sort((a, b) => a.parentStepId - b.parentStepId || a.iterationNo - b.iterationNo)
})
</script>

<style scoped>
.run-iterations {
  margin-bottom: 16px;
}
.run-iterations__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 8px;
}
.run-iterations__title {
  font-size: 13px;
  font-weight: 600;
}
.run-iterations__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.run-iterations__reason {
  color: var(--el-color-danger);
  font-size: 12px;
}
.run-iterations__muted {
  color: var(--el-text-color-placeholder);
}
</style>
