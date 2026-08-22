<!--
 * ReviewPlanDialog 计划复盘弹窗
 * 用于对计划进行复盘，记录是否达到目标、完成度、复盘备注
 * 字段说明：移除"操作方向/目标价格/实际成交价"（局限计划范围），
 *          新增"计划事件"展示和"完成度"字段，"是否达到目标"必填
-->
<template>
  <EditDialog
    v-model="visible"
    title="计划复盘"
    width="480px"
    submit-text="保存复盘"
    :submitting="submitting"
    @confirm="handleConfirm"
  >
    <template #form>
      <el-form
        v-if="plan"
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
      >
        <!-- 计划信息展示（精简：计划事件 + 日期 + 股票） -->
        <el-descriptions :column="1" border size="small" style="margin-bottom: 20px;">
          <el-descriptions-item label="计划事件">
            {{ plan.content || plan.note || '（无内容）' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="plan.planDate" label="计划日期">
            {{ plan.planDate }}
          </el-descriptions-item>
          <el-descriptions-item v-if="plan.stockCode" label="股票">
            {{ plan.stockName }} ({{ plan.stockCode }})
          </el-descriptions-item>
        </el-descriptions>

        <!-- 是否达到目标（必填） -->
        <el-form-item label="是否达到目标" prop="targetReached" required>
          <el-radio-group v-model="form.targetReached" @change="handleTargetReachedChange">
            <el-radio :value="true">
              <el-text type="success">已达到</el-text>
            </el-radio>
            <el-radio :value="false">
              <el-text type="danger">未达到</el-text>
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <!-- 完成度：仅在"未达到"时显示且必填 -->
        <el-form-item
          v-if="form.targetReached === false"
          label="完成度"
          prop="completionRate"
          required
        >
          <el-input-number
            v-model="form.completionRate"
            :min="0"
            :max="100"
            :step="10"
            style="width: 140px;"
          />
          <span style="margin-left: 8px; color: var(--text-secondary); font-size: 12px;">%</span>
          <span style="margin-left: 12px; color: var(--text-secondary); font-size: 12px;">（0-100，表示计划执行程度）</span>
        </el-form-item>

        <el-form-item label="复盘备注" prop="reviewNote">
          <el-input
            v-model="form.reviewNote"
            type="textarea"
            :rows="4"
            placeholder="记录本次计划执行的复盘心得、经验教训..."
          />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch, toRaw } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { WeeklyPlan, ReviewPlanDto } from '@/types'
import { EditDialog } from '@/components/base'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  modelValue: boolean
  plan?: WeeklyPlan | null
}>()

/**
 * confirm 事件返回值语义：
 *   - true / undefined：父组件业务保存成功，弹窗关闭
 *   - false：父组件业务保存失败（或接口非 code=0），弹窗保持打开保留用户输入
 *   - Promise<boolean>：父组件异步处理（推荐），子组件在此期间显示 submitting loading
 */
const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [planId: number, data: ReviewPlanDto]
}>()

const formRef = ref<FormInstance>()
const submitting = ref(false)
const visible = ref(false)

watch(() => props.modelValue, (v) => {
  visible.value = v
})

// 表单状态：targetReached 改为 null 表示未选择，completionRate 新增完成度字段
const form = reactive({
  targetReached: null as boolean | null,
  completionRate: 70 as number | null,
  reviewNote: '',
})

// 表单校验规则：是否达到目标必填；完成度仅在未达到时必填（0-100）
const rules: FormRules = {
  targetReached: [
    { required: true, message: '请选择是否达到目标', trigger: 'change' },
  ],
  completionRate: [
    {
      validator: (_rule, _value, callback) => {
        if (form.targetReached === false && (form.completionRate == null || form.completionRate < 0 || form.completionRate > 100)) {
          callback(new Error('未达到时请填写完成度（0-100）'))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
}

// 弹窗打开时初始化表单数据
watch(visible, (v) => {
  emit('update:modelValue', v)
  if (v && props.plan) {
    form.targetReached = props.plan.targetReached ?? null
    form.completionRate = props.plan.completionRate ?? 70
    form.reviewNote = props.plan.reviewNote ?? ''
  }
})

/**
 * 切换"是否达到目标"时的处理
 * - 已达到：清空完成度（提交时也不传）
 * - 未达到：若完成度为空则填默认值 70%
 */
function handleTargetReachedChange(val: boolean | null) {
  if (val === true) {
    form.completionRate = null
  } else if (val === false && form.completionRate == null) {
    form.completionRate = 70
  }
}

/** 确认提交 - 由 EditDialog 的 @confirm 触发
 *  关键修复：
 *   1. 校验失败不关闭弹窗，明确 toast 提示缺什么字段
 *   2. 先 emit confirm 给父组件，等父组件异步处理结果
 *      - 成功（true/undefined）→ 关弹窗
 *      - 失败（false）→ 不关门、保留输入、让用户知道保存未生效
 *   3. 按钮加 submitting 防重复点击（透传给 EditDialog）
 */
async function handleConfirm() {
  if (!formRef.value || !props.plan) return
  submitting.value = true
  try {
    // Element Plus Form：validate() 无参数 → 返回 Promise<void>，失败抛错（统一 try/catch）
    try {
      await formRef.value.validate()
    } catch (err: any) {
      const fields = Array.isArray(err)
        ? err.map((e: any) => e?.message || '').filter(Boolean).join('；')
        : (err?.message || '请检查表单')
      ElMessage.warning('请完成复盘表单填写：' + fields)
      return  // ⭐ 校验失败：不关闭、不 emit
    }

    // 构造 payload
    const payload: ReviewPlanDto = {
      targetReached: form.targetReached as boolean,
      completionRate: form.targetReached === false ? (form.completionRate ?? 0) : undefined,
      reviewNote: form.reviewNote || undefined,
    }

    // ⭐ 关键：emit 后**等待父组件业务处理结果**
    // Vue 3 defineEmits 返回值就是 emit(...) 本身的返回值；父组件如果处理函数是 async，
    // 我们需要把 emit 结果包成 Promise<any> 解析最终布尔语义。
    const result: any = emit('confirm', props.plan.id, toRaw(payload))
    const resolved = await Promise.resolve(result)
    if (resolved === false) {
      // 父组件显式返回 false：业务失败，不关门
      return
    }
    // 成功：关弹窗
    visible.value = false
  } finally {
    submitting.value = false
  }
}
</script>
