<!--
 * 做T 监听名单 - 添加/编辑弹窗
 * 代码联想复用项目已有 /stocks/lookup（lookupStock），选中后回填权威名称；
 * 名称缺失时后端仍会用 stockLookupService.resolveNameByCode 兜底解析。
-->
<template>
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑监听股票' : '添加监听股票'"
    width="480px"
    destroy-on-close
    @close="handleClose"
  >
    <el-form label-width="92px" @submit.prevent="handleSubmit">
      <el-form-item label="股票代码">
        <el-autocomplete
          v-model="keywordRef"
          class="dot-watch-dialog__input"
          :fetch-suggestions="fetchSuggestions"
          :disabled="isEdit || submittingRef"
          placeholder="输入代码或名称，如 600519 / 贵州茅台"
          value-key="value"
          clearable
          @select="handleSelect"
          @keyup.enter="handleSubmit"
        >
          <template #default="{ item }">
            <span class="dot-watch-dialog__suggest-code">{{ item.code }}</span>
            <span>{{ item.name }}</span>
          </template>
        </el-autocomplete>
      </el-form-item>

      <el-form-item label="股票名称">
        <span v-if="selectedNameRef" class="dot-watch-dialog__name">{{ selectedNameRef }}</span>
        <span v-else class="dot-watch-dialog__hint">未选择联想项时，提交后由后端自动解析名称</span>
      </el-form-item>

      <el-form-item label="备注">
        <el-input
          v-model="noteRef"
          type="textarea"
          :rows="2"
          maxlength="128"
          show-word-limit
          placeholder="可选，如：等回调到 9.8 / 盯突破 10.2"
          :disabled="submittingRef"
        />
      </el-form-item>

      <el-form-item label="目标买入价">
        <el-input-number
          v-model="targetPriceRef"
          :precision="3"
          :min="0.001"
          :step="0.01"
          :controls="false"
          :disabled="submittingRef"
          placeholder="可选"
          class="dot-watch-dialog__number"
        />
        <div class="dot-watch-dialog__hint">仅作记录与展示，P0 不触发行情提醒</div>
      </el-form-item>

      <el-alert v-if="errorRef" :title="errorRef" type="error" :closable="false" show-icon />
    </el-form>

    <template #footer>
      <el-button :disabled="submittingRef" @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submittingRef" @click="handleSubmit">
        {{ isEdit ? '保存' : '确定' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTWatchDialog' })

import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { addDoTWatch, updateDoTWatch } from '@/api/doT'
import { lookupStock } from '@/api/stockPool'
import type { DoTWatchItem } from '@/types/doT'

const props = withDefaults(defineProps<{
  modelValue: boolean
  /** 传入表示编辑模式（代码不可改，只改备注/目标价） */
  item?: DoTWatchItem | null
}>(), {
  item: null,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  success: [item: DoTWatchItem | null]
}>()

interface WatchSuggestion {
  value: string
  code: string
  name: string
}

const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

const isEdit = computed(() => Boolean(props.item?.id))

const keywordRef = ref('')
const selectedCodeRef = ref('')
const selectedNameRef = ref('')
const noteRef = ref('')
const targetPriceRef = ref<number | undefined>(undefined)
const submittingRef = ref(false)
const errorRef = ref('')

/** 打开时按「新增 / 编辑」初始化表单 */
watch(() => props.modelValue, (open) => {
  if (!open) return
  errorRef.value = ''
  submittingRef.value = false
  const item = props.item
  keywordRef.value = item ? `${item.stockCode} ${item.stockName}` : ''
  selectedCodeRef.value = item?.stockCode ?? ''
  selectedNameRef.value = item?.stockName ?? ''
  noteRef.value = item?.note ?? ''
  targetPriceRef.value = item?.targetPrice ?? undefined
})

/** 代码/名称联想（复用 /stocks/lookup，不依赖外部输入框自造逻辑） */
async function fetchSuggestions(query: string, cb: (items: WatchSuggestion[]) => void) {
  const kw = String(query || '').trim()
  if (!kw) {
    cb([])
    return
  }
  try {
    const res = await lookupStock(kw)
    const matches = res.data?.matches ?? []
    cb(matches.slice(0, 10).map((m) => ({ value: `${m.code} ${m.name}`, code: m.code, name: m.name })))
  } catch {
    cb([])
  }
}

/** 选中联想项：回填代码与名称 */
function handleSelect(suggestion: WatchSuggestion) {
  selectedCodeRef.value = suggestion.code
  selectedNameRef.value = suggestion.name
}

/** 从输入文本中提取 6 位代码（支持手填代码） */
function resolveCode(): string {
  if (selectedCodeRef.value) return selectedCodeRef.value
  const match = keywordRef.value.trim().match(/^\d{6}/)
  return match?.[0] ?? ''
}

async function handleSubmit() {
  errorRef.value = ''
  const note = noteRef.value.trim()

  if (isEdit.value && props.item) {
    submittingRef.value = true
    try {
      const res = await updateDoTWatch(props.item.id, {
        note: note || null,
        targetPrice: targetPriceRef.value ?? null,
      })
      if (res.code !== 0) {
        errorRef.value = res.message || '保存失败，请稍后重试'
        return
      }
      ElMessage.success('已更新监听信息')
      emit('success', res.data?.item ?? props.item)
      visible.value = false
    } catch {
      errorRef.value = '网络异常，请稍后重试'
    } finally {
      submittingRef.value = false
    }
    return
  }

  const code = resolveCode()
  if (!code) {
    errorRef.value = '请输入 6 位股票代码，或从联想列表中选择'
    return
  }

  submittingRef.value = true
  try {
    const res = await addDoTWatch({
      stockCode: code,
      stockName: selectedNameRef.value || undefined,
      note: note || undefined,
      targetPrice: targetPriceRef.value ?? undefined,
    })
    if (res.code !== 0) {
      errorRef.value = res.message || '添加失败，请稍后重试'
      return
    }
    if (res.data?.duplicated) {
      ElMessage.warning('该股票已在监听名单中，无需重复添加')
    } else {
      ElMessage.success('已加入监听名单')
    }
    emit('success', res.data?.item ?? null)
    visible.value = false
  } catch {
    errorRef.value = '网络异常，请稍后重试'
  } finally {
    submittingRef.value = false
  }
}

function handleClose() {
  visible.value = false
}
</script>

<style scoped>
.dot-watch-dialog__input {
  width: 100%;
}

.dot-watch-dialog__suggest-code {
  margin-right: 8px;
  font-weight: 600;
}

.dot-watch-dialog__name {
  font-weight: 600;
}

.dot-watch-dialog__hint {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-watch-dialog__number {
  width: 160px;
}
</style>
