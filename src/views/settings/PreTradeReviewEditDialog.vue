<!--
 * 交易前复习内容「新增/编辑/查看」弹窗
 * 独立文件便于维护页主体控制在 300 行内；只读模式复用同一弹窗，避免两套展示逻辑漂移。
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="720px"
    draggable
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
      <el-form-item label="类型" prop="category">
        <el-radio-group v-model="form.category" :disabled="readonly">
          <el-radio value="LESSON">惨案教训</el-radio>
          <el-radio value="RULE">交易规则</el-radio>
        </el-radio-group>
      </el-form-item>

      <el-form-item label="标题" prop="title">
        <el-input
          v-model="form.title"
          maxlength="128"
          show-word-limit
          :disabled="readonly"
          placeholder="一句话概括这条教训/规则"
        />
      </el-form-item>

      <el-form-item label="内容" prop="content">
        <el-input
          v-model="form.content"
          type="textarea"
          :rows="10"
          maxlength="5000"
          show-word-limit
          :disabled="readonly"
          placeholder="纯文本，保留换行；复习遮罩内按原样展示"
        />
      </el-form-item>

      <el-form-item label="排序" prop="sortOrder">
        <el-input-number v-model="form.sortOrder" :min="-99999" :max="99999" :disabled="readonly" />
        <span class="ptr-form__hint">数值越小越靠前，同类型内排序</span>
      </el-form-item>

      <el-form-item label="启用" prop="enabled">
        <el-switch v-model="form.enabled" :disabled="readonly" />
        <span class="ptr-form__hint">停用后不参与复习</span>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>
      <el-button v-if="!readonly" type="primary" :loading="submitting" @click="handleSubmit">
        保存
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'PreTradeReviewEditDialog' })

import { ref, reactive, computed, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { PreTradeReviewCategory, PreTradeReviewItem, PreTradeReviewItemPayload } from '@/types/preTradeReview'

const props = withDefaults(defineProps<{
  modelValue: boolean
  item?: PreTradeReviewItem | null
  readonly?: boolean
  submitting?: boolean
}>(), {
  item: null,
  readonly: false,
  submitting: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [payload: PreTradeReviewItemPayload]
}>()

const formRef = ref<FormInstance>()

const form = reactive<PreTradeReviewItemPayload>({
  category: 'RULE',
  title: '',
  content: '',
  sortOrder: 0,
  enabled: true,
})

const rules: FormRules = {
  category: [{ required: true, message: '请选择类型', trigger: 'change' }],
  title: [
    { required: true, message: '请输入标题', trigger: 'blur' },
    { max: 128, message: '标题不能超过 128 个字符', trigger: 'blur' },
  ],
  content: [
    { required: true, message: '请输入内容', trigger: 'blur' },
    { max: 5000, message: '内容不能超过 5000 个字符', trigger: 'blur' },
  ],
}

const dialogTitle = computed(() => {
  if (props.readonly) return '查看复习内容'
  return props.item ? '编辑复习内容' : '新增复习内容'
})

function resetForm() {
  const item = props.item
  form.category = (item?.category || 'RULE') as PreTradeReviewCategory
  form.title = item?.title || ''
  form.content = item?.content || ''
  form.sortOrder = item?.sortOrder ?? 0
  form.enabled = item?.enabled ?? true
  formRef.value?.clearValidate()
}

// 每次打开都按当前行重置，避免上一次编辑的残留值串到新增/其他行
watch(() => props.modelValue, (visible) => {
  if (visible) resetForm()
})

async function handleSubmit() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  emit('submit', {
    category: form.category,
    title: form.title.trim(),
    content: form.content.trim(),
    sortOrder: form.sortOrder,
    enabled: form.enabled,
  })
}
</script>

<style scoped>
.ptr-form__hint {
  margin-left: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
