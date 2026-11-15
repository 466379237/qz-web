<!--
 * DynamicConfirmCard 通用动态确认卡片（聊天动态化）
 * 为什么通用：写接口（ai_tools riskLevel=WRITE）预声明 formSchema（字段/类型/校验），
 * 大模型只「引用」不「发明」字段；前端用同一个组件按 schema 渲染，回填后提交对应写接口。
 * 这样每新增一个写能力只需一条工具记录 + formSchema，无需新增前端组件。
 *
 * ID 字段：后端会在确认单快照里把 channelId/stockId 转成 select 并注入选项；
 * 依赖字段（如 stockId 依赖 channelId）由本组件在用户改渠道商时重新拉取选项。
-->
<template>
  <section class="dynamic-confirm-card">
    <div class="dynamic-confirm-card__head">{{ title }}</div>

    <BaseForm
      ref="formRef"
      :fields="dynamicFields"
      :model="model"
      :rules="rules"
      label-width="76px"
      :columns="1"
      size="small"
    />

    <div class="dynamic-confirm-card__actions">
      <el-button size="small" :loading="busy" @click="emit('cancel')">取消</el-button>
      <el-button size="small" type="primary" :loading="busy" @click="submit">确认</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { FieldConfig } from '@/components/base/types'
import BaseForm from '@/components/base/BaseForm.vue'
import { getChannelStocks } from '@/api/channel'

/** 写工具下发的确认表单字段（在后端 FieldConfig 基础上增加选项来源描述） */
interface DynamicFieldConfig extends FieldConfig {
  /** 选项来源：channelStocks 表示需要前端按依赖字段自行加载 */
  optionSource?: 'channels' | 'channelStocks' | string
  /** 依赖字段：如 stockId 依赖 channelId */
  dependsOn?: string
}

/** 写工具下发的确认表单 schema（与后端 ai_tools.formSchema 对齐） */
interface DynamicFormSchema {
  title?: string
  /** records：提交时包成 { records: [formValue] }（做T多记录场景）；flat：表单值即 payload */
  payloadShape?: 'records' | 'flat'
  fields: DynamicFieldConfig[]
}

const props = defineProps<{
  formSchema: DynamicFormSchema
  draft?: Record<string, any>
  busy?: boolean
}>()

const emit = defineEmits<{
  (e: 'confirm', payload: Record<string, any>): void
  (e: 'cancel'): void
}>()

const title = computed(() => props.formSchema?.title || '操作确认')

const formRef = ref<FormInstance>()
const model = reactive<Record<string, any>>({})
/** 本地字段副本：后端注入的静态选项 + 级联加载的动态选项都写在这里 */
const dynamicFields = ref<DynamicFieldConfig[]>([])

/** 按字段类型给默认值，避免空 model 首帧渲染 undefined 触发控件告警 */
function defaultValueFor(field: FieldConfig): any {
  if (field.type === 'switch') return false
  if (field.type === 'tagsSelect') return []
  if (field.type === 'number') return undefined
  return ''
}

/** 把后端 draft 预填进表单；records 形态取下一条记录做平铺 */
function applyDraft() {
  for (const key of Object.keys(model)) delete model[key]
  let source = props.draft || {}
  if (props.formSchema?.payloadShape === 'records') {
    const records = source?.records
    if (Array.isArray(records) && records.length) source = records[0] || {}
  }
  for (const field of dynamicFields.value) {
    const value = source?.[field.prop]
    model[field.prop] = value !== undefined && value !== null ? value : defaultValueFor(field)
  }
}

/** 字段整体替换（保持 ref 数组身份变化，BaseForm 才会重渲染选项） */
function patchField(prop: string, patch: Partial<DynamicFieldConfig>) {
  dynamicFields.value = dynamicFields.value.map((field) => (
    field.prop === prop ? { ...field, ...patch } : field
  ))
}

/** 需要前端按依赖字段加载选项的字段（当前只有渠道商股票） */
const dependentFields = computed(() => dynamicFields.value.filter(
  (field) => field.dependsOn && field.optionSource === 'channelStocks',
))

/** 渠道商变化 → 重新加载其下股票；未选渠道商时禁用并清空 */
async function refreshDependentOptions() {
  for (const field of dependentFields.value) {
    const dependsOn = String(field.dependsOn ?? '')
    const parentValue = Number(model[dependsOn])
    if (!Number.isInteger(parentValue) || parentValue <= 0) {
      patchField(field.prop, { options: [], disabled: true, placeholder: '请先选择渠道商' })
      if (model[field.prop] !== undefined && model[field.prop] !== '') model[field.prop] = ''
      continue
    }
    try {
      const res = await getChannelStocks(parentValue)
      const options = (res.data || []).map((stock: any) => ({
        label: `${stock.stockName}（${stock.stockCode}）`,
        value: Number(stock.id),
      }))
      patchField(field.prop, {
        options,
        disabled: false,
        placeholder: options.length ? '请选择' : '该渠道商下暂无股票',
      })
      const exists = options.some((option: any) => String(option.value) === String(model[field.prop]))
      if (model[field.prop] !== undefined && model[field.prop] !== '' && !exists) model[field.prop] = ''
    } catch {
      patchField(field.prop, { options: [], disabled: true, placeholder: '股票列表加载失败' })
    }
  }
}

/** schema 变化：重建字段副本并重新预填（确认单快照不会变，immediate 只跑一次） */
function rebuildFields() {
  const source = Array.isArray(props.formSchema?.fields) ? props.formSchema.fields : []
  dynamicFields.value = source.map((field) => ({ ...field }))
  applyDraft()
  void refreshDependentOptions()
}

watch(() => props.formSchema, rebuildFields, { deep: true, immediate: true })
watch(() => props.draft, () => applyDraft(), { deep: true })
// 用户切换渠道商：重新拉取下游股票选项
watch(
  () => dependentFields.value.map((field) => `${field.prop}:${model[field.dependsOn as string] ?? ''}`).join('|'),
  () => { void refreshDependentOptions() },
)

/** 由 formSchema.fields 的 required 标记构建 el-form 校验规则 */
const rules = computed<FormRules>(() => {
  const result: FormRules = {}
  for (const field of dynamicFields.value) {
    if (field.required) {
      result[field.prop] = [
        { required: true, message: `请填写${field.label}`, trigger: ['blur', 'change'] },
      ]
    }
  }
  return result
})

async function submit() {
  if (formRef.value) {
    try {
      await formRef.value.validate()
    } catch {
      return
    }
  }
  // 剔除空值，避免把 null/''/undefined 传给后端干扰强校验
  const payload: Record<string, any> = {}
  for (const key of Object.keys(model)) {
    const value = model[key]
    if (value === '' || value === undefined || value === null) continue
    payload[key] = value
  }
  emit('confirm', props.formSchema?.payloadShape === 'records' ? { records: [payload] } : payload)
}
</script>

<style scoped>
.dynamic-confirm-card {
  margin: 8px 12px;
  padding: 10px 12px;
  border: 1px solid #f3d19e;
  border-radius: 10px;
  background: #fdf6ec;
  flex-shrink: 0;
}
.dynamic-confirm-card__head {
  font-size: 13px;
  font-weight: 600;
  color: #b88230;
  margin-bottom: 8px;
}
.dynamic-confirm-card__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 8px;
}
</style>
