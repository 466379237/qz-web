<!--
 * 关注事件 — 新增/编辑弹窗
-->
<template>
  <EditDialog
    v-model="visible"
    :is-edit="isEdit"
    create-title="新增关注事件"
    edit-title="编辑关注事件"
    width="560px"
    :submitting="submitting"
    label-width="96px"
    @confirm="handleConfirm"
    @close="handleClose"
  >
    <template #form>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px" size="small">
        <el-form-item label="事件" prop="title">
          <el-input v-model="form.title" maxlength="200" placeholder="事件标题" show-word-limit />
        </el-form-item>
        <el-form-item label="发生时间" prop="occurredAt">
          <el-date-picker
            v-model="form.occurredAt"
            type="datetime"
            placeholder="选择事件发生时间"
            value-format="YYYY-MM-DD HH:mm:ss"
            style="width: 100%;"
          />
        </el-form-item>
        <el-form-item label="等级" prop="level">
          <el-select v-model="form.level" style="width: 100%;">
            <el-option label="高" value="HIGH" />
            <el-option label="中" value="MEDIUM" />
            <el-option label="低" value="LOW" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="isEdit" label="状态" prop="status">
          <el-select v-model="form.status" style="width: 100%;">
            <el-option label="关注" value="FOLLOWING" />
            <el-option label="紧急" value="URGENT" />
            <el-option label="不关注" value="IGNORED" />
            <el-option label="押后" value="DEFERRED" />
          </el-select>
        </el-form-item>
        <el-form-item label="关注期限">
          <el-select v-model="form.followDuration" style="width: 100%;">
            <el-option label="不限期" :value="0" />
            <el-option label="1 周" :value="7" />
            <el-option label="1 个月" :value="30" />
            <el-option label="3 个月" :value="90" />
            <el-option label="6 个月" :value="180" />
          </el-select>
          <div class="stock-assoc__tip">到期后将提醒是否延续关注，不延续则自动切换为「不关注」</div>
        </el-form-item>
        <el-form-item label="事件详情">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="补充事件背景、来源、影响范围等（选填）"
          />
          <div class="stock-assoc__tip">事件标题与详情将用于 AI 公开资讯检索，请勿填写持仓数量、成本、账户等隐私信息</div>
        </el-form-item>
        <el-form-item label="关联股票">
          <div class="stock-assoc">
            <div class="stock-assoc__row">
              <el-input
                v-model="assocInput.stockCode"
                placeholder="6位代码（选填）"
                maxlength="10"
                style="width: 140px;"
              />
              <el-input
                v-model="assocInput.stockName"
                placeholder="名称（选填）"
                maxlength="32"
                style="width: 160px;"
              />
              <el-button size="small" @click="handleAddAssoc">添加</el-button>
              <el-button size="small" @click="pickerVisible = true">从股池选择</el-button>
            </div>
            <div v-if="form.stockCodes.length" class="stock-assoc__tags">
              <el-tag
                v-for="(item, index) in form.stockCodes"
                :key="item.stockCode"
                closable
                size="small"
                @close="form.stockCodes.splice(index, 1)"
              >
                {{ item.stockName || item.stockCode }}（{{ item.stockCode }}）
              </el-tag>
            </div>
            <div class="stock-assoc__tip">事件与股票建立关联后，个人复盘时会展示该事件最新进展；AI 评估也会自动补充受影响股票</div>
          </div>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.note" type="textarea" :rows="2" maxlength="500" placeholder="个人备注（选填）" />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>

  <StockPickerDialog v-model="pickerVisible" title="选择关联股票" @confirm="handlePickerConfirm" />
</template>

<script setup lang="ts">
import { ref, reactive, watch, computed } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { EditDialog, StockPickerDialog } from '@/components/base'
import { createInvestmentEvent, updateInvestmentEvent } from '@/api/investmentEvent'
import type { InvestmentEvent, InvestmentEventLevel, InvestmentEventStatus, InvestmentEventStockInput } from '@/types'
import { addMonths } from '@/utils/investmentEvent'

const props = defineProps<{
  modelValue: boolean
  isEdit?: boolean
  event?: InvestmentEvent | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const isEdit = computed(() => !!props.isEdit)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  title: '',
  occurredAt: '',
  level: 'MEDIUM' as InvestmentEventLevel,
  status: 'FOLLOWING' as InvestmentEventStatus,
  /** 关注期限（天数，0=不限期） */
  followDuration: 30 as number,
  content: '',
  note: '',
  /** 手动关联股票列表（编辑时仅加载 MANUAL 来源） */
  stockCodes: [] as InvestmentEventStockInput[],
})

/** 期限天数 → 到期时间（编辑以原关注时间为基准，新建以当前时间为基准） */
function computeFollowExpireAt(baseTime?: string): string | null {
  if (!form.followDuration) return null
  const base = baseTime ? new Date(baseTime) : new Date()
  if (form.followDuration === 7) {
    return new Date(base.getTime() + 7 * 86400000).toISOString()
  }
  // 30/90/180 天按自然月近似折算（1/3/6 个月）
  const months = form.followDuration / 30
  return addMonths(base, months)
}

/** 关联股票手动输入 */
const assocInput = reactive({ stockCode: '', stockName: '' })
/** 股池选择弹窗 */
const pickerVisible = ref(false)

const rules: FormRules = {
  title: [{ required: true, message: '请输入事件标题', trigger: 'blur' }],
  occurredAt: [{ required: true, message: '请选择发生时间', trigger: 'change' }],
  level: [{ required: true, message: '请选择等级', trigger: 'change' }],
}

/** 添加关联股票（去重） */
function pushStockCode(stockCode: string, stockName?: string) {
  const code = String(stockCode || '').trim()
  if (!code) return
  if (form.stockCodes.some((s) => s.stockCode === code)) return
  form.stockCodes.push({ stockCode: code, stockName: String(stockName || '').trim() || undefined })
}

/** 手动输入添加 */
function handleAddAssoc() {
  const code = String(assocInput.stockCode || '').trim()
  if (!/^\d{6}$/.test(code)) {
    ElMessage.warning('请输入 6 位股票代码')
    return
  }
  pushStockCode(code, assocInput.stockName)
  assocInput.stockCode = ''
  assocInput.stockName = ''
}

/** 股池选择确认（单选，逐个加入） */
function handlePickerConfirm({ stockCode, stockName }: { stockCode: string; stockName: string }) {
  pushStockCode(stockCode, stockName)
}

function resetForm() {
  form.title = ''
  form.occurredAt = ''
  form.level = 'MEDIUM'
  form.status = 'FOLLOWING'
  form.followDuration = 30
  form.content = ''
  form.note = ''
  form.stockCodes = []
}

/** 按现有到期时间与关注时间的差值匹配最近的期限选项 */
function matchFollowDuration(event: InvestmentEvent): number {
  if (!event.followExpireAt) return 0
  const diffDays = (new Date(event.followExpireAt).getTime() - new Date(event.followedAt).getTime()) / 86400000
  if (diffDays < 8) return 7
  if (diffDays < 45) return 30
  if (diffDays < 135) return 90
  return 180
}

function fillForm(event: InvestmentEvent) {
  form.title = event.title
  form.occurredAt = event.occurredAt
  form.level = event.level
  form.status = event.status
  form.followDuration = matchFollowDuration(event)
  form.content = event.content || ''
  form.note = event.note || ''
  // 编辑时仅回填手动关联（AI 关联由 AI 评估维护，不在此处编辑）
  form.stockCodes = (event.stocks || [])
    .filter((s) => s.source === 'MANUAL')
    .map((s) => ({ stockCode: s.stockCode, stockName: s.stockName || undefined }))
}

watch(
  () => [props.modelValue, props.event] as const,
  ([open, event]) => {
    if (!open) return
    if (props.isEdit && event) {
      fillForm(event)
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

function handleClose() {
  formRef.value?.clearValidate()
}

async function handleConfirm() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    const stockCodes = form.stockCodes.length ? form.stockCodes : undefined
    if (isEdit.value && props.event) {
      await updateInvestmentEvent(props.event.id, {
        title: form.title,
        occurredAt: form.occurredAt,
        level: form.level,
        status: form.status,
        // 关注到期时间以原关注时间为基准重新计算
        followExpireAt: computeFollowExpireAt(props.event.followedAt),
        content: form.content || undefined,
        note: form.note || undefined,
        // 编辑时始终提交手动关联（空数组=清空），覆盖服务端 MANUAL 关联
        stockCodes: form.stockCodes,
      })
      ElMessage.success('更新成功')
    } else {
      await createInvestmentEvent({
        title: form.title,
        occurredAt: form.occurredAt,
        level: form.level,
        // 新建以当前时间（即后端关注时间）为基准计算到期时间
        followExpireAt: computeFollowExpireAt(),
        content: form.content || undefined,
        note: form.note || undefined,
        stockCodes,
      })
      ElMessage.success('创建成功，AI 评估已自动启动')
    }
    visible.value = false
    emit('saved')
  } catch {
    /* 拦截器已提示 */
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.stock-assoc__row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.stock-assoc__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.stock-assoc__tip {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  line-height: 1.5;
}
</style>
