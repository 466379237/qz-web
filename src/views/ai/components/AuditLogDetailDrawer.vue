<!--
 * 审计记录详情抽屉（只读）
 * 数据源：GET /ai-workflows/audit-logs/:id
 * 只展示元数据：后端不存工作流定义正文 / 提示词正文，这里也不提供任何正文入口
-->
<template>
  <el-drawer
    :model-value="modelValue"
    title="审计记录详情"
    size="520px"
    destroy-on-close
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <div v-loading="loading" class="audit-detail">
      <el-descriptions v-if="log" :column="1" border size="small">
        <el-descriptions-item label="记录 ID">{{ log.id }}</el-descriptions-item>
        <el-descriptions-item label="时间">{{ formatDateTime(log.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="动作">
          <el-tag size="small" :type="actionTagType(log.action)">{{ actionLabel(log.action) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="对象类型">{{ targetTypeLabel(log.targetType) }}</el-descriptions-item>
        <el-descriptions-item label="对象标识">{{ log.targetKey || '—' }}</el-descriptions-item>
        <el-descriptions-item label="对象 ID">{{ log.targetId ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="版本号">
          {{ log.versionNo != null ? `v${log.versionNo}` : '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来源版本号">
          {{ log.fromVersionNo != null ? `v${log.fromVersionNo}` : '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="版本 ID">{{ log.versionId ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="来源版本 ID">{{ log.fromVersionId ?? '—' }}</el-descriptions-item>
        <el-descriptions-item label="定义哈希">
          <span class="audit-detail__hash">{{ log.definitionHash || '—' }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="操作人">
          {{ log.operatorName || '—' }}（ID {{ log.operatorId }}）
        </el-descriptions-item>
        <el-descriptions-item label="摘要">{{ log.summary || '—' }}</el-descriptions-item>
      </el-descriptions>

      <el-empty v-else-if="!loading" :description="errorMessage || '未找到该条审计记录'" :image-size="80" />

      <p class="audit-detail__hint">仅元数据：后端不存工作流定义正文与提示词正文。</p>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
defineOptions({ name: 'AuditLogDetailDrawer' })

import { ref, watch } from 'vue'
import { getAiWorkflowAuditLogDetail } from '@/api/aiWorkflowRegistry'
import type { AiWorkflowAuditLogItem } from '@/types'
import { actionLabel, actionTagType, targetTypeLabel } from '@/constants/aiWorkflowAudit'
import { formatDateTime } from '@/utils/format'

const props = defineProps<{
  modelValue: boolean
  /** 选中的审计记录 ID；为空时不请求 */
  logId: number | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const log = ref<AiWorkflowAuditLogItem | null>(null)
const loading = ref(false)
/** 业务错误/未找到时的文案，交给空态展示，避免抽屉里只剩一片空白 */
const errorMessage = ref('')

watch(
  () => [props.modelValue, props.logId] as const,
  ([visible, id]) => {
    if (!visible || id == null) return
    loadDetail(id)
  },
)

async function loadDetail(id: number) {
  loading.value = true
  log.value = null
  errorMessage.value = ''
  try {
    const res = await getAiWorkflowAuditLogDetail(id)
    // 记录不存在等业务错误是 HTTP 200 + code != 0，不判断会变成静默空态
    if (res.code !== 0 || !res.data) {
      errorMessage.value = res.message || '加载审计详情失败'
      return
    }
    log.value = res.data
  } catch {
    // HTTP / 网络层错误已由 request.ts 拦截器统一提示
    errorMessage.value = '加载审计详情失败，请稍后重试'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.audit-detail {
  min-height: 160px;
}
.audit-detail__hash {
  font-family: monospace;
  font-size: 12px;
  word-break: break-all;
}
.audit-detail__hint {
  margin-top: 16px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
</style>
