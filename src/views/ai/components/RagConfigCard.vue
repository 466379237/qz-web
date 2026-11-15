<!--
 * RAG 配置卡
 * 维护 embedding 端点（OpenAI 兼容基址）/ 模型名 / API Key / 超时
 * 为什么单独成组件：配置与知识列表职责不同，列表页只负责编排
-->
<template>
  <BaseCard title="RAG 配置" body-padding="12px">
    <el-form :model="form" label-width="110px" @submit.prevent>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="API 地址">
            <el-input
              v-model="form.baseUrl"
              placeholder="OpenAI 兼容基址，调用时自动拼 /embeddings"
              clearable
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="embedding 模型">
            <el-input v-model="form.embeddingModel" placeholder="如 text-embedding-v3" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="超时(ms)">
            <el-input-number v-model="form.timeout" :min="1000" :max="120000" :step="1000" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="API Key">
            <el-input
              v-model="form.apiKey"
              type="password"
              show-password
              autocomplete="new-password"
              :placeholder="keyPlaceholder"
            />
          </el-form-item>
        </el-col>
      </el-row>

      <div class="rag-config__actions">
        <el-button type="primary" size="small" :loading="saving" @click="handleSave">保存配置</el-button>
        <el-button size="small" :loading="testing" @click="handleTest">测试连通性</el-button>
        <span class="rag-config__hint">入库与检索都会调用「API 地址 + /embeddings」，Key 留空表示不修改</span>
      </div>

      <el-alert
        v-if="testResult"
        class="rag-config__result"
        type="success"
        :closable="false"
        show-icon
        :title="`连接成功：模型 ${testResult.model}，向量维度 ${testResult.dimension}，耗时 ${testResult.latencyMs}ms`"
      />
    </el-form>
  </BaseCard>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { BaseCard } from '@/components/base'
import { getRagConfig, saveRagConfig, testRagConfig } from '@/api/rag'
import type { RagConfigTestResult } from '@/types'

defineOptions({ name: 'RagConfigCard' })

/** 表单：apiKey 留空表示沿用已保存的 Key */
const form = reactive({
  baseUrl: '',
  embeddingModel: '',
  apiKey: '',
  timeout: 30000,
})

const saving = ref(false)
const testing = ref(false)
const hasApiKey = ref(false)
const testResult = ref<RagConfigTestResult | null>(null)

/** Key 已配置时提示「留空不修改」，避免误以为清空 */
const keyPlaceholder = computed(() => (hasApiKey.value ? '已配置，留空表示不修改' : '请输入 API Key'))

async function loadConfig() {
  try {
    const res = await getRagConfig()
    form.baseUrl = res.data.baseUrl
    form.embeddingModel = res.data.embeddingModel
    form.timeout = res.data.timeout
    hasApiKey.value = res.data.hasApiKey
    form.apiKey = ''
  } catch {
    // 错误提示已由 request 拦截器统一处理
  }
}

/** 测试走草稿值，未保存也能先验证端点是否可用 */
async function handleTest() {
  testing.value = true
  testResult.value = null
  try {
    const res = await testRagConfig({
      baseUrl: form.baseUrl,
      embeddingModel: form.embeddingModel,
      apiKey: form.apiKey || undefined,
      timeout: form.timeout,
    })
    testResult.value = res.data
    ElMessage.success('连接成功')
  } catch {
    // 失败原因已由拦截器提示（HTTP 状态 + 厂商 message）
  } finally {
    testing.value = false
  }
}

async function handleSave() {
  if (!form.baseUrl.trim()) {
    ElMessage.warning('API 地址不能为空')
    return
  }
  if (!form.embeddingModel.trim()) {
    ElMessage.warning('embedding 模型名不能为空')
    return
  }
  saving.value = true
  try {
    const res = await saveRagConfig({
      baseUrl: form.baseUrl.trim(),
      embeddingModel: form.embeddingModel.trim(),
      apiKey: form.apiKey || undefined,
      timeout: form.timeout,
    })
    hasApiKey.value = res.data.hasApiKey
    form.apiKey = ''
    ElMessage.success('配置已保存')
  } catch {
    // 错误提示已由拦截器统一处理
  } finally {
    saving.value = false
  }
}

onMounted(loadConfig)
</script>

<style scoped>
.rag-config__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 110px;
}
.rag-config__hint {
  font-size: 12px;
  color: var(--text-secondary);
}
.rag-config__result {
  margin-top: 10px;
}
</style>
