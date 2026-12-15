<!--
 * 事件影响评估人工修正弹窗
 * 生成 MANUAL_CORRECTION 新版本，不覆盖历史版本
-->
<template>
  <EditDialog
    v-model="visible"
    :is-edit="true"
    edit-title="修正影响评估"
    width="720px"
    :submitting="submitting"
    label-width="96px"
    @confirm="handleConfirm"
    @close="handleClose"
  >
    <template #form>
      <el-form :model="form" label-width="96px" size="small">
        <el-form-item label="长期有效">
          <el-switch v-model="form.longTerm" @change="handleLongTermChange" />
        </el-form-item>
        <el-form-item label="开始日期">
          <el-date-picker
            v-model="form.impactStartDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="影响开始日期"
            style="width: 100%;"
          />
        </el-form-item>
        <el-form-item v-if="!form.longTerm" label="结束日期">
          <el-date-picker
            v-model="form.impactEndDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="影响结束日期"
            style="width: 100%;"
          />
        </el-form-item>
        <el-form-item label="整体方向">
          <el-select v-model="form.direction" style="width: 100%;">
            <el-option v-for="opt in DIRECTION_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="影响强度">
          <el-select v-model="form.strength" style="width: 100%;">
            <el-option v-for="opt in STRENGTH_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="波及板块">
          <div class="sector-list">
            <div v-for="(sec, idx) in form.sectors" :key="idx" class="sector-row">
              <el-input v-model="sec.sectorName" placeholder="板块名称" style="width: 150px;" />
              <el-input v-model="sec.sectorCode" placeholder="BK代码(选填)" style="width: 110px;" />
              <el-select v-model="sec.direction" style="width: 96px;">
                <el-option v-for="opt in DIRECTION_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
              <el-select v-model="sec.strength" style="width: 84px;">
                <el-option v-for="opt in STRENGTH_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
              <el-input v-model="sec.reason" placeholder="理由" style="flex: 1;" />
              <el-button type="danger" link @click="removeSector(idx)">删除</el-button>
            </div>
            <el-button v-if="form.sectors.length < 20" size="small" @click="addSector">+ 添加板块</el-button>
          </div>
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="保存后生成新的人工修正版本；历史版本与证据核验结论不会被覆盖。"
        />
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'EventImpactAssessmentDialog' })

import { reactive, ref, watch, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { EditDialog } from '@/components/base'
import { saveInvestmentEventImpactAssessment } from '@/api/investmentEvent'
import type {
  InvestmentEvent,
  InvestmentEventImpactDirection,
  InvestmentEventImpactStrength,
} from '@/types'

const DIRECTION_OPTIONS = [
  { label: '利好', value: 'POSITIVE' },
  { label: '利空', value: 'NEGATIVE' },
  { label: '中性', value: 'NEUTRAL' },
  { label: '分化', value: 'MIXED' },
  { label: '未明确', value: 'UNKNOWN' },
]
const STRENGTH_OPTIONS = [
  { label: '强', value: 'HIGH' },
  { label: '中', value: 'MEDIUM' },
  { label: '弱', value: 'LOW' },
  { label: '未知', value: 'UNKNOWN' },
]

const props = defineProps<{
  modelValue: boolean
  event: InvestmentEvent | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const submitting = ref(false)

interface SectorFormRow {
  sectorName: string
  sectorCode: string
  direction: InvestmentEventImpactDirection
  strength: InvestmentEventImpactStrength
  reason: string
}

const form = reactive({
  impactStartDate: '' as string | null,
  impactEndDate: '' as string | null,
  longTerm: false,
  direction: 'UNKNOWN' as InvestmentEventImpactDirection,
  strength: 'UNKNOWN' as InvestmentEventImpactStrength,
  sectors: [] as SectorFormRow[],
})

function handleLongTermChange(val: boolean | string | number) {
  if (Boolean(val)) form.impactEndDate = null
}

function addSector() {
  form.sectors.push({
    sectorName: '',
    sectorCode: '',
    direction: form.direction,
    strength: form.strength,
    reason: '',
  })
}

function removeSector(idx: number) {
  form.sectors.splice(idx, 1)
}

function resetForm(event: InvestmentEvent) {
  const impact = event.currentAnalysis?.result?.impact
  const start = impact?.startDate || event.impactStartDate || null
  const end = impact?.longTerm ? null : (impact?.endDate || event.impactEndDate || null)
  form.impactStartDate = start ? String(start).slice(0, 10) : null
  form.impactEndDate = end ? String(end).slice(0, 10) : null
  form.longTerm = Boolean(impact?.longTerm ?? event.longTerm)
  form.direction = (impact?.direction || event.impactDirection || 'UNKNOWN') as InvestmentEventImpactDirection
  form.strength = (impact?.strength || event.impactStrength || 'UNKNOWN') as InvestmentEventImpactStrength
  const sectors = impact?.sectors || event.sectors || []
  form.sectors = sectors.map((s: any) => ({
    sectorName: s.sectorName || s.rawName || '',
    sectorCode: s.sectorCode || '',
    direction: s.direction || form.direction,
    strength: s.strength || form.strength,
    reason: s.reason || '',
  }))
}

watch(
  () => [props.modelValue, props.event] as const,
  ([open, event]) => {
    if (open && event) resetForm(event)
  },
  { immediate: true },
)

function handleClose() {
  // 关闭时无需额外清理
}

async function handleConfirm() {
  const event = props.event
  if (!event) return
  if (!form.longTerm && form.impactStartDate && form.impactEndDate && form.impactEndDate < form.impactStartDate) {
    ElMessage.warning('结束日期不能早于开始日期')
    return
  }
  const sectors = form.sectors
    .map((s) => ({
      sectorName: s.sectorName.trim(),
      sectorCode: s.sectorCode.trim() || null,
      direction: s.direction,
      strength: s.strength,
      relevance: 'DIRECT' as const,
      reason: s.reason.trim(),
    }))
    .filter((s) => s.sectorName)
  if (sectors.length > 20) {
    ElMessage.warning('涉及板块最多 20 个')
    return
  }
  submitting.value = true
  try {
    await saveInvestmentEventImpactAssessment(event.id, {
      impactStartDate: form.impactStartDate || null,
      impactEndDate: form.longTerm ? null : (form.impactEndDate || null),
      longTerm: form.longTerm,
      direction: form.direction,
      strength: form.strength,
      sectors,
    })
    ElMessage.success('已生成人工修正版本')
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
.sector-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}
.sector-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}
</style>
