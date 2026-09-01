<!--
 * StrategiesDialog 战法新增/编辑弹窗
 * 内置战法（pullbackLine/ma3ma8）：strategyKey 与输入/输出字段契约受保护（不可改、不可删），可改名称/描述/关键指标/启停
 * 契约编辑区：输入字段/输出字段动态行（字段名+显示名+类型+说明）+ 契约备注大文本
 * 所有战法回写与展示遵循统一信号契约 { dimension, analysis, signal, values }
-->
<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="640px"
    destroy-on-close
    @close="handleClose"
  >
    <el-form ref="formRefRef" :model="formData" :rules="rules" label-width="90px">
      <el-form-item label="战法名称" prop="strategyName">
        <el-input
          v-model="formData.strategyName"
          placeholder="如：均线38战法"
          maxlength="64"
          :disabled="saving"
        />
      </el-form-item>
      <el-form-item label="关键指标">
        <el-select
          v-model="formData.indicators"
          multiple
          filterable
          allow-create
          default-first-option
          placeholder="输入指标名后回车，如：3日平均价"
          :disabled="saving"
          class="strategy-dialog__indicators"
        >
          <el-option v-for="tag in formData.indicators" :key="tag" :label="tag" :value="tag" />
        </el-select>
      </el-form-item>

      <!-- 输入字段契约：该战法的计算需要哪些字段 -->
      <el-form-item label="输入字段">
        <div class="strategy-dialog__fields" :class="{ 'is-locked': contractLocked }">
          <div v-for="(f, idx) in formData.inputFields" :key="idx" class="strategy-dialog__field-row">
            <el-input v-model="f.name" placeholder="字段名如 ma3" maxlength="32" size="small" :disabled="saving || contractLocked" class="strategy-dialog__field-name" />
            <el-input v-model="f.label" placeholder="显示名" maxlength="32" size="small" :disabled="saving || contractLocked" class="strategy-dialog__field-label" />
            <el-select v-model="f.type" size="small" :disabled="saving || contractLocked" class="strategy-dialog__field-type">
              <el-option label="数值" value="number" />
              <el-option label="文本" value="string" />
              <el-option label="布尔" value="bool" />
            </el-select>
            <el-button
              v-if="!contractLocked"
              link
              type="danger"
              size="small"
              :disabled="saving"
              @click="formData.inputFields.splice(idx, 1)"
            >删</el-button>
          </div>
          <div v-if="!formData.inputFields.length" class="strategy-dialog__field-empty">未定义输入字段</div>
          <el-button v-if="!contractLocked" link type="primary" size="small" :disabled="saving" @click="addField('inputFields')">+ 添加输入字段</el-button>
        </div>
      </el-form-item>

      <!-- 输出字段契约：统一信号契约中 values 的键 + signal -->
      <el-form-item label="输出字段">
        <div class="strategy-dialog__fields" :class="{ 'is-locked': contractLocked }">
          <div v-for="(f, idx) in formData.outputFields" :key="idx" class="strategy-dialog__field-row">
            <el-input v-model="f.name" placeholder="字段名如 diffPct" maxlength="32" size="small" :disabled="saving || contractLocked" class="strategy-dialog__field-name" />
            <el-input v-model="f.label" placeholder="显示名" maxlength="32" size="small" :disabled="saving || contractLocked" class="strategy-dialog__field-label" />
            <el-select v-model="f.type" size="small" :disabled="saving || contractLocked" class="strategy-dialog__field-type">
              <el-option label="数值" value="number" />
              <el-option label="文本" value="string" />
              <el-option label="布尔" value="bool" />
            </el-select>
            <el-button
              v-if="!contractLocked"
              link
              type="danger"
              size="small"
              :disabled="saving"
              @click="formData.outputFields.splice(idx, 1)"
            >删</el-button>
          </div>
          <div v-if="!formData.outputFields.length" class="strategy-dialog__field-empty">未定义输出字段</div>
          <el-button v-if="!contractLocked" link type="primary" size="small" :disabled="saving" @click="addField('outputFields')">+ 添加输出字段</el-button>
        </div>
      </el-form-item>

      <!-- 契约备注大文本 -->
      <el-form-item label="契约备注">
        <el-input
          v-model="formData.contractNote"
          type="textarea"
          :rows="4"
          maxlength="2000"
          placeholder="描述该战法的数据契约：输入接口需要哪些字段、对哪些指标做处理、返回哪些字段、统一信号如何产生（自建战法将作为 AI 提示词契约说明）"
          :disabled="saving || contractLocked"
        />
      </el-form-item>

      <el-form-item label="描述">
        <el-input
          v-model="formData.description"
          type="textarea"
          :rows="2"
          maxlength="255"
          placeholder="战法说明（AI 面板维度说明）"
          :disabled="saving"
        />
      </el-form-item>
      <el-form-item v-if="isEdit" label="启用状态">
        <el-switch v-model="formData.enabled" :disabled="saving" />
        <span class="strategy-dialog__tip">停用后 AI 分析与投资意向界面将不再展示该战法维度</span>
      </el-form-item>
      <!-- 内置战法提示：维度键与契约受保护 -->
      <div v-if="isEdit && isBuiltin" class="strategy-dialog__tip">
        内置战法：维度键 {{ initialData?.strategyKey }} 与输入/输出字段契约受保护（不可改、不可删），信号由系统内置计算并遵循统一信号契约 { dimension, analysis, signal, values }
      </div>
    </el-form>
    <template #footer>
      <el-button @click="handleClose" :disabled="saving">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { StrategyItem, StrategyField, StrategyFieldType } from '@/types/strategy'
import { BUILTIN_STRATEGY_KEYS } from '@/constants/strategy'

const props = withDefaults(defineProps<{
  modelValue: boolean
  isEdit?: boolean
  initialData?: StrategyItem | null
}>(), {
  isEdit: false,
  initialData: null,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: {
    strategyName: string
    description?: string
    indicators?: string[]
    inputFields?: StrategyField[]
    outputFields?: StrategyField[]
    contractNote?: string
    enabled?: boolean
  }]
}>()

const visible = ref(false)
const saving = ref(false)
const formRefRef = ref<FormInstance>()

const formData = reactive({
  strategyName: '',
  description: '',
  indicators: [] as string[],
  inputFields: [] as StrategyField[],
  outputFields: [] as StrategyField[],
  contractNote: '',
  enabled: true,
})

const rules: FormRules = {
  strategyName: [{ required: true, message: '战法名称不能为空', trigger: 'blur' }],
}

/** 是否内置战法（编辑态判断） */
const isBuiltin = computed(() =>
  !!props.initialData && (BUILTIN_STRATEGY_KEYS as readonly string[]).includes(props.initialData.strategyKey),
)

/** 内置战法契约锁定（编辑态） */
const contractLocked = computed(() => props.isEdit && isBuiltin.value)

const dialogTitle = computed(() => (props.isEdit ? '编辑战法' : '新增战法'))

/** 添加契约字段行（默认 number 类型） */
function addField(target: 'inputFields' | 'outputFields') {
  formData[target].push({ name: '', label: '', type: 'number' as StrategyFieldType })
}

/** 打开时以初始数据填充表单 */
watch(() => props.modelValue, (val) => {
  visible.value = val
  if (val) {
    const d = props.initialData
    formData.strategyName = d?.strategyName || ''
    formData.description = d?.description || ''
    formData.indicators = d?.indicators ? [...d.indicators] : []
    formData.inputFields = d?.inputFields ? d.inputFields.map((f) => ({ ...f })) : []
    formData.outputFields = d?.outputFields ? d.outputFields.map((f) => ({ ...f })) : []
    formData.contractNote = d?.contractNote || ''
    formData.enabled = d?.enabled ?? true
  }
})

watch(visible, (val) => {
  if (!val) emit('update:modelValue', false)
})

function handleClose() {
  visible.value = false
}

async function handleSubmit() {
  const valid = await formRefRef.value?.validate().catch(() => false)
  if (!valid) return
  // 过滤掉未填字段名的行
  const inputFields = formData.inputFields.filter((f) => f.name.trim())
  const outputFields = formData.outputFields.filter((f) => f.name.trim())
  saving.value = true
  try {
    emit('confirm', {
      strategyName: formData.strategyName.trim(),
      description: formData.description.trim() || undefined,
      indicators: formData.indicators,
      inputFields,
      outputFields,
      contractNote: formData.contractNote.trim() || undefined,
      enabled: formData.enabled,
    })
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.strategy-dialog__indicators {
  width: 100%;
}

.strategy-dialog__tip {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 契约字段编辑区 */
.strategy-dialog__fields {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.strategy-dialog__fields.is-locked {
  opacity: 0.75;
}

.strategy-dialog__field-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.strategy-dialog__field-name {
  flex: 0 0 130px;
}

.strategy-dialog__field-label {
  flex: 1;
}

.strategy-dialog__field-type {
  flex: 0 0 88px;
}

.strategy-dialog__field-empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
</style>
