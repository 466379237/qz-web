<!--
 * 关注事件 — 批量导入弹窗
-->
<template>
  <el-dialog
    v-model="visible"
    title="批量导入关注事件"
    width="720px"
    destroy-on-close
    @closed="handleClosed"
  >
    <div class="import-help">
      <div class="import-help__title">格式说明</div>
      <pre class="import-help__text">{{ formatHelp }}</pre>
      <div class="import-help__actions">
        <el-button size="small" @click="fillSample">填入范文</el-button>
        <el-button size="small" @click="handlePreview">解析预览</el-button>
      </div>
    </div>

    <el-input
      v-model="importText"
      type="textarea"
      :rows="14"
      placeholder="请按 Markdown 列表格式粘贴，每条以「- 事件:」开头"
      class="import-textarea"
    />

    <div v-if="previewItems.length || previewErrors.length" class="import-preview">
      <div v-if="previewErrors.length" class="import-preview__errors">
        <div v-for="err in previewErrors" :key="`err-${err.blockIndex}`" class="import-preview__error">
          第 {{ err.blockIndex || '?' }} 条：{{ err.message }}
        </div>
      </div>
      <el-table
        v-if="previewItems.length"
        :data="previewItems"
        size="small"
        stripe
        max-height="220"
      >
        <el-table-column prop="blockIndex" label="#" width="48" />
        <el-table-column prop="title" label="事件" min-width="140" show-overflow-tooltip />
        <el-table-column prop="occurredAt" label="发生时间" width="150" />
        <el-table-column label="等级" width="64">
          <template #default="{ row }">{{ levelLabel(row.level) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="72">
          <template #default="{ row }">{{ statusLabel(row.status) }}</template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleImport">
        开始导入
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { batchCreateInvestmentEvents } from '@/api/investmentEvent'
import {
  INVESTMENT_EVENT_IMPORT_FORMAT_HELP,
  INVESTMENT_EVENT_IMPORT_SAMPLE,
  parseInvestmentEventImportText,
  type ParsedInvestmentEventImportItem,
} from '@/utils/parseInvestmentEventImport'
import { levelLabel, statusLabel } from '@/utils/investmentEvent'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  imported: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const formatHelp = INVESTMENT_EVENT_IMPORT_FORMAT_HELP
const importText = ref('')
const submitting = ref(false)
const previewItems = ref<ParsedInvestmentEventImportItem[]>([])
const previewErrors = ref<Array<{ blockIndex: number; message: string }>>([])

function fillSample() {
  importText.value = INVESTMENT_EVENT_IMPORT_SAMPLE
  previewItems.value = []
  previewErrors.value = []
}

function handlePreview() {
  const result = parseInvestmentEventImportText(importText.value)
  previewItems.value = result.items
  previewErrors.value = result.errors
  if (!result.items.length && result.errors.length) {
    ElMessage.warning('解析失败，请检查格式')
    return
  }
  ElMessage.success(`已解析 ${result.items.length} 条${result.errors.length ? `，${result.errors.length} 条有误` : ''}`)
}

function handleClosed() {
  importText.value = ''
  previewItems.value = []
  previewErrors.value = []
}

async function handleImport() {
  const result = parseInvestmentEventImportText(importText.value)
  previewItems.value = result.items
  previewErrors.value = result.errors

  if (!result.items.length) {
    ElMessage.warning(result.errors[0]?.message || '未解析到可导入的事件')
    return
  }
  if (result.errors.length) {
    ElMessage.warning(`有 ${result.errors.length} 条格式错误，将仅导入解析成功的 ${result.items.length} 条`)
  }

  submitting.value = true
  try {
    const payload = result.items.map(({ blockIndex, ...item }) => item)
    const res = await batchCreateInvestmentEvents(payload)
    const data = res.data
    const successCount = data?.successCount ?? 0
    const failCount = data?.failCount ?? 0

    if (failCount > 0) {
      const detail = (data?.errors || [])
        .slice(0, 3)
        .map((e) => `第${e.index}条: ${e.message}`)
        .join('；')
      ElMessage.warning(`导入完成：成功 ${successCount} 条，失败 ${failCount} 条。${detail}`)
    } else {
      ElMessage.success(`导入成功 ${successCount} 条，请在列表中选择事件手动进行 AI 评估`)
    }

    visible.value = false
    emit('imported')
  } catch {
    /* 拦截器已提示 */
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.import-help {
  margin-bottom: 6px;
  padding: 6px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.import-help__title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.import-help__text {
  margin: 0 0 10px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  font-family: inherit;
}

.import-help__actions {
  display: flex;
  gap: 8px;
}

.import-textarea {
  margin-bottom: 6px;
}

.import-preview__errors {
  margin-bottom: 8px;
}

.import-preview__error {
  font-size: 12px;
  color: var(--el-color-danger);
  line-height: 1.6;
}
</style>
