<!--
 * ConditionOrderForm 条件单统一表单（复盘 / 训练 / 聊天三处共用）
 *
 * 只做两件事：按字段表渲染 + 产出统一值（ConditionOrderValues）。
 * 场景差异（落库 DTO、按钮位置、模式 tab 是否显示）由父组件和 adapters 负责。
 * embedded=true 时只渲染字段（聊天确认卡内嵌用），不渲染模式切换和提交按钮，
 * 值变化通过 update:values 回写父级 model，校验由父级调用 validate() 触发。
 -->
<template>
  <div class="co-form" :class="{ 'co-form--embedded': embedded }">
    <div v-if="!embedded && !hideModeSwitch" class="co-form__modes">
      <el-radio-group :model-value="mode" size="small" @update:model-value="handleModeChange">
        <el-radio-button v-for="opt in modeOptions" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </el-radio-button>
      </el-radio-group>
      <p class="co-form__desc">{{ modeOptions.find((o) => o.value === mode)?.desc }}</p>
    </div>

    <div v-if="!hideInfo" class="co-form__info">
      <span>{{ stockName || '标的' }} {{ stockCode }}</span>
      <span>现价 <strong>¥{{ priceText }}</strong></span>
    </div>

    <section
      v-for="group in visibleGroups"
      :key="group.key"
      class="co-section"
      :class="`co-section--${groupMetaClass(group.key)}`"
    >
      <header class="co-section__head">
        <span class="co-section__dot" />
        <strong class="co-section__title">{{ group.title }}</strong>
        <span v-if="group.hint" class="co-section__hint">{{ group.hint }}</span>
      </header>
      <div class="co-section__body">
        <template v-for="field in fieldsIn(group.key)" :key="field.prop">
          <div v-if="isVisible(field)" class="co-row">
            <span class="co-row__label">{{ field.label }}</span>
            <div class="co-row__control">
              <el-select
                v-if="field.type === 'select'"
                :model-value="form[field.prop]"
                :disabled="disabled || isDisabled(field)"
                size="small"
                @update:model-value="(v: any) => setField(field, v)"
              >
                <el-option v-for="opt in field.options || []" :key="String(opt.value)" :label="opt.label" :value="opt.value" />
              </el-select>
              <el-switch
                v-else-if="field.type === 'switch'"
                :model-value="form[field.prop]"
                :disabled="disabled || isDisabled(field)"
                @update:model-value="(v: any) => setField(field, v)"
              />
              <el-input
                v-else-if="field.type === 'text'"
                :model-value="form[field.prop]"
                :disabled="disabled"
                size="small"
                maxlength="255"
                placeholder="可选，例如挂单思路"
                @update:model-value="(v: any) => setField(field, v)"
              />
              <el-input-number
                v-else
                :model-value="form[field.prop]"
                :disabled="disabled || isDisabled(field)"
                :precision="precisionOf(field, ctx)"
                :min="resolveRule(field.min, form, ctx)"
                :max="resolveRule(field.max, form, ctx)"
                :step="resolveRule(field.step, form, ctx) ?? 1"
                :controls="field.precision === 'int'"
                controls-position="right"
                size="small"
                class="co-row__number"
                @update:model-value="(v: any) => setField(field, v)"
              />
              <span v-if="field.unit || dynamicUnit(field)" class="co-row__unit">{{ field.unit || dynamicUnit(field) }}</span>
              <span v-if="field.prop === 'riseStepValue'" class="co-row__action co-row__action--sell">卖出</span>
              <span v-if="field.prop === 'fallStepValue'" class="co-row__action co-row__action--buy">买入</span>
            </div>
            <el-tooltip v-if="field.tooltip" :content="field.tooltip" placement="top" :show-after="300">
              <span class="co-row__help">?</span>
            </el-tooltip>
          </div>
        </template>
      </div>
    </section>

    <div v-if="$slots.preview" class="co-form__slot">
      <slot name="preview" :values="values" :form="form" />
    </div>
    <div v-if="$slots.extra" class="co-form__slot">
      <slot name="extra" :values="values" :form="form" />
    </div>

    <div v-if="!embedded && !hideSubmit" class="co-form__submit">
      <slot name="submit" :submit="submit" :values="values">
        <el-button type="primary" size="small" :disabled="disabled" @click="submit">提交创建</el-button>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  CONDITION_GROUP_META,
  CONDITION_MODE_OPTIONS,
  buildDefaults,
  fieldContextOf,
  fieldsOfMode,
  precisionOf,
  resolveRule,
  stepUnitOf,
  validateConditionValues,
  type ConditionFieldDef,
  type ConditionMode,
  type ConditionOrderValues,
} from '@/constants/conditionOrderSchema'

defineOptions({ name: 'ConditionOrderForm' })

const props = withDefaults(defineProps<{
  mode: ConditionMode
  stockCode: string
  stockName?: string
  /** 现价：所有价格类默认值都按它预填 */
  price: number
  disabled?: boolean
  /** 聊天确认卡内嵌：不渲染模式切换和提交按钮 */
  embedded?: boolean
  hideSubmit?: boolean
  /** 父级已有模式 tab 时隐藏组件内的模式切换（训练场景） */
  hideModeSwitch?: boolean
  /** 父级已展示标的/现价时隐藏组件内的信息条（训练场景） */
  hideInfo?: boolean
  /** 外部预填值（聊天草稿），只覆盖同名字段 */
  initialValues?: Record<string, any>
  /** 场景里已有同名字段时隐藏（聊天已有 openQty，不再重复显示委托数量） */
  hiddenFields?: string[]
  /**
   * 限制可选模式（不传=4 类全给）。
   * 复盘条件单不含「网格交易」：网格没有定量、不计做T数，不进条件单列表，
   * 若这里仍放开入口，用户建完在列表里看不到，等于凭空生成一条隐形记录。
   */
  allowedModes?: ConditionMode[]
}>(), {
  stockName: '',
  disabled: false,
  embedded: false,
  hideSubmit: false,
  hideModeSwitch: false,
  hideInfo: false,
  initialValues: () => ({}),
  hiddenFields: () => [],
})

const emit = defineEmits<{
  (e: 'update:mode', mode: ConditionMode): void
  (e: 'update:values', values: Record<string, any>): void
  (e: 'submit', values: ConditionOrderValues): void
}>()

const ctx = computed(() => fieldContextOf(props.stockCode, props.price))
const priceText = computed(() => (Number(props.price) || 0).toFixed(ctx.value.digits))

/** 模式切换栏的可选项：父级限制了就只给允许的那几类 */
const modeOptions = computed(() => {
  const allowed = props.allowedModes
  if (!allowed?.length) return CONDITION_MODE_OPTIONS
  return CONDITION_MODE_OPTIONS.filter((opt) => allowed.includes(opt.value))
})

// 当前模式被父级排除时（含外部残留），回落到第一个允许的模式，避免渲染出一堆用不上的字段
watch(
  modeOptions,
  (options) => {
    if (!options.length) return
    if (!options.some((opt) => opt.value === props.mode)) emit('update:mode', options[0].value)
  },
  { immediate: true },
)

const form = reactive<Record<string, any>>({ ...buildDefaults(props.mode, ctx.value) })
/** 被用户手动改过的字段：现价异步到达时不覆盖这些值 */
const touched = new Set<string>()

/** 应用外部预填：只覆盖字段表里当前模式认识的键，避免草稿脏字段污染 */
function applyInitialValues() {
  const allowed = new Set(fieldsOfMode(props.mode).map((f) => f.prop))
  for (const [key, value] of Object.entries(props.initialValues || {})) {
    if (!allowed.has(key) || value === undefined || value === null || value === '') continue
    form[key] = typeof form[key] === 'number' ? Number(value) : value
  }
}
applyInitialValues()

watch(
  () => props.mode,
  (mode) => {
    const next = buildDefaults(mode, ctx.value)
    for (const key of Object.keys(form)) delete form[key]
    Object.assign(form, next)
    touched.clear()
    emitValues()
  },
)

/** 价格变化时只重算默认值：用户手动改过的字段保留，外部预填的字段也不覆盖 */
watch(
  () => [props.price, props.stockCode] as const,
  () => {
    const fresh = fieldContextOf(props.stockCode, props.price)
    const defaults = buildDefaults(props.mode, fresh)
    for (const field of fieldsOfMode(props.mode)) {
      const key = field.prop
      const filled = props.initialValues?.[key]
      if (touched.has(key) || (filled !== undefined && filled !== null && filled !== '')) continue
      form[key] = defaults[key]
    }
    emitValues()
  },
)

watch(
  () => props.initialValues,
  () => applyInitialValues(),
  { deep: true },
)

const visibleGroups = computed(() =>
  CONDITION_GROUP_META.filter((g) => fieldsIn(g.key).some((f) => isVisible(f))),
)

function fieldsIn(group: ConditionFieldDef['group']) {
  return fieldsOfMode(props.mode, group).filter((f) => !props.hiddenFields.includes(f.prop))
}

function groupMetaClass(key: string): string {
  if (key === 'trigger') return 'info'
  if (key === 'order') return 'warning'
  return 'plain'
}

function isVisible(field: ConditionFieldDef): boolean {
  return field.visible ? field.visible(form) : true
}

function isDisabled(field: ConditionFieldDef): boolean {
  return field.disabled ? field.disabled(form) : false
}

/** 网格步长的单位跟随涨跌类型切换：按价格差=元，否则=% */
function dynamicUnit(field: ConditionFieldDef): string {
  if (field.prop === 'riseStepValue' || field.prop === 'fallStepValue') return stepUnitOf(form)
  return ''
}

function setField(field: ConditionFieldDef, value: any) {
  touched.add(field.prop)
  form[field.prop] = value
  // 联动：网格步长类型切换后把步长重置到该类型的默认档，避免「3 元」与「3%」混用
  if (field.prop === 'stepType') {
    const pct = form.stepType === 'price'
      ? Math.max(ctx.value.minStep, Number((props.price * 0.03).toFixed(ctx.value.digits)))
      : 3
    form.riseStepValue = pct
    form.fallStepValue = pct
  }
  // 联动：止盈切到价格模式时关闭回落卖出，避免隐藏状态仍按回落口径提交
  if (field.prop === 'tpMode' && value === 'price') form.tpTrailing = false
  // 联动：网格基准价按日涨跌幅时随现价走
  if (field.prop === 'stepType' && value === 'dayPct') form.basePrice = ctx.value.price
  emitValues()
}

/** 当前表单值（扁平字段表形态，聊天内嵌回写用） */
function flatValues(): Record<string, any> {
  return { ...form }
}

function emitValues() {
  emit('update:values', flatValues())
}

/** 首次挂载即交出默认值：聊天内嵌记录需要立刻拿到完整的 triggerParams */
onMounted(() => emitValues())

/** 组装统一值：params 取字段表中 scope=params 的键，root 键提到顶层 */
function values(): ConditionOrderValues {
  const params: Record<string, any> = {}
  for (const field of fieldsOfMode(props.mode)) {
    if (field.scope === 'root') continue
    params[field.prop] = form[field.prop]
  }
  const qty = props.mode === 'GRID' ? Number(form.buyQty) : Number(form.qty)
  return {
    mode: props.mode,
    qty,
    validDays: Number(form.validDays),
    note: String(form.note || '').trim() || undefined,
    params: params as ConditionOrderValues['params'],
  }
}

function validate(): ConditionOrderValues | null {
  const result = values()
  const error = validateConditionValues(result, props.stockCode)
  if (error) {
    ElMessage.warning(error)
    return null
  }
  return result
}

function submit() {
  const result = validate()
  if (!result) return
  emit('submit', result)
}

function reset() {
  const next = buildDefaults(props.mode, ctx.value)
  for (const key of Object.keys(form)) delete form[key]
  Object.assign(form, next)
  touched.clear()
  applyInitialValues()
  emitValues()
}

function handleModeChange(mode: ConditionMode) {
  emit('update:mode', mode)
}

defineExpose({ validate, values, reset, flatValues })
</script>

<style scoped>
.co-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.co-form__modes :deep(.el-radio-group) {
  display: flex;
  flex-wrap: wrap;
}
.co-form__desc {
  margin: 4px 0 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-secondary, #909399);
}
.co-form__info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
  background: var(--bg-card, #fff);
  border-radius: var(--radius, 6px);
}
.co-form__info strong {
  font-family: var(--font-mono, monospace);
  font-size: 13px;
  color: var(--text-primary, #303133);
}
.co-section {
  padding: 8px 12px 10px;
  border-radius: var(--radius, 6px);
}
.co-section--info { background: var(--info-light, #ecf5ff); }
.co-section--warning { background: var(--danger-light, #fef0f0); }
.co-section--plain { background: var(--bg-card, #fff); }
.co-section__head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 22px;
}
.co-section__dot {
  flex: 0 0 auto;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-secondary, #909399);
}
.co-section--info .co-section__dot { background: var(--info, #409eff); }
.co-section--warning .co-section__dot { background: var(--warning, #e6a23c); }
.co-section__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #303133);
}
.co-section__hint {
  overflow: hidden;
  font-size: 11px;
  color: var(--text-secondary, #909399);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.co-section__body {
  display: flex;
  flex-direction: column;
}
.co-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  border-top: 1px solid var(--border-light, #ebeef5);
}
.co-section__body > .co-row:first-child { border-top: none; }
.co-row__label {
  flex: 0 0 84px;
  font-size: 12px;
  color: var(--text-primary, #303133);
}
.co-row__control {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.co-row__control :deep(.el-input-number),
.co-row__control :deep(.el-select) {
  flex: 1 1 0;
  min-width: 0;
}
.co-row__number :deep(.el-input__inner) { text-align: right; }
.co-row__unit {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--text-secondary, #909399);
  white-space: nowrap;
}
.co-row__action {
  flex: 0 0 auto;
  font-size: 12px;
  font-weight: 600;
}
.co-row__action--sell { color: var(--rise, #f65159); }
.co-row__action--buy { color: var(--fall, #1ebf6f); }
.co-row__help {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  font-size: 11px;
  line-height: 14px;
  text-align: center;
  color: var(--text-secondary, #909399);
  border: 1px solid var(--border, #dcdfe6);
  border-radius: 50%;
  cursor: help;
}
.co-form__slot { margin-top: 2px; }
.co-form__submit { margin-top: 2px; }
.co-form__submit :deep(.el-button) { width: 100%; }
.co-form--embedded {
  gap: 6px;
}
.co-form--embedded .co-section {
  padding: 6px 8px 8px;
}
.co-form--embedded .co-section__hint {
  display: none;
}
</style>
