<!--
 * 检索测试弹窗
 * 只做向量召回预览（不调用对话模型），用于验证配置与知识覆盖度
-->
<template>
  <el-dialog v-model="visible" title="检索测试" width="720px" destroy-on-close>
    <div class="rag-search__form">
      <el-input
        v-model="query"
        placeholder="输入要检索的问题，如：我的止损原则是什么"
        clearable
        @keyup.enter="handleSearch"
      />
      <el-input-number v-model="topK" :min="1" :max="20" controls-position="right" style="width: 110px" />
      <el-input-number v-model="minScore" :min="0" :max="1" :step="0.05" :precision="2" controls-position="right" style="width: 120px" />
      <el-button type="primary" :loading="loading" @click="handleSearch">检索</el-button>
    </div>
    <div class="rag-search__tip">召回条数默认 5，最小相似度默认 0.25</div>

    <div v-loading="loading" class="rag-search__result">
      <el-empty v-if="!loading && searched && !items.length" description="没有命中片段，可降低最小相似度或先补充知识" />
      <div v-for="item in items" :key="`${item.documentId}-${item.chunkIndex}`" class="rag-search__item">
        <div class="rag-search__meta">
          <el-tag size="small" type="success">相似度 {{ item.score }}</el-tag>
          <span class="rag-search__title">{{ item.title }}</span>
          <span>#{{ item.chunkIndex + 1 }}</span>
        </div>
        <div class="rag-search__content">{{ item.content }}</div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { searchRag } from '@/api/rag'
import type { RagSearchItem } from '@/types'

defineOptions({ name: 'RagSearchDialog' })

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const query = ref('')
const topK = ref(5)
const minScore = ref(0.25)
const loading = ref(false)
const searched = ref(false)
const items = ref<RagSearchItem[]>([])

async function handleSearch() {
  if (!query.value.trim()) {
    ElMessage.warning('请输入检索内容')
    return
  }
  loading.value = true
  try {
    const res = await searchRag({
      query: query.value.trim(),
      topK: topK.value,
      minScore: minScore.value,
    })
    items.value = res.data.items
    searched.value = true
  } catch {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    loading.value = false
  }
}

// 关闭后清空结果，避免下次打开看到旧命中
watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      query.value = ''
      items.value = []
      searched.value = false
    }
  },
)
</script>

<style scoped>
.rag-search__form {
  display: flex;
  align-items: center;
  gap: 8px;
}
.rag-search__tip {
  margin: 6px 0 10px;
  font-size: 12px;
  color: var(--text-secondary);
}
.rag-search__result {
  max-height: 420px;
  overflow-y: auto;
}
.rag-search__item {
  padding: 8px 0;
  border-bottom: 1px dashed var(--border);
}
.rag-search__item:last-child {
  border-bottom: none;
}
.rag-search__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--text-secondary);
}
.rag-search__title {
  font-weight: 500;
  color: var(--text-primary);
}
.rag-search__content {
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
