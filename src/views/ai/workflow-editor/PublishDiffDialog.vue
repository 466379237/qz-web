<!--
 * 发布前对比弹窗：当前草稿 vs 线上生效版本（current_version_id）
 * - 两份 definition 都来自已有接口，纯前端计算，不新增后端接口
 * - 从未发布（current_version_id 为空）时给明确说明，不展示空表格
 * - 草稿与线上完全一致时给成功态文案，避免空白让人误以为没加载出来
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="发布前对比（草稿 → 线上）"
    width="920px"
    destroy-on-close
    @update:model-value="(v: boolean) => $emit('update:modelValue', v)"
  >
    <div v-if="publishedVersionNo == null" class="wf-diff">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="该工作流从未发布过，没有可对比的线上版本"
        :description="`current_version_id 为空：本次发布会是首次上线。当前草稿规模：${draftNodeCount} 个节点 / ${draftEdgeCount} 条边。`"
      />
    </div>

    <div v-else class="wf-diff">
      <el-alert
        v-if="dirty"
        type="info"
        :closable="false"
        show-icon
        title="当前画布含未保存改动"
        description="对比基准是画布实时内容；发布前需要先保存草稿，否则发布只会发布已保存的版本。"
      />

      <template v-if="diff && !diff.hasChanges">
        <el-alert
          type="success"
          :closable="false"
          show-icon
          title="草稿与线上完全一致，没有待发布变更"
          :description="`线上 v${publishedVersionNo} 与当前草稿均为 ${draftNodeCount} 个节点 / ${draftEdgeCount} 条边。`"
        />
      </template>

      <template v-else-if="diff">
        <div class="wf-diff__summary">
          <span class="wf-diff__summary-item">
            节点
            <el-tag size="small" type="success">新增 {{ diff.addedNodeCount }}</el-tag>
            <el-tag size="small" type="danger">删除 {{ diff.removedNodeCount }}</el-tag>
            <el-tag size="small" type="warning">修改 {{ diff.modifiedNodeCount }}</el-tag>
          </span>
          <span class="wf-diff__summary-item">
            边
            <el-tag size="small" type="success">新增 {{ diff.addedEdgeCount }}</el-tag>
            <el-tag size="small" type="danger">删除 {{ diff.removedEdgeCount }}</el-tag>
            <el-tag size="small" type="warning">修改 {{ diff.modifiedEdgeCount }}</el-tag>
          </span>
          <span class="wf-diff__summary-hint">对比基准：线上 v{{ publishedVersionNo }} → 当前草稿</span>
        </div>

        <div class="wf-diff__section-title">节点变更（{{ diff.nodes.length }}）</div>
        <BaseTable
          v-if="diff.nodes.length"
          :columns="nodeColumns"
          :data="diff.nodes"
          :show-pagination="false"
          empty-text="节点无变化"
        >
          <template #col-change="{ row }">
            <el-tag size="small" :type="changeTagType(row.change)">{{ changeLabel(row.change) }}</el-tag>
          </template>
          <template #col-fields="{ row }">
            <div v-if="!row.fields.length" class="wf-diff__muted">
              {{ row.change === 'added' ? '整节点新增' : '整节点删除' }}
            </div>
            <div v-else class="wf-diff__fields">
              <div v-for="item in row.fields" :key="item.field" class="wf-diff__field">
                <span class="wf-diff__field-label">{{ item.label }}</span>
                <span class="wf-diff__field-before" :title="item.before">{{ item.before || '—' }}</span>
                <span class="wf-diff__arrow">→</span>
                <span class="wf-diff__field-after" :title="item.after">{{ item.after || '—' }}</span>
              </div>
            </div>
          </template>
        </BaseTable>
        <div v-else class="wf-diff__muted wf-diff__empty">节点无变化</div>

        <div class="wf-diff__section-title">边变更（{{ diff.edges.length }}）</div>
        <BaseTable
          v-if="diff.edges.length"
          :columns="edgeColumns"
          :data="diff.edges"
          :show-pagination="false"
          empty-text="边无变化"
        >
          <template #col-change="{ row }">
            <el-tag size="small" :type="changeTagType(row.change)">{{ changeLabel(row.change) }}</el-tag>
          </template>
          <template #col-fields="{ row }">
            <div v-if="!row.fields.length" class="wf-diff__muted">
              {{ row.change === 'added' ? '整条边新增' : '整条边删除' }}
            </div>
            <div v-else class="wf-diff__fields">
              <div v-for="item in row.fields" :key="item.field" class="wf-diff__field">
                <span class="wf-diff__field-label">{{ item.label }}</span>
                <span class="wf-diff__field-before" :title="item.before">{{ item.before || '—' }}</span>
                <span class="wf-diff__arrow">→</span>
                <span class="wf-diff__field-after" :title="item.after">{{ item.after || '—' }}</span>
              </div>
            </div>
          </template>
        </BaseTable>
        <div v-else class="wf-diff__muted wf-diff__empty">边无变化</div>
      </template>
    </div>

    <template #footer>
      <el-button size="small" @click="$emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowPublishDiffDialog' })

import { computed } from 'vue'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import type { AiWorkflowDefinition } from '@/types'
import { changeLabel, changeTagType, diffDefinitions } from './publishDiff'

const props = defineProps<{
  modelValue: boolean
  /** 画布实时定义（含未保存改动） */
  draft: AiWorkflowDefinition
  /** 线上生效版本定义；current_version_id 为空时为 null */
  published: AiWorkflowDefinition | null
  publishedVersionNo: number | null
  dirty: boolean
}>()

defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const nodeColumns: ColumnConfig[] = [
  { prop: 'change', label: '变更', width: 80, align: 'center' },
  { prop: 'title', label: '节点', minWidth: 170 },
  { prop: 'fields', label: '字段级变化', minWidth: 460 },
]

const edgeColumns: ColumnConfig[] = [
  { prop: 'change', label: '变更', width: 80, align: 'center' },
  { prop: 'title', label: '边', minWidth: 170 },
  { prop: 'fields', label: '字段级变化', minWidth: 460 },
]

const draftNodeCount = computed(() => props.draft?.nodes?.length ?? 0)
const draftEdgeCount = computed(() => props.draft?.edges?.length ?? 0)

const diff = computed(() => (props.published ? diffDefinitions(props.draft, props.published) : null))
</script>

<style scoped>
.wf-diff {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.wf-diff__summary {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  font-size: 12px;
}
.wf-diff__summary-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.wf-diff__summary-hint {
  margin-left: auto;
  color: var(--text-secondary);
}
.wf-diff__section-title {
  font-size: 13px;
  font-weight: 600;
}
.wf-diff__muted {
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-diff__empty {
  padding: 6px 0;
}
.wf-diff__fields {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.wf-diff__field {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  line-height: 1.5;
}
.wf-diff__field-label {
  min-width: 72px;
  color: var(--text-secondary);
}
.wf-diff__field-before {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-secondary);
  text-decoration: line-through;
}
.wf-diff__arrow {
  color: var(--text-secondary);
}
.wf-diff__field-after {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-primary);
  font-weight: 600;
}
</style>
