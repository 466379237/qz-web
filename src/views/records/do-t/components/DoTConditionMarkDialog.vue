<!--
 * 条件单标记弹窗（单条 / 批量 ≤100）
 * 四态选择 + 备注；提交 PATCH /do-t/records/condition-order。
 * 后端整批事务：任一条不存在/越权会返回 missingIds 并整体回滚，
 * 因此失败时不关闭弹窗，原样列出未处理的 ID 与原因。
-->
<template>
  <el-dialog
    v-model="visible"
    title="标记条件单"
    width="480px"
    append-to-body
    destroy-on-close
  >
    <div class="dot-mark">
      <div class="dot-mark__meta">
        本次共 {{ ids.length }} 条记录
        <span v-if="stockNames" class="dot-mark__names">（{{ stockNames }}）</span>
      </div>

      <el-form label-width="88px" size="small">
        <el-form-item label="条件单状态">
          <el-radio-group v-model="statusRef">
            <el-radio-button
              v-for="option in statusOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="noteRef"
            type="textarea"
            :rows="2"
            maxlength="128"
            show-word-limit
            placeholder="可选，例如委托编号、价格"
          />
        </el-form-item>
      </el-form>

      <el-alert v-if="errorRef" type="error" :closable="false" show-icon>
        <template #title>{{ errorRef }}</template>
        <template v-if="missingIdsRef.length" #default>
          未处理记录 ID：{{ missingIdsRef.join('、') }}。整批未生效，列表内容未变化。
        </template>
      </el-alert>
    </div>

    <template #footer>
      <el-button size="small" @click="visible = false">取消</el-button>
      <el-button size="small" type="primary" :loading="submittingRef" @click="handleSubmit">
        提交标记
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTConditionMarkDialog' })

import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { DOT_CONDITION_META } from '@/constants/doT'
import { useDoTRecords } from '@/composables/useDoTRecords'
import type { DoTConditionOrderStatus, DoTMarkConditionResult } from '@/types/doT'

const props = withDefaults(defineProps<{
  modelValue: boolean
  ids: number[]
  /** 可选：展示股票名，便于批量时确认范围 */
  stockNames?: string
}>(), { stockNames: '' })

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  success: [result: DoTMarkConditionResult]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const { markCondition } = useDoTRecords()

/** 四态选项（文案与颜色唯一来源 constants/doT） */
const statusOptions = computed(() =>
  (Object.keys(DOT_CONDITION_META) as DoTConditionOrderStatus[]).map((value) => ({
    value,
    label: DOT_CONDITION_META[value].label,
  })),
)

const statusRef = ref<DoTConditionOrderStatus>('PLACED')
const noteRef = ref('')
const submittingRef = ref(false)
const errorRef = ref('')
const missingIdsRef = ref<number[]>([])

/** 每次打开重置表单与错误，避免上次失败信息残留 */
watch(() => props.modelValue, (open) => {
  if (!open) return
  statusRef.value = 'PLACED'
  noteRef.value = ''
  errorRef.value = ''
  missingIdsRef.value = []
})

async function handleSubmit() {
  errorRef.value = ''
  missingIdsRef.value = []
  if (!props.ids.length) {
    errorRef.value = '请先选择要标记的做T 记录'
    return
  }
  if (props.ids.length > 100) {
    errorRef.value = '单次最多标记 100 条，请减少勾选数量'
    return
  }
  submittingRef.value = true
  try {
    const outcome = await markCondition({
      ids: props.ids,
      status: statusRef.value,
      note: noteRef.value.trim() || undefined,
    })
    if (!outcome.ok) {
      errorRef.value = outcome.message
      missingIdsRef.value = outcome.missingIds
      return
    }
    const updated = outcome.data?.updatedIds.length ?? props.ids.length
    ElMessage.success(`已更新 ${updated} 条条件单`)
    if (outcome.data) emit('success', outcome.data)
    visible.value = false
  } finally {
    submittingRef.value = false
  }
}
</script>

<style scoped>
.dot-mark__meta {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-mark__names {
  color: var(--text-tertiary);
}
</style>
