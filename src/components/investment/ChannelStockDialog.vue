<!--
 * ChannelStockDialog 渠道商股票添加/编辑弹窗
 * 支持妙想接口校验与自动回填代码/名称，代码与名称填其一即可
-->
<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="480px"
    destroy-on-close
    @opened="handleDialogOpened"
    @close="handleClose"
  >
    <!-- 单行输入框监听回车键：回车即触发确定（textarea 备注保持回车换行不提交） -->
    <el-form label-width="90px" @submit.prevent="handleSubmit">
      <el-form-item label="股票代码">
        <el-input
          ref="stockCodeInputRef"
          v-model="formData.stockCode"
          placeholder="如：600519（代码/名称填其一即可）"
          maxlength="10"
          :disabled="saving"
          @keyup.enter="handleSubmit"
        />
      </el-form-item>
      <el-form-item label="股票名称">
        <el-input
          v-model="formData.stockName"
          placeholder="如：贵州茅台（代码/名称填其一即可）"
          maxlength="32"
          :disabled="saving"
          @keyup.enter="handleSubmit"
        />
      </el-form-item>
      <el-form-item label="调入区间">
        <el-input v-model="formData.buyRange" placeholder="可选，如：1500-1550" :disabled="saving" @keyup.enter="handleSubmit" />
      </el-form-item>
      <el-form-item label="止损区间">
        <el-input v-model="formData.stopLossRange" placeholder="可选，如：1450" :disabled="saving" @keyup.enter="handleSubmit" />
      </el-form-item>
      <el-form-item label="仓位">
        <el-input v-model="formData.position" placeholder="可选，如：10%" :disabled="saving" @keyup.enter="handleSubmit" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="formData.note" type="textarea" :rows="2" placeholder="可选" :disabled="saving" />
      </el-form-item>
      <div class="add-stock-tip">点击「确定」或按 Enter 将调用妙想接口校验并自动回填正确的代码与名称</div>
    </el-form>
    <template #footer>
      <el-button @click="handleClose" :disabled="saving">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">确定</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts">
/** 股票表单数据结构（导出供外部使用） */
export interface ChannelStockFormData {
  stockCode: string
  stockName: string
  buyRange: string
  stopLossRange: string
  position: string
  note: string
}
</script>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { ElMessage, type InputInstance } from 'element-plus'
import { resolveStock } from '@/api/stockPool'

/**
 * ChannelStockDialog 渠道商股票添加/编辑弹窗
 * @prop modelValue - 弹窗开关（v-model）
 * @prop channelName - 渠道商名称（显示在标题中）
 * @prop isEdit - 是否编辑模式
 * @prop initialData - 编辑模式时的初始数据
 * @prop loading - 外部控制的保存中状态
 * @emit update:modelValue - 弹窗开关变化
 * @emit confirm - 确认回调，返回处理后的股票数据
 */
const props = withDefaults(defineProps<{
  modelValue: boolean
  channelName?: string
  isEdit?: boolean
  initialData?: ChannelStockFormData
  loading?: boolean
}>(), {
  channelName: '',
  isEdit: false,
  loading: false,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: ChannelStockFormData]
}>()

const visible = ref(false)
const internalSaving = ref(false)

/** 股票代码输入框实例：弹窗打开后用于自动聚焦 */
const stockCodeInputRef = ref<InputInstance>()

/**
 * 弹窗打开动画结束后聚焦「股票代码」
 * 使用 @opened 而非 @open/watch：destroy-on-close 下输入框此时已完成挂载，
 * 且晚于弹窗自身的初始聚焦，避免焦点被抢回
 */
function handleDialogOpened() {
  stockCodeInputRef.value?.focus()
}

/** 表单数据 */
const formData = reactive<ChannelStockFormData>({
  stockCode: '',
  stockName: '',
  buyRange: '',
  stopLossRange: '',
  position: '',
  note: '',
})

/** 计算保存状态（优先使用外部传入的 loading） */
const saving = computed(() => props.loading || internalSaving.value)

/** 弹窗标题 */
const dialogTitle = computed(() => {
  const prefix = props.isEdit ? '编辑渠道商股票' : '新增渠道商股票'
  return props.channelName ? `${prefix}（${props.channelName}）` : prefix
})

/** 重置表单 */
function resetForm() {
  formData.stockCode = ''
  formData.stockName = ''
  formData.buyRange = ''
  formData.stopLossRange = ''
  formData.position = ''
  formData.note = ''
}

/** 填充初始数据（编辑模式） */
function fillInitialData() {
  if (props.isEdit && props.initialData) {
    Object.assign(formData, props.initialData)
  }
}

/** 关闭弹窗 */
function handleClose() {
  emit('update:modelValue', false)
}

/**
 * 提交：先经妙想接口解析，用返回的权威数据回填代码/名称后再提交
 * 不做失焦自动补全，避免不完整输入（如"6"）被错误回填
 */
async function handleSubmit() {
  // 防重复提交：回车与点击确定可能连续触发，保存中直接忽略
  if (saving.value) return
  const stockCode = formData.stockCode.trim()
  const stockName = formData.stockName.trim()

  // 校验：代码或名称至少填其一
  if (!stockCode && !stockName) {
    ElMessage.warning('请填写股票代码或股票名称（填其一即可）')
    return
  }

  internalSaving.value = true
  try {
    // 妙想解析（妙想优先、新浪兜底），用返回的权威数据回填代码+名称
    let finalCode = stockCode
    let finalName = stockName

    try {
      const res = await resolveStock(stockCode || stockName)
      const matches = res.data?.matches || []
      if (matches.length === 1) {
        finalCode = matches[0].code
        finalName = matches[0].name
        formData.stockCode = finalCode
        formData.stockName = finalName
      } else if (matches.length > 1) {
        // 输入不完整（如"6"）命中多只：提示候选并阻止保存，不猜测回填
        ElMessage.warning(`匹配到多只股票，请输入完整代码（如 ${matches[0].code} ${matches[0].name}）`)
        return
      } else if (!stockCode || !stockName) {
        ElMessage.warning('未查询到该股票，请检查代码或名称')
        return
      }
      // 无匹配但代码+名称均已手填 → 按手填值保存（后端另有名称兜底）
    } catch {
      // 解析接口异常：拦截器已提示；代码+名称均已手填时仍可保存
      if (!stockCode || !stockName) return
    }

    // 提交处理后的数据
    emit('confirm', {
      stockCode: finalCode,
      stockName: finalName,
      buyRange: formData.buyRange.trim() || '',
      stopLossRange: formData.stopLossRange.trim() || '',
      position: formData.position.trim() || '',
      note: formData.note.trim() || '',
    })
  } finally {
    internalSaving.value = false
  }
}

/** 监听弹窗开关，打开时重置/填充数据 */
watch(
  () => props.modelValue,
  (val) => {
    visible.value = val
    if (val) {
      resetForm()
      fillInitialData()
    }
  }
)

/** 监听外部 loading 变化，关闭时重置内部 saving */
watch(
  () => props.loading,
  (val) => {
    if (!val && internalSaving.value) {
      internalSaving.value = false
    }
  }
)
</script>

<style scoped>
.add-stock-tip {
  margin: 4px 0 0 90px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  line-height: 1.5;
}
</style>
