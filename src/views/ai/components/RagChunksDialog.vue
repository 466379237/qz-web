<!--
 * 分块预览弹窗
 * 入库后核对切块质量：块序号 + 字数 + 正文
-->
<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="760px"
    destroy-on-close
  >
    <el-alert
      v-if="document?.status === 'FAILED'"
      type="error"
      :closable="false"
      show-icon
      :title="document?.errorMessage || '向量化失败'"
      style="margin-bottom: 10px"
    />

    <div v-loading="loading" class="rag-chunks">
      <el-empty v-if="!loading && !chunks.length" description="暂无分块（文档向量化失败或已被清理）" />
      <div v-for="chunk in chunks" :key="chunk.chunkIndex" class="rag-chunks__item">
        <div class="rag-chunks__meta">
          <el-tag size="small" type="primary">#{{ chunk.chunkIndex + 1 }}</el-tag>
          <span>{{ chunk.charCount }} 字</span>
        </div>
        <div class="rag-chunks__content">{{ chunk.content }}</div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getRagChunks } from '@/api/rag'
import type { RagChunkRecord, RagDocumentRecord } from '@/types'

defineOptions({ name: 'RagChunksDialog' })

const props = defineProps<{
  modelValue: boolean
  document: RagDocumentRecord | null
}>()
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const chunks = ref<RagChunkRecord[]>([])
const loading = ref(false)
const dialogTitle = computed(() => `分块预览${props.document ? ` - ${props.document.title}` : ''}`)

async function loadChunks() {
  const doc = props.document
  if (!doc) return
  loading.value = true
  chunks.value = []
  try {
    const res = await getRagChunks(doc.id)
    chunks.value = res.data
  } catch {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    loading.value = false
  }
}

// 打开弹窗时才拉取分块，避免列表页额外请求
watch(
  () => props.modelValue,
  (open) => {
    if (open) loadChunks()
  },
)
</script>

<style scoped>
.rag-chunks {
  max-height: 460px;
  overflow-y: auto;
}
.rag-chunks__item {
  padding: 8px 0;
  border-bottom: 1px dashed var(--border);
}
.rag-chunks__item:last-child {
  border-bottom: none;
}
.rag-chunks__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--text-secondary);
}
.rag-chunks__content {
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
