<!--
 * StockAssessment 股票评估可复用组件
 * 封装 el-transfer 穿梭框 + 条件管理，支持加载/保存评估条件
 * 依赖 AddConditionDialog 子组件
-->
<template>
  <div v-loading="assessmentLoading" class="assessment-transfer">
    <!-- 添加条件入口（仅可编辑时显示，用于新增关注/持有原因候选） -->
    <div v-if="editable" class="assessment-toolbar">
      <el-button size="small" type="primary" @click="openAddConditionDialog">添加条件</el-button>
    </div>
    <el-transfer
      v-model="metValues"
      :data="transferData"
      :titles="['符合', '不符合']"
      :button-texts="['', '']"
      :props="{ key: 'key', label: 'label' }"
      style="width: 100%;"
    >
      <!-- 自定义每项：显示字典标签；删除仅出现在「不符合」栏（右侧 = metValues） -->
      <template #default="{ option }">
        <span class="transfer-item-label">{{ conditionLabelMap[option.key] || option.label }}</span>
        <el-button
          v-if="editable && isUnmatchedPanel(option.key)"
          size="small"
          link
          type="danger"
          class="transfer-item-del"
          @click.stop="deleteCondition(option.key)"
        >删除</el-button>
      </template>
    </el-transfer>
  </div>

  <!-- 添加条件弹窗 -->
  <DictPickerDialog
    v-model="addConditionDialogVisible"
    dict-key="assessment_condition"
    title="选择评估条件"
    :multiple="true"
    @confirm="handleAddConditionConfirm"
  />
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getAssessmentConditions, saveAssessmentConditions } from '@/api/holding'
import { getDataDicts } from '@/api/dataDict'
import { DictPickerDialog } from '@/components/base'
import type { AssessmentConditionItem } from '@/types'

const props = withDefaults(defineProps<{
  /** 股票代码（必传） */
  stockCode: string
  /** 是否可编辑：true 显示「添加条件」与「不符合」栏删除；false 纯展示 */
  editable?: boolean
}>(), {
  editable: true,
})

const emit = defineEmits<{
  /** 保存评估成功后触发 */
  saved: []
  /** 条件符合/不符合列表变化时触发（含初始加载），供父组件计算评分 */
  change: [{ met: string[]; unmatched: string[] }]
}>()

/* ========== 评估条件（Transfer 穿梭框） ========== */

const assessmentLoading = ref(false)
const assessmentSaving = ref(false)

/** el-transfer 左侧"符合"栏已选中的 key 列表 */
const metValues = ref<string[]>([])
/** 所有已添加的条件（含符合和不符合），key 为 dictValue */
const allConditionKeys = ref<string[]>([])

/** Transfer 的全部可选数据项 */
const transferData = computed(() => {
  return allConditionKeys.value.map(key => ({
    key,
    label: conditionLabelMap[key] || key,
  }))
})

/** dictValue → dictLabel 映射 */
const conditionLabelMap = reactive<Record<string, string>>({})

/* ---------- 添加条件弹窗 ---------- */

const addConditionDialogVisible = ref(false)
const availableConditions = ref<any[]>([])

/** 添加条件弹窗确认回调：将选中条件添加到"符合"栏 */
function handleAddConditionConfirm(selectedDictValues: string | string[]) {
  const values = Array.isArray(selectedDictValues) ? selectedDictValues : [selectedDictValues]
  for (const dictValue of values) {
    if (!allConditionKeys.value.includes(dictValue)) {
      allConditionKeys.value.push(dictValue)
    }
    const item = availableConditions.value.find(c => c.dictValue === dictValue)
    if (item) {
      conditionLabelMap[dictValue] = item.dictLabel
    }
  }
}

/** 该项是否位于「不符合」栏（el-transfer 右侧面板，即 metValues 中的项）；仅该栏可删除 */
function isUnmatchedPanel(key: string): boolean {
  return metValues.value.includes(key)
}

/** 彻底移除某条条件（仅「不符合」栏可触发），从符合与全部候选中剔除 */
function deleteCondition(key: string) {
  allConditionKeys.value = allConditionKeys.value.filter(k => k !== key)
  metValues.value = metValues.value.filter(k => k !== key)
}

/* ---------- 保存 / 加载 ---------- */

/** 纯保存逻辑（不弹消息），供组件内部和父组件统一调用 */
async function doSaveAssessment(): Promise<void> {
  const conditions: AssessmentConditionItem[] = allConditionKeys.value.map(key => ({
    conditionValue: key,
    isMet: metValues.value.includes(key),
  }))
  await saveAssessmentConditions(props.stockCode, conditions)
}

/** 保存评估：将 Transfer 当前状态持久化（弹成功消息 + 发事件） */
async function handleSaveAssessment() {
  assessmentSaving.value = true
  try {
    await doSaveAssessment()
    ElMessage.success('评估条件保存成功')
    emit('saved')
  } catch {
    ElMessage.error('保存评估条件失败')
  } finally {
    assessmentSaving.value = false
  }
}

/** 打开「添加条件」弹窗（供模板点击 + 父组件调用） */
function openAddConditionDialog() {
  addConditionDialogVisible.value = true
}

/** 暴露方法：不弹窗的保存 + 打开添加条件弹窗 + 必填校验 */
defineExpose({
  saveAssessment: doSaveAssessment,
  openAddConditionDialog,
  /** 校验至少有一条评估条件；失败时提示并返回 false */
  validateAssessment: (): boolean => {
    if (allConditionKeys.value.length > 0) return true
    ElMessage.error('请至少添加一条股票评估条件')
    return false
  },
})

/** 加载评估条件：从后端回填 Transfer */
async function loadAssessmentConditions() {
  assessmentLoading.value = true
  try {
    const res = await getAssessmentConditions(props.stockCode)
    const { met, unmatched } = res.data

    // 重建映射
    allConditionKeys.value = []
    metValues.value = []

    for (const item of met) {
      allConditionKeys.value.push(item.conditionValue)
      metValues.value.push(item.conditionValue)
    }
    for (const item of unmatched) {
      if (!allConditionKeys.value.includes(item.conditionValue)) {
        allConditionKeys.value.push(item.conditionValue)
      }
    }

    // 如果没有本地标签映射，从数据字典加载
    await loadConditionLabels()
  } catch {
    // 无数据时静默处理
  } finally {
    assessmentLoading.value = false
  }
}

/** 从数据字典加载评估条件列表（用于弹窗选择） */
async function loadAvailableConditions() {
  try {
    const res = await getDataDicts('assessment_condition')
    availableConditions.value = res.data || []
  } catch {
    availableConditions.value = []
  }
}

/** 补全条件标签映射（从数据字典获取） */
async function loadConditionLabels() {
  // 优先从 availableConditions 构建映射
  if (availableConditions.value.length > 0) {
    for (const item of availableConditions.value) {
      if (!conditionLabelMap[item.dictValue]) {
        conditionLabelMap[item.dictValue] = item.dictLabel
      }
    }
  }

  // 仍有缺失的从数据字典重新拉取
  const missingKeys = allConditionKeys.value.filter(k => !conditionLabelMap[k])
  if (missingKeys.length === 0) return

  try {
    const res = await getDataDicts('assessment_condition')
    for (const item of (res.data || [])) {
      if (missingKeys.includes(item.dictValue)) {
        conditionLabelMap[item.dictValue] = item.dictLabel
      }
    }
  } catch { /* ignore */ }
}

onMounted(() => {
  loadAvailableConditions()
  loadAssessmentConditions()
})

/** 条件变化时通知父组件（含初始加载），供评分面板计算条件得分 */
watch(
  [metValues, allConditionKeys],
  () => {
    const met = metValues.value.filter(v => allConditionKeys.value.includes(v))
    const unmatched = allConditionKeys.value.filter(v => !metValues.value.includes(v))
    emit('change', { met, unmatched })
  },
  { deep: true, immediate: true }
)

/** 切换股票时重新加载 */
watch(() => props.stockCode, () => {
  metValues.value = []
  allConditionKeys.value = []
  loadAvailableConditions()
  loadAssessmentConditions()
})
</script>

<style scoped>
.assessment-transfer {
  padding: 10px 0;
}
.assessment-toolbar {
  margin-bottom: 8px;
}
.transfer-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}
.transfer-item-del {
  margin-left: 6px;
}
</style>
