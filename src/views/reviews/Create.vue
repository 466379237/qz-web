<template>
  <div>
    <BaseCard body-padding="20px" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 20px;">
        <el-button text @click="goBack">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
        <span style="font-size: 16px; font-weight: 500;">新建复盘</span>
      </div>

      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="复盘标题" prop="title">
          <el-input v-model="form.title" placeholder="请输入复盘标题，如：2024-01-15 持仓复盘" />
        </el-form-item>

        <el-form-item label="复盘日期" prop="reviewTime">
          <el-date-picker
            v-model="form.reviewTime"
            type="date"
            placeholder="选择复盘日期"
            style="width: 100%;"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>

        <el-form-item label="今天总体感受">
          <el-input
            v-model="form.overallFeeling"
            type="textarea"
            :rows="2"
            placeholder="记录今日交易的整体感受..."
            maxlength="255"
            show-word-limit
          />
        </el-form-item>

        <el-form-item label="今日持仓(%)" prop="positionPercent">
          <el-input-number
            v-model="form.positionPercent"
            :min="0"
            :max="100"
            :precision="1"
            controls-position="right"
            style="width: 200px;"
          />
        </el-form-item>

        <el-divider content-position="left">上传持股数据</el-divider>

        <el-tabs v-model="uploadType" type="card">
          <el-tab-pane label="文本粘贴" name="text">
            <el-form-item label="持股数据">
              <el-input
                v-model="holdingText"
                type="textarea"
                :rows="10"
                placeholder="请粘贴持股数据，支持CSV格式或空格/逗号分隔：&#10;代码,名称,数量,最新价,成本价,市值,盈亏,盈亏率&#10;000001,平安银行,1000,11.20,10.50,11200,700,6.67"
              />
            </el-form-item>
          </el-tab-pane>
          <el-tab-pane label="文件上传" name="file">
            <el-form-item label="选择文件">
              <el-upload
                ref="uploadRef"
                :auto-upload="false"
                :limit="1"
                :on-change="handleFileChange"
                :on-exceed="handleExceed"
                accept=".csv,.txt"
                drag
              >
                <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
                <div class="el-upload__text">
                  将文件拖到此处，或<em>点击上传</em>
                </div>
                <template #tip>
                  <div class="el-upload__tip">
                    支持 CSV/TXT 格式文件，文件内容格式需与文本粘贴格式一致
                  </div>
                </template>
              </el-upload>
            </el-form-item>
          </el-tab-pane>
        </el-tabs>

        <el-form-item label="备注">
          <el-input v-model="form.note" type="textarea" :rows="3" placeholder="可选，填写复盘备注" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="handleSubmit" :loading="submitting">
            {{ submitting ? '正在创建并AI复盘分析（约30-60秒）...' : '提交并开始个人复盘' }}
          </el-button>
          <el-button @click="goBack">取消</el-button>
        </el-form-item>
      </el-form>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, UploadFilled } from '@element-plus/icons-vue'
import type { FormInstance, FormRules, UploadFile } from 'element-plus'
import { BaseCard } from '@/components/base'
import { createReview } from '@/api/review'
import { uploadSnapshot } from '@/api/holding'
import dayjs from 'dayjs'

const router = useRouter()
const route = useRoute()
const formRef = ref<FormInstance>()
const uploadRef = ref()
const submitting = ref(false)
const uploadType = ref('text')
const holdingText = ref('')
const selectedFile = ref<File | null>(null)
/** 从上传记录跳转时传入的 batchId（跳过上传步骤） */
const batchId = ref('')

const form = reactive({
  title: '',
  reviewTime: '',
  note: '',
  overallFeeling: '',
  positionPercent: null as number | null,
})

const rules: FormRules = {
  title: [{ required: true, message: '请输入复盘标题', trigger: 'blur' }],
  positionPercent: [{ required: true, message: '请输入今日持仓百分比', trigger: 'blur' }],
}

// 设置默认值
form.title = `${dayjs().format('YYYY-MM-DD')} 持仓复盘`
form.reviewTime = dayjs().format('YYYY-MM-DD')

// 从路由 query 中读取 batchId 和标题（覆盖默认值）
if (route.query.batchId) {
  batchId.value = route.query.batchId as string
  if (route.query.title) {
    form.title = route.query.title as string
  }
}

function goBack() {
  router.back()
}

function handleFileChange(file: UploadFile) {
  selectedFile.value = file.raw || null
}

function handleExceed() {
  ElMessage.warning('只能上传一个文件')
}

async function handleSubmit() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return

    submitting.value = true
    try {
      let finalBatchId = batchId.value
      let content = ''

      if (!finalBatchId) {
        // 没有 batchId → 需要先上传快照
        if (uploadType.value === 'text') {
          content = holdingText.value.trim()
          if (!content) {
            ElMessage.warning('请粘贴持股数据')
            submitting.value = false
            return
          }
        } else {
          if (!selectedFile.value) {
            ElMessage.warning('请选择要上传的文件')
            submitting.value = false
            return
          }
          content = await readFile(selectedFile.value)
        }

        // 调用上传快照 API，保存数据到 holding_snapshots + stock_pool
        const snapshotDate = dayjs().format('YYYY-MM-DD')
        const snapshotRes = await uploadSnapshot(content, snapshotDate, form.title || undefined)
        if (!snapshotRes.data) {
          throw new Error(snapshotRes.message || '上传快照失败，请重试')
        }
        finalBatchId = snapshotRes.data.batchId
      }

      // 已有 batchId（从上传记录跳转或刚上传），直接创建复盘
      const reviewRes = await createReview({
        title: form.title,
        reviewTime: form.reviewTime || undefined,
        note: form.note || undefined,
        batchId: finalBatchId,
        overallFeeling: form.overallFeeling || undefined,
        positionPercent: form.positionPercent || undefined,
      })

      // 跳转到个人复盘页面（使用uuid）
      if (reviewRes.data.aiStatus === 'failed') {
        ElMessage.warning('复盘已创建，但AI分析失败，可在详情页重新生成')
      } else {
        ElMessage.success('复盘创建成功，AI复盘已完成，请开始个人复盘')
      }
      router.push({ path: '/reviews/personal', query: { uuid: reviewRes.data.uuid } })
    } catch (e: any) {
      ElMessage.error(e.response?.data?.message || e.message || '创建失败')
      console.error('创建复盘失败', e)
    } finally {
      submitting.value = false
    }
  })
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      resolve(e.target?.result as string || '')
    }
    reader.onerror = reject
    reader.readAsText(file, 'UTF-8')
  })
}
</script>
