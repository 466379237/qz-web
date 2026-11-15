<!--
 * 新增知识弹窗
 * 两个入口：粘贴文本 / 上传 .md、.txt 文件
 * 入库会同步调用 embedding，提交中需给出 loading，避免重复提交
-->
<template>
  <el-dialog
    v-model="visible"
    title="新增知识"
    width="660px"
    destroy-on-close
    :close-on-click-modal="false"
    @closed="resetForm"
  >
    <el-tabs v-model="activeTab">
      <el-tab-pane label="粘贴文本" name="text">
        <el-form label-width="70px">
          <el-form-item label="标题" required>
            <el-input v-model="textForm.title" maxlength="128" show-word-limit placeholder="如：我的仓位管理原则" />
          </el-form-item>
          <el-form-item label="正文" required>
            <el-input
              v-model="textForm.content"
              type="textarea"
              :rows="12"
              maxlength="100000"
              placeholder="粘贴个人经验、规则、交易心得等；单篇上限 10 万字"
            />
            <div class="rag-doc__counter">{{ textForm.content.length }} / 100000 字</div>
          </el-form-item>
        </el-form>
      </el-tab-pane>

      <el-tab-pane label="上传文件" name="file">
        <el-form label-width="70px">
          <el-form-item label="标题">
            <el-input v-model="fileForm.title" maxlength="128" placeholder="不填则使用文件名" />
          </el-form-item>
          <el-form-item label="文件">
            <el-upload
              ref="uploadRef"
              drag
              :auto-upload="false"
              :limit="1"
              accept=".md,.txt"
              :on-change="handleFileChange"
              :on-remove="handleFileRemove"
              :on-exceed="handleExceed"
              style="width: 100%"
            >
              <div class="rag-doc__upload-tip">将 .md / .txt 文件拖到此处，或点击选择</div>
              <template #tip>
                <div class="rag-doc__upload-hint">仅支持 UTF-8 编码的 .md / .txt，单文件不超过 1MB</div>
              </template>
            </el-upload>
          </el-form-item>
        </el-form>
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <el-button size="small" @click="visible = false">取消</el-button>
      <el-button size="small" type="primary" :loading="submitting" @click="handleSubmit">入库</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { UploadFile, UploadInstance, UploadRawFile } from 'element-plus'
import { createRagDocumentFromText, uploadRagDocument } from '@/api/rag'

defineOptions({ name: 'RagDocumentDialog' })

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'success'): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const activeTab = ref<'text' | 'file'>('text')
const submitting = ref(false)
const uploadRef = ref<UploadInstance>()
const fileRaw = ref<File | null>(null)

const textForm = reactive({ title: '', content: '' })
const fileForm = reactive({ title: '' })

function handleFileChange(file: UploadFile) {
  const raw = (file.raw ?? null) as UploadRawFile | null
  if (!raw) return
  if (!/\.(md|txt)$/i.test(raw.name)) {
    ElMessage.warning('仅支持 .md / .txt 文件')
    uploadRef.value?.clearFiles()
    fileRaw.value = null
    return
  }
  fileRaw.value = raw
}

function handleFileRemove() {
  fileRaw.value = null
}

/** limit=1 时再选文件直接替换，避免用户被"超过数量"卡住 */
function handleExceed(files: File[]) {
  const [file] = files
  if (!file) return
  uploadRef.value?.clearFiles()
  uploadRef.value?.handleStart(file as UploadRawFile)
}

async function handleSubmit() {
  submitting.value = true
  try {
    if (activeTab.value === 'text') {
      if (!textForm.title.trim()) {
        ElMessage.warning('标题不能为空')
        return
      }
      if (!textForm.content.trim()) {
        ElMessage.warning('正文内容不能为空')
        return
      }
      await createRagDocumentFromText({
        title: textForm.title.trim(),
        content: textForm.content,
      })
    } else {
      if (!fileRaw.value) {
        ElMessage.warning('请先选择 .md / .txt 文件')
        return
      }
      const formData = new FormData()
      formData.append('file', fileRaw.value)
      if (fileForm.title.trim()) formData.append('title', fileForm.title.trim())
      await uploadRagDocument(formData)
    }
    ElMessage.success('入库成功')
    emit('success')
    visible.value = false
  } catch {
    // 失败原因已由 request 拦截器统一提示（如端点不支持 /embeddings）
  } finally {
    submitting.value = false
  }
}

function resetForm() {
  activeTab.value = 'text'
  textForm.title = ''
  textForm.content = ''
  fileForm.title = ''
  fileRaw.value = null
  uploadRef.value?.clearFiles()
}
</script>

<style scoped>
.rag-doc__counter {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary);
}
.rag-doc__upload-tip {
  padding: 18px 0;
  font-size: 13px;
  color: var(--text-secondary);
}
.rag-doc__upload-hint {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
