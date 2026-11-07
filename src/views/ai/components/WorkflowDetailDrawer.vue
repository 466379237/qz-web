<!--
 * 工作流版本 / 节点结构弹窗（只读）
 * 数据源：GET /ai-workflows/workflows/:idOrKey?versionId=（节点优先读节点表，历史版本回退 definition）
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="900px"
    destroy-on-close
    @update:model-value="(v: boolean) => $emit('update:modelValue', v)"
  >
    <div v-loading="loading">
      <div class="workflow-detail__toolbar">
        <span class="workflow-detail__label">版本</span>
        <el-select
          v-model="selectedVersionId"
          size="small"
          placeholder="当前生效版本"
          style="width: 220px;"
          @change="loadDetail"
        >
          <el-option
            v-for="v in detail?.versions || []"
            :key="v.id"
            :label="`v${v.versionNo}（${v.status}）`"
            :value="v.id"
          />
        </el-select>
        <el-tag v-if="detail?.selectedVersion" size="small" type="primary">
          当前查看 v{{ detail.selectedVersion.versionNo }}
        </el-tag>
      </div>

      <BaseTable
        :columns="nodeColumns"
        :data="detail?.nodes || []"
        :show-pagination="false"
        empty-text="该版本没有节点"
      >
        <template #col-nodeType="{ row }">
          <el-tag size="small" type="info">{{ row.nodeType }}</el-tag>
        </template>
        <template #col-config="{ row }">
          <span class="workflow-detail__config">{{ configText(row) }}</span>
        </template>
      </BaseTable>

      <div class="workflow-detail__edges">
        <span class="workflow-detail__label">边（{{ detail?.edges?.length || 0 }}）</span>
        <div v-if="detail?.edges?.length" class="workflow-detail__edge-list">
          <el-tag v-for="(edge, idx) in detail.edges" :key="idx" size="small" type="info">
            {{ edge.from || '?' }} → {{ edge.to || '?' }}
          </el-tag>
        </div>
        <span v-else class="workflow-detail__empty">该版本无显式边定义</span>
      </div>
    </div>

    <template #footer>
      <el-button size="small" type="warning" :disabled="!workflow" @click="$emit('open-audit')">审计记录</el-button>
      <el-button size="small" @click="$emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowDetailDrawer' })

import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getAiWorkflowDetail } from '@/api/aiWorkflowRegistry'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import type { AiWorkflowDetail, AiWorkflowListItem, AiWorkflowNodeItem } from '@/types'

const props = defineProps<{
  modelValue: boolean
  workflow: AiWorkflowListItem | null
}>()

defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  /** 跳转审计查询页（由父级带 workflowKey 路由跳转，本弹窗不关心路由） */
  (e: 'open-audit'): void
}>()

const detail = ref<AiWorkflowDetail | null>(null)
const loading = ref(false)
const selectedVersionId = ref<number | undefined>(undefined)

const title = computed(() => {
  const wf = props.workflow
  return wf ? `工作流结构 - ${wf.workflowName}（${wf.workflowKey}）` : '工作流结构'
})

const nodeColumns: ColumnConfig[] = [
  { prop: 'seq', label: '序号', width: 70, align: 'center' },
  { prop: 'nodeKey', label: '节点标识', minWidth: 130 },
  { prop: 'nodeType', label: '类型', width: 90, align: 'center' },
  { prop: 'nodeName', label: '名称', minWidth: 120 },
  { prop: 'handlerKey', label: '处理器', minWidth: 150 },
  { prop: 'timeoutMs', label: '超时(ms)', width: 100, align: 'right' },
  { prop: 'maxRetry', label: '重试', width: 70, align: 'center' },
  { prop: 'nextNodeKey', label: '下一节点', minWidth: 120 },
  { prop: 'config', label: '配置', minWidth: 180 },
]

/** 节点 config 只在表格内以只读文本摘要展示，避免大对象撑破行高 */
function configText(row: AiWorkflowNodeItem): string {
  if (!row.config || Object.keys(row.config).length === 0) return '—'
  const text = JSON.stringify(row.config)
  return text.length > 80 ? `${text.slice(0, 80)}…` : text
}

/** 打开时按当前生效版本拉一次详情 */
watch(
  () => props.modelValue,
  async (visible) => {
    if (!visible || !props.workflow) return
    selectedVersionId.value = props.workflow.currentVersionId ?? undefined
    await loadDetail()
  },
)

async function loadDetail() {
  if (!props.workflow) return
  loading.value = true
  try {
    const res = await getAiWorkflowDetail(props.workflow.id, selectedVersionId.value)
    detail.value = res.data
  } catch (e: any) {
    ElMessage.error(e?.message || '加载工作流结构失败')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.workflow-detail__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.workflow-detail__label {
  font-size: 13px;
  color: var(--text-secondary, #606266);
}
.workflow-detail__config {
  font-family: monospace;
  font-size: 12px;
  color: var(--text-secondary, #606266);
}
.workflow-detail__edges {
  margin-top: 12px;
}
.workflow-detail__edge-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.workflow-detail__empty {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
</style>
