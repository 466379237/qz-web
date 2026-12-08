<template>
  <div class="review-image-import">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="识别后请逐行对照原图；含省略号的字段不要当作完整数据。确认持仓只会填充文本，不会立即上传或创建复盘。"
      class="review-image-import__alert"
    />

    <div class="review-image-import__actions">
      <el-upload
        :auto-upload="false"
        :show-file-list="false"
        accept="image/png,image/jpeg,image/webp"
        multiple
        :on-change="(file: any) => handleFile('holdings', file)"
      >
        <el-button :loading="recognizing">识别持仓截图</el-button>
      </el-upload>
      <el-upload
        :auto-upload="false"
        :show-file-list="false"
        accept="image/png,image/jpeg,image/webp"
        multiple
        :on-change="(file: any) => handleFile('conditions', file)"
      >
        <el-button :loading="recognizing">识别条件单截图</el-button>
      </el-upload>
    </div>

    <el-alert
      v-if="warnings.length"
      type="warning"
      :closable="false"
      show-icon
      class="review-image-import__warnings"
    >
      <div v-for="(warning, index) in warnings" :key="index">{{ warning }}</div>
    </el-alert>

    <div v-if="holdings.length || conditions.length" class="review-image-import__summary">
      <span>持仓：已选 <b>{{ selectedHoldingCount }}</b> 行，0 持仓排除 <b>{{ excludedZeroCount }}</b> 行</span>
      <span>条件单：已选 <b>{{ selectedConditionCount }}</b> 行</span>
      <el-button size="small" @click="previewVisible = true">打开识别结果</el-button>
      <el-button size="small" type="primary" plain @click="emit('confirm-holdings')" :disabled="!selectedHoldingCount">
        填充持仓文本
      </el-button>
      <el-button size="small" type="warning" plain @click="emit('review-conditions')" :disabled="!selectedConditionCount">
        预览条件单导入
      </el-button>
      <el-button size="small" text type="danger" @click="emit('clear-results')">清空重识</el-button>
    </div>

    <p class="review-image-import__risk">
      注意：排除 0 持仓行后，原快照上传的“未上传股票”处理仍可能清理旧持仓；如截图未覆盖全部账户持仓，请先补全正持仓再提交。
    </p>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import type { UploadFile } from 'element-plus'

defineOptions({ name: 'ReviewImageImportPanel' })

const props = defineProps<{
  recognizing: boolean
  holdings: any[]
  conditions: any[]
  warnings: string[]
  selectedHoldingCount: number
  excludedZeroCount: number
  selectedConditionCount: number
}>()

const emit = defineEmits<{
  recognize: [kind: 'holdings' | 'conditions', files: File[]]
  'confirm-holdings': []
  'review-conditions': []
  'clear-results': []
}>()

const pendingFiles = new Map<'holdings' | 'conditions', File[]>()
let flushTimer: ReturnType<typeof setTimeout> | null = null
const previewVisible = defineModel<boolean>('previewVisible', { default: false })

function handleFile(kind: 'holdings' | 'conditions', uploadFile: UploadFile) {
  const file = uploadFile.raw
  if (!file) return
  const list = pendingFiles.get(kind) || []
  list.push(file)
  pendingFiles.set(kind, list)
  // multiple 选择会逐个触发 change：合并到微任务后的一次请求，避免逐张覆盖结果
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(() => {
    const files = pendingFiles.get(kind) || []
    pendingFiles.delete(kind)
    if (files.length) emit('recognize', kind, files)
  }, 0)
  // el-upload 不保留文件列表；同一文件再次选择时仍会触发 change
  uploadFile.uid = Date.now() + Math.random()
}

onUnmounted(() => {
  if (flushTimer) clearTimeout(flushTimer)
})

// 避免模板把未使用的 props 当成未定义（脚本中显式引用，便于后续扩展）
void props
</script>

<style scoped>
.review-image-import { display: flex; flex-direction: column; gap: 10px; }
.review-image-import__actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.review-image-import__summary { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; font-size: 13px; }
.review-image-import__warnings :deep(.el-alert__content) { max-height: 120px; overflow-y: auto; }
.review-image-import__risk { margin: 0; font-size: 12px; line-height: 1.6; color: var(--el-color-warning-dark-2); }
</style>
