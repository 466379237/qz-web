<!--
 * 工作流版本列表（E2）：状态 / 版本号 / 节点数 / 创建时间 / 是否当前版本 / 是否可回滚
 * 回滚只改 ai_workflows.current_version_id，不复制版本；二次确认里写明节点数与当前线上版本
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="版本列表"
    width="820px"
    destroy-on-close
    @update:model-value="(v: boolean) => $emit('update:modelValue', v)"
  >
    <div v-loading="loading">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="PUBLISHED = 引擎当前执行版本；ARCHIVED = 历史发布版本（可回滚）；DRAFT = 未发布草稿。回滚只切换指针，不会创建新版本。"
      />
      <el-alert
        v-if="!canWrite"
        class="wf-versions__readonly"
        type="warning"
        :closable="false"
        show-icon
        title="只读：仅超级管理员可回滚版本"
        description="按钮已禁用；即使绕过界面直接调用接口，服务端也会返回 403。"
      />
      <div class="wf-versions__meta">
        <span>工作流：{{ workflowKey }}</span>
        <span>当前线上：{{ currentVersionNo == null ? '无（尚未发布）' : `v${currentVersionNo}` }}</span>
        <span>版本总数：{{ versions.length }}</span>
      </div>

      <BaseTable
        :columns="columns"
        :data="versions"
        :show-pagination="false"
        empty-text="该工作流还没有任何版本"
      >
        <template #col-versionNo="{ row }">
          <span class="wf-versions__no">v{{ row.versionNo }}</span>
          <el-tag v-if="row.isCurrent" size="small" type="success">当前线上</el-tag>
        </template>
        <template #col-status="{ row }">
          <el-tag size="small" :type="statusTagType(row.status)">{{ row.status }}</el-tag>
          <el-tag v-if="row.rollbackable && !row.isCurrent" size="small" type="info">可回滚</el-tag>
        </template>
        <template #col-nodeCount="{ row }">{{ row.nodeCount }}</template>
        <template #col-createdAt="{ row }">{{ formatTime(row.createdAt) }}</template>
        <template #col-actions="{ row }">
          <el-tooltip
            v-if="row.rollbackable && !row.isCurrent"
            :disabled="canWrite"
            content="仅超级管理员可回滚（服务端 403 兜底）"
            placement="top"
          >
            <span class="wf-versions__guard">
              <el-button
                size="small"
                type="warning"
                plain
                :loading="rollingId === row.id"
                :disabled="!canWrite"
                @click="handleRollback(row)"
              >
                回滚到该版本
              </el-button>
            </span>
          </el-tooltip>
          <span v-else class="wf-versions__muted">{{ row.isCurrent ? '已在线' : '不可回滚' }}</span>
        </template>
      </BaseTable>
    </div>

    <template #footer>
      <el-button size="small" @click="$emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkflowVersionDialog' })

import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getAiWorkflowDetail } from '@/api/aiWorkflowRegistry'
import { rollbackAiWorkflow } from '@/api/aiWorkflowEditor'
import { toFriendlyMessage } from '@/utils/errorMessage'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import type { AiWorkflowVersionItem } from '@/types'

const props = defineProps<{
  modelValue: boolean
  workflowKey: string
  currentVersionNo: number | null
  /** 写操作权限位：false 时回滚按钮禁用；服务端 403 才是安全边界 */
  canWrite: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'rolled-back'): void
}>()

const loading = ref(false)
const rollingId = ref<number | null>(null)
const versions = ref<AiWorkflowVersionItem[]>([])

const columns: ColumnConfig[] = [
  { prop: 'versionNo', label: '版本', width: 150 },
  { prop: 'status', label: '状态', width: 170 },
  { prop: 'nodeCount', label: '节点数', width: 90, align: 'right' },
  { prop: 'createdAt', label: '创建时间', minWidth: 160 },
  { prop: 'actions', label: '操作', width: 150, align: 'center' },
]

function statusTagType(status: string): 'success' | 'warning' | 'info' | 'primary' {
  if (status === 'PUBLISHED') return 'success'
  if (status === 'DRAFT') return 'warning'
  return 'info'
}

/** 后端返回 ISO/日期字符串，这里只展示到分钟 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 16)
}

async function loadVersions() {
  if (!props.workflowKey) return
  loading.value = true
  try {
    const res = await getAiWorkflowDetail(props.workflowKey)
    versions.value = res.data.versions ?? []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载版本列表失败')
  } finally {
    loading.value = false
  }
}

/** 回滚二次确认：写清目标版本号、节点数、当前线上版本，并说明不会复制版本 */
async function handleRollback(row: AiWorkflowVersionItem) {
  if (!props.canWrite) return
  const currentText = props.currentVersionNo == null ? '当前无线上版本' : `当前线上 v${props.currentVersionNo}`
  try {
    await ElMessageBox.confirm(
      `将把线上版本切换到 v${row.versionNo}（${row.nodeCount} 个节点）；${currentText} 将降级为历史版本。` +
      '回滚只切换 current_version_id，不会复制版本、不会修改已发布定义。是否继续？',
      '确认回滚',
      { type: 'warning', confirmButtonText: '确认回滚', cancelButtonText: '取消' },
    )
  } catch {
    return
  }

  rollingId.value = row.id
  try {
    const res = await rollbackAiWorkflow(props.workflowKey, { versionId: row.id })
    ElMessage.success(
      `已回滚到 v${res.data.currentVersionNo}（节点 ${res.data.targetNodeCount}）；` +
      `版本总数仍为 ${res.data.versionCount}（未复制新版本）`,
    )
    await loadVersions()
    emit('rolled-back')
  } catch (e: any) {
    // 带响应的错误（含 403）由 request 拦截器给出人话提示，这里只兜底非响应异常
    if (!e?.response) ElMessage.error(toFriendlyMessage(e, '回滚失败'))
  } finally {
    rollingId.value = null
  }
}

watch(() => props.modelValue, (visible) => {
  if (visible) loadVersions()
})
</script>

<style scoped>
.wf-versions__meta {
  display: flex;
  gap: 16px;
  margin: 12px 0;
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-versions__no {
  margin-right: 6px;
  font-weight: 600;
}
.wf-versions__muted {
  font-size: 12px;
  color: var(--text-secondary);
}
.wf-versions__guard {
  display: inline-flex;
}
.wf-versions__readonly {
  margin-top: 8px;
}
</style>
