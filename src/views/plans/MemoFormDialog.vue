<!--
 * 备忘录 — 新建/编辑弹窗
 * 记录「可能影响股票交易的事件」：事件起止日期 + 影响方向/说明 + 影响标的（股票/板块可多选）
 * 保留规则类型 / 适用月份 / 动作；标题与内容至少填写一项
-->
<template>
  <EditDialog
    v-model="visible"
    :is-edit="isEdit"
    create-title="新建备忘"
    edit-title="编辑备忘"
    width="580px"
    :submitting="submitting"
    @confirm="handleConfirm"
    @close="handleClose"
  >
    <template #form>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="86px" size="small">
        <el-form-item label="事件期">
          <el-date-picker
            v-model="form.eventRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="生效开始日"
            end-placeholder="结束日（空=长期）"
            style="width: 100%;"
          />
        </el-form-item>
        <el-form-item label="影响方向">
          <el-select v-model="form.impactDirection" clearable placeholder="未指定" style="width: 100%;">
            <el-option
              v-for="item in MEMO_IMPACT_DIRECTION_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="影响说明">
          <el-input v-model="form.impactNote" maxlength="255" show-word-limit placeholder="一句话说明对交易的影响（选填）" />
        </el-form-item>
        <el-form-item label="规则类型">
          <el-select v-model="form.ruleType" clearable placeholder="普通备忘" style="width: 100%;">
            <el-option
              v-for="item in MEMO_RULE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="适用月份">
          <el-select
            v-model="form.months"
            multiple
            collapse-tags
            collapse-tags-tooltip
            placeholder="不限月份（可多选）"
            style="width: 100%;"
          >
            <el-option
              v-for="item in MEMO_MONTH_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="动作">
          <el-select v-model="form.action" clearable placeholder="未指定" style="width: 100%;">
            <el-option
              v-for="item in MEMO_ACTION_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="影响标的">
          <div class="target-box">
            <div class="target-stocks">
              <el-tag
                v-for="item in form.stockTargets"
                :key="item.stockCode"
                closable
                size="small"
                @close="removeStock(item.stockCode)"
              >
                {{ item.stockName || item.stockCode }}（{{ item.stockCode }}）
              </el-tag>
              <el-button size="small" @click="pickerVisible = true">添加股票</el-button>
            </div>
            <el-select
              v-model="form.sectorTargets"
              multiple
              filterable
              allow-create
              default-first-option
              collapse-tags
              placeholder="添加板块（输入后回车）"
              style="width: 100%;"
            />
          </div>
        </el-form-item>
        <el-form-item label="标题" prop="title">
          <el-input v-model="form.title" maxlength="50" show-word-limit placeholder="备忘标题（选填）" />
        </el-form-item>
        <el-form-item label="内容" prop="content">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="4"
            maxlength="500"
            show-word-limit
            placeholder="事件描述（标题与内容至少填写一项，如：某公司 11 月解禁，短期承压）"
          />
        </el-form-item>
        <el-form-item label="优先级" prop="priority">
          <el-select v-model="form.priority" style="width: 100%;">
            <el-option label="高" :value="1" />
            <el-option label="中" :value="2" />
            <el-option label="低" :value="3" />
          </el-select>
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>

  <StockPickerDialog v-model="pickerVisible" title="选择影响股票" @confirm="handlePickerConfirm" />
</template>

<script setup lang="ts">
defineOptions({ name: 'MemoFormDialog' })

import { ref, reactive, computed, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { EditDialog, StockPickerDialog } from '@/components/base'
import {
  MEMO_ACTION_OPTIONS,
  MEMO_IMPACT_DIRECTION_OPTIONS,
  MEMO_MONTH_OPTIONS,
  MEMO_RULE_TYPE_OPTIONS,
  parseMemoMonths,
} from '@/constants/memo'
import { createMemo, updateMemo } from '@/api/memo'
import type { Memo, MemoAction, MemoImpactDirection, MemoRuleType, MemoTarget } from '@/types'

const props = defineProps<{
  modelValue: boolean
  /** 编辑目标；为空表示新建 */
  memo?: Memo | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const isEdit = computed(() => !!props.memo?.id)
const submitting = ref(false)
const formRef = ref<FormInstance>()
const pickerVisible = ref(false)

const form = reactive({
  ruleType: '' as MemoRuleType | '',
  months: [] as number[],
  action: '' as MemoAction | '',
  title: '',
  content: '',
  priority: 2 as 1 | 2 | 3,
  eventRange: [] as string[],
  impactDirection: '' as MemoImpactDirection | '',
  impactNote: '',
  stockTargets: [] as Array<{ stockCode: string; stockName: string }>,
  sectorTargets: [] as string[],
})

/** 与后端校验保持一致：标题和内容至少填写一项 */
function validateNotEmpty(_rule: any, _value: any, callback: (error?: Error) => void) {
  if (!form.title.trim() && !form.content.trim()) {
    callback(new Error('标题和内容至少填写一项'))
    return
  }
  callback()
}

const rules: FormRules = {
  title: [{ validator: validateNotEmpty, trigger: 'blur' }],
  content: [{ validator: validateNotEmpty, trigger: 'blur' }],
}

/** 编辑回填：targets 拆分回股票/板块两个本地列表；旧数据无 targets 时回落到单标的字段 */
function fillFromMemo(memo: Memo) {
  form.ruleType = memo.ruleType || ''
  form.months = parseMemoMonths(memo.months)
  form.action = memo.action || ''
  form.title = memo.title || ''
  form.content = memo.content || ''
  form.priority = memo.priority === 1 || memo.priority === 3 ? memo.priority : 2
  form.eventRange = memo.eventStartDate
    ? [memo.eventStartDate, memo.eventEndDate || memo.eventStartDate]
    : []
  form.impactDirection = memo.impactDirection || ''
  form.impactNote = memo.impactNote || ''

  const targets: MemoTarget[] = memo.targets?.length
    ? memo.targets
    : [
      ...(memo.stockCode ? [{ targetType: 'STOCK' as const, targetCode: memo.stockCode, targetName: memo.stockName }] : []),
      ...(memo.sectorName ? [{ targetType: 'SECTOR' as const, targetCode: memo.sectorName, targetName: memo.sectorName }] : []),
    ]
  form.stockTargets = targets
    .filter((item) => item.targetType === 'STOCK')
    .map((item) => ({ stockCode: item.targetCode, stockName: item.targetName || '' }))
  form.sectorTargets = targets
    .filter((item) => item.targetType === 'SECTOR')
    .map((item) => item.targetName || item.targetCode)
}

function resetForm() {
  form.ruleType = ''
  form.months = []
  form.action = ''
  form.title = ''
  form.content = ''
  form.priority = 2
  form.eventRange = []
  form.impactDirection = ''
  form.impactNote = ''
  form.stockTargets = []
  form.sectorTargets = []
}

watch(
  () => [props.modelValue, props.memo] as const,
  ([open, memo]) => {
    if (!open) return
    if (memo) fillFromMemo(memo)
    else resetForm()
  },
  { immediate: true },
)

function removeStock(stockCode: string) {
  form.stockTargets = form.stockTargets.filter((item) => item.stockCode !== stockCode)
}

/** 追加股票（同一代码去重，支持多选） */
function handlePickerConfirm({ stockCode, stockName }: { stockCode: string; stockName: string }) {
  const code = String(stockCode || '').trim()
  if (!code) return
  if (form.stockTargets.some((item) => item.stockCode === code)) return
  form.stockTargets.push({ stockCode: code, stockName: String(stockName || '').trim() })
}

function handleClose() {
  formRef.value?.clearValidate()
}

/** 组装 targets：股票 + 板块（板块去重、去空白） */
function buildTargets(): MemoTarget[] {
  const targets: MemoTarget[] = form.stockTargets.map((item) => ({
    targetType: 'STOCK',
    targetCode: item.stockCode,
    targetName: item.stockName,
  }))
  const sectors = Array.from(new Set(form.sectorTargets.map((name) => String(name || '').trim()).filter(Boolean)))
  sectors.forEach((name) => targets.push({ targetType: 'SECTOR', targetCode: name, targetName: name }))
  return targets
}

async function handleConfirm() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    // daterange 清空后 v-model 为 null，统一兜底成空数组
    const eventRange = form.eventRange || []
    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      priority: form.priority,
      ruleType: form.ruleType,
      months: [...form.months].sort((a, b) => a - b).join(','),
      action: form.action,
      eventStartDate: eventRange[0] || null,
      eventEndDate: eventRange[1] || null,
      impactDirection: form.impactDirection,
      impactNote: form.impactNote.trim(),
      targets: buildTargets(),
    }
    if (isEdit.value && props.memo) {
      await updateMemo(props.memo.id, payload)
      ElMessage.success('备忘已更新')
    } else {
      await createMemo(payload)
      ElMessage.success('备忘已保存')
    }
    visible.value = false
    emit('saved')
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.target-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.target-stocks {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
