<!--
 * StockAssessment 股票评估可复用组件
 * 封装 el-transfer 穿梭框 + 条件管理，支持加载/保存评估条件
 * 依赖 AddConditionDialog 子组件
-->
<template>
  <BaseCard title="股票评估" class="info-card">
    <template #header>
      <el-button size="small" type="primary" @click="addConditionDialogVisible = true">
        添加条件
      </el-button>
    </template>
    <div v-loading="assessmentLoading" class="assessment-transfer">
      <el-transfer
        v-model="metValues"
        :data="transferData"
        :titles="['符合', '不符合']"
        :button-texts="['', '']"
        :props="{ key: 'key', label: 'label' }"
        style="width: 100%;"
      />
    </div>

    <!-- 回跌率曲线图 -->
    <div v-if="drawdownChartOption" class="drawdown-chart">
      <el-divider />
      <h4 style="margin: 0 0 8px; font-size: 13px; color: var(--text-secondary);">回跌率趋势</h4>
      <VChart :option="drawdownChartOption" autoresize style="height: 200px;" />
    </div>

    <!-- 添加条件弹窗 -->
    <DictPickerDialog
      v-model="addConditionDialogVisible"
      dict-key="assessment_condition"
      title="选择评估条件"
      :multiple="true"
      @confirm="handleAddConditionConfirm"
    />
  </BaseCard>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getAssessmentConditions, saveAssessmentConditions } from '@/api/holding'
import { getDataDicts } from '@/api/dataDict'
import { BaseCard, DictPickerDialog } from '@/components/base'
import { formatMoney } from '@/utils/format'
import type { AssessmentConditionItem, HoldingSnapshot } from '@/types'
import VChart from 'vue-echarts'
import 'echarts'

const props = defineProps<{
  /** 股票代码（必传） */
  stockCode: string
  /** 快照历史数据（含 currentDrawdown），传入时在卡片底部展示回跌率曲线 */
  snapshotHistory?: HoldingSnapshot[]
}>()

const emit = defineEmits<{
  /** 保存评估成功后触发 */
  saved: []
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

/** 暴露不弹窗的保存方法，供父组件统一保存时调用 */
defineExpose({ saveAssessment: doSaveAssessment })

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

/** 回跌率曲线图 option */
const drawdownChartOption = computed(() => {
  const snapshots = props.snapshotHistory
  if (!snapshots || snapshots.length < 2) return null

  // 按日期升序排列
  const sorted = [...snapshots]
    .filter(s => s.currentDrawdown != null)
    .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate))

  if (sorted.length < 2) return null

  // 计算最高利润（从快照中取 unrealizedPnl 最大值）及对应的日期
  const maxPnl = Math.max(...sorted.map(s => s.unrealizedPnl ?? 0))
  const maxPnlSnapshot = sorted.find(s => (s.unrealizedPnl ?? 0) === maxPnl)
  const maxPnlDate = maxPnlSnapshot?.snapshotDate ?? ''

  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params: any[]) => {
        if (!params || params.length === 0) return ''
        const param = params[0]
        const index = param.dataIndex
        const snap = sorted[index]
        if (!snap) return ''
        return [
          `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${snap.snapshotDate}</div>`,
          `<div>回跌率：<b style="color:#f56c6c">${param.value}%</b></div>`,
          `<div>目前利润：<b style="color:${(snap.unrealizedPnl ?? 0) >= 0 ? '#67c23a' : '#f56c6c'}">${formatMoney(snap.unrealizedPnl ?? 0)}</b></div>`,
          `<div>最高利润：<b style="color:#e6a23c">${formatMoney(maxPnl)}</b></div>`,
          `<div>最高盈利日：<b style="color:#e6a23c">${maxPnlDate}</b></div>`,
          `<div>目前价格：<b>${formatMoney(snap.latestPrice ?? 0)}</b></div>`,
        ].join('')
      },
    },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category',
      data: sorted.map(s => s.snapshotDate.slice(5)), // MM-DD
      axisLabel: { rotate: 45, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLabel: { formatter: '{value}%' },
    },
    series: [{
      data: sorted.map(s => -Math.abs(s.currentDrawdown!)),
      type: 'line',
      smooth: true,
      lineStyle: { color: '#f56c6c', width: 2 },
      itemStyle: { color: '#f56c6c' },
      areaStyle: {
        color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: 'rgba(245,108,108,0.3)' }, { offset: 1, color: 'rgba(245,108,108,0.02)' }] }
      },
    }],
  }
})

onMounted(() => {
  loadAvailableConditions()
  loadAssessmentConditions()
})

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
</style>
