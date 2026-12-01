<!--
 * DynamicConfirmCard 通用动态确认卡片（聊天动态化）
 * 为什么通用：写接口（ai_tools riskLevel=WRITE）预声明 formSchema（字段/类型/校验），
 * 大模型只「引用」不「发明」字段；前端用同一个组件按 schema 渲染，回填后提交对应写接口。
 *
 * 两种形态：
 *   - flat：表单值即 payload（渠道商/关注事件等单对象写操作）；
 *   - records：多笔做T登记，每笔独立校验，提交 { records: [...] }（上限 formSchema.maxRecords）。
 *
 * ID 字段：后端会在确认单快照里把 channelId/stockId 转成 select 并注入选项；
 * 依赖字段（如 stockId 依赖 channelId）由本组件在用户改渠道商时重新拉取选项。
-->
<template>
  <section class="dynamic-confirm-card">
    <div class="dynamic-confirm-card__head">{{ title }}</div>

    <!-- 滚动区：展开某笔后内容变长时只在卡片内部滚动，取消/确认不被裁掉 -->
    <div class="dynamic-confirm-card__body">
      <template v-if="isRecordsShape">
        <el-collapse v-model="activeNames" class="dynamic-confirm-card__records">
          <el-collapse-item
            v-for="(item, index) in recordModels"
            :key="index"
            :name="String(index)"
          >
            <template #title>
              <div class="dynamic-confirm-card__record-head">
                <span>{{ recordTitle(item, index) }}</span>
                <el-button
                  v-if="recordModels.length > 1"
                  link
                  type="danger"
                  size="small"
                  @click.stop="removeRecord(index)"
                >
                  删除
                </el-button>
              </div>
            </template>
            <DynamicRecordItem
              :ref="(el) => setRecordRef(index, el)"
              :fields="dynamicFields"
              :model="item"
              :index="index"
              :rules="rules"
            />
          </el-collapse-item>
        </el-collapse>
        <div class="dynamic-confirm-card__add">
          <el-button link type="primary" size="small" :disabled="recordModels.length >= maxRecords" @click="addRecord">
            添加一笔
          </el-button>
          <span class="dynamic-confirm-card__hint">最多 {{ maxRecords }} 笔</span>
        </div>
      </template>

      <BaseForm
        v-else
        ref="formRef"
        :fields="dynamicFields"
        :model="model"
        :rules="rules"
        label-width="84px"
        :columns="1"
        size="small"
      />
    </div>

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
import DynamicRecordItem from './DynamicRecordItem.vue'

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
  /** records：提交时包成 { records: [...] }（做T多记录场景）；flat：表单值即 payload */
  payloadShape?: 'records' | 'flat'
  /** records 形态的单次上限（后端 DOT_BATCH_MAX_RECORDS 对齐） */
  maxRecords?: number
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

/** 新增一笔时从上一笔复制的公共字段（价格/数量必须由用户重填；openTime 由后端按复盘日补齐，不复制） */
const COPY_KEYS = [
  'stockCode', 'stockName', 'direction',
  // 条件单通用项
  'triggerMode', 'validDays', 'repeatPolicy', 'maxFills',
  // 网格
  'stepType', 'basePrice', 'riseStepValue', 'fallStepValue', 'lower', 'upper',
  'multipleOrder', 'buyQty', 'sellQty', 'buyPriceType', 'sellPriceType',
  // 止盈止损
  'tpMode', 'tpPct', 'tpPrice', 'tpTrailing', 'tpTrailingPct',
  'slMode', 'slPct', 'slPrice', 'orderPriceType', 'tpOrderPrice', 'slOrderPrice',
  // 回落卖出 / 反弹买入
  'monitorPrice', 'pullbackPct', 'bouncePct', 'priceMode',
]

const title = computed(() => props.formSchema?.title || '操作确认')
const isRecordsShape = computed(() => props.formSchema?.payloadShape === 'records')
const maxRecords = computed(() => {
  const value = Number((props.formSchema as any)?.maxRecords)
  return Number.isInteger(value) && value > 0 ? value : 10
})

/** flat 形态的表单模型 */
const formRef = ref<FormInstance>()
const model = reactive<Record<string, any>>({})
/** records 形态：每笔一个独立 model + schema 外的技术字段（如 alreadyExecuted/trainingOrderId） */
const recordModels = ref<Record<string, any>[]>([])
const techFields = ref<Record<string, any>[]>([])
const recordRefs = ref<any[]>([])
const activeNames = ref<string[]>(['0'])

/** 本地字段副本：后端注入的静态选项 + 级联加载的动态选项都写在这里 */
const dynamicFields = ref<DynamicFieldConfig[]>([])

/** 按字段类型给默认值，避免空 model 首帧渲染 undefined 触发控件告警 */
function defaultValueFor(field: FieldConfig): any {
  if (field.type === 'switch') return false
  if (field.type === 'tagsSelect') return []
  if (field.type === 'number') return undefined
  return ''
}

function buildEmptyRecord(): Record<string, any> {
  const record: Record<string, any> = {}
  for (const field of dynamicFields.value) record[field.prop] = defaultValueFor(field)
  return record
}

/** 拆出 schema 外的技术字段，避免表单渲染多余控件 */
function splitTechFields(source: Record<string, any>): { model: Record<string, any>; tech: Record<string, any> } {
  const fieldProps = new Set(dynamicFields.value.map((field) => field.prop))
  const tech: Record<string, any> = {}
  const recordModel: Record<string, any> = {}
  for (const key of Object.keys(source || {})) {
    if (!fieldProps.has(key)) tech[key] = source[key]
  }
  for (const field of dynamicFields.value) {
    const value = source?.[field.prop]
    recordModel[field.prop] = value !== undefined && value !== null ? value : defaultValueFor(field)
  }
  return { model: recordModel, tech }
}

/** records 形态初始化：空 draft 也要给一笔，避免用户面对空白卡片 */
function applyRecordsDraft() {
  const source = props.draft || {}
  // 兼容历史/模型自由输出：多笔可能在 records、trades 或 params.trades 里
  const records: Array<Record<string, any>> = [
    (source as any).records,
    (source as any).trades,
    (source as any).params?.trades,
  ].find((item) => Array.isArray(item) && item.length) || []
  if (records.length) {
    const splitted = records.map((row) => splitTechFields(row || {}))
    recordModels.value = splitted.map((item) => item.model)
    techFields.value = splitted.map((item) => item.tech)
  } else {
    recordModels.value = [buildEmptyRecord()]
    techFields.value = [{}]
  }
  recordRefs.value = []
  activeNames.value = ['0']
}

/** 把后端 draft 预填进表单；records 形态逐笔拆技术字段 */
function applyDraft() {
  if (isRecordsShape.value) {
    applyRecordsDraft()
    return
  }
  for (const key of Object.keys(model)) delete model[key]
  const source = props.draft || {}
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
// 用户切换渠道商：重新拉取下游股票选项（仅 flat 形态存在级联字段）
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

function setRecordRef(index: number, el: any) {
  recordRefs.value[index] = el
}

function recordTitle(item: Record<string, any>, index: number): string {
  const name = item.stockName || item.stockCode || '未填'
  const qty = item.openQty ?? '?'
  const price = item.openPrice ?? '?'
  return `第 ${index + 1} 笔 · ${name} ${qty}股 @ ${price}`
}

/** 新增一笔：复制公共字段，清空价格/数量（必须逐笔确认成交） */
function addRecord() {
  if (recordModels.value.length >= maxRecords.value) return
  const last = recordModels.value[recordModels.value.length - 1] || buildEmptyRecord()
  const next = buildEmptyRecord()
  for (const key of COPY_KEYS) {
    if (last[key] !== undefined) next[key] = last[key]
  }
  recordModels.value = [...recordModels.value, next]
  techFields.value = [...techFields.value, {}]
  activeNames.value = [String(recordModels.value.length - 1)]
}

function removeRecord(index: number) {
  if (recordModels.value.length <= 1) return
  recordModels.value = recordModels.value.filter((_, i) => i !== index)
  techFields.value = techFields.value.filter((_, i) => i !== index)
  recordRefs.value = recordRefs.value.filter((_, i) => i !== index)
  activeNames.value = ['0']
}

/** 去掉空值，避免把 null/''/undefined 传给后端干扰强校验 */
function compact(modelValue: Record<string, any>): Record<string, any> {
  const payload: Record<string, any> = {}
  for (const key of Object.keys(modelValue)) {
    const value = modelValue[key]
    if (value === '' || value === undefined || value === null) continue
    payload[key] = value
  }
  return payload
}

async function submit() {
  if (isRecordsShape.value) {
    for (let index = 0; index < recordModels.value.length; index += 1) {
      const ref = recordRefs.value[index]
      if (!ref) continue
      try {
        await ref.validate()
      } catch {
        // 校验失败：展开该笔并终止，避免把半截数据提交上去
        activeNames.value = [String(index)]
        return
      }
    }
    const records = recordModels.value.map((item, index) => ({
      ...(techFields.value[index] || {}),
      ...compact(item),
    }))
    emit('confirm', { records })
    return
  }

  if (formRef.value) {
    try {
      await formRef.value.validate()
    } catch {
      return
    }
  }
  emit('confirm', compact(model))
}
</script>

<style scoped>
.dynamic-confirm-card {
  margin: 8px 12px;
  padding: 10px 12px;
  border: 1px solid #f3d19e;
  border-radius: 10px;
  background: #fdf6ec;
  /* 为什么不用 flex-shrink:0：展开一笔后卡片会撑破 580px 面板，底部字段/按钮被 overflow:hidden 裁掉且无法滚动 */
  display: flex;
  flex-direction: column;
  /* 不参与压缩：表格区拿固定上限，避免长对话时卡片被挤到只剩两三行 */
  flex: 0 0 auto;
  /* 上限约 2 倍于原高度；calc 兜底保证矮屏时仍给消息区留至少 96px */
  max-height: min(60%, calc(100% - 240px));
  min-height: 120px;
  overflow: hidden;
}
.dynamic-confirm-card__head {
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 600;
  color: #b88230;
  margin-bottom: 8px;
}
.dynamic-confirm-card__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  /* 滚到底不把滚动传递给消息区 */
  overscroll-behavior: contain;
  padding-right: 2px;
}
.dynamic-confirm-card__body::-webkit-scrollbar {
  width: 6px;
}
.dynamic-confirm-card__body::-webkit-scrollbar-thumb {
  background: #ecd9bb;
  border-radius: 3px;
}
/* EP 默认给 label 固定高度(24px)，长字段名换行后会溢出压住下一行，这里允许随内容撑高 */
.dynamic-confirm-card :deep(.el-form-item__label) {
  height: auto;
  min-height: 24px;
  line-height: 18px;
  padding-top: 3px;
}
.dynamic-confirm-card__records {
  border-top: none;
  border-bottom: none;
}
.dynamic-confirm-card__record-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  font-size: 12px;
}
.dynamic-confirm-card__add {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}
.dynamic-confirm-card__hint {
  font-size: 12px;
  color: #b0a08a;
}
.dynamic-confirm-card__actions {
  /* 取消/确认常驻可见，不随表单滚动消失 */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 8px;
}
</style>
