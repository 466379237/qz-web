<!--
 * StrategyTestDialog 战法测试弹窗
 * 单测：一个战法 + 模版保存/复用；对比：多个战法共享同一股票/区间/金额
 * 结果重点：盈利、最大回撤、最大亏损；内置战法默认方向信号，自建战法可选指标/条件单规则
-->
<template>
  <el-dialog v-model="visible" :title="dialogTitle" width="920px" destroy-on-close @closed="stopElapsed">
    <el-form label-width="84px" size="small" class="strategy-test__form">
      <el-form-item label="股票">
        <el-input v-model="form.stockCode" maxlength="6" style="width: 120px" placeholder="6 位代码" />
        <el-button link type="primary" @click="lookupStockName">补全名称</el-button>
        <span class="strategy-test__stock-name">{{ form.stockName || '-' }}</span>
      </el-form-item>
      <el-form-item label="时间区间">
        <el-date-picker
          v-model="form.dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 320px"
        />
      </el-form-item>
      <el-form-item label="金额">
        <el-input-number v-model="form.initialCash" :min="1000" :step="10000" controls-position="right" style="width: 140px" />
        <span class="strategy-test__unit">总资金</span>
        <template v-if="!isCompare">
          <el-input-number v-model="form.orderAmount" :min="100" :step="1000" controls-position="right" style="width: 140px" />
          <span class="strategy-test__unit">单笔金额</span>
        </template>
      </el-form-item>
      <el-form-item v-if="!isCompare" label="测试规则">
        <el-select v-model="ruleTypeRef" style="width: 170px">
          <el-option v-for="o in availableRules" :key="o.value" :label="o.label" :value="o.value" />
        </el-select>
        <template v-for="p in paramDefs" :key="p.key">
          <span class="strategy-test__unit">{{ p.label }}</span>
          <el-input-number
            v-model="ruleParams[p.key]"
            :min="p.min"
            :max="p.max"
            :step="p.step || 1"
            controls-position="right"
            style="width: 110px"
          />
        </template>
      </el-form-item>
      <el-form-item v-if="!isCompare" label="测试模版">
        <el-select v-model="selectedTemplateIdRef" clearable placeholder="选择已保存模版" style="width: 220px" @change="selectTemplate">
          <el-option v-for="t in templatesRef" :key="t.id" :label="t.name" :value="t.id" />
        </el-select>
        <el-button link type="primary" @click="saveTemplate">保存模版</el-button>
        <el-button link type="danger" :disabled="!selectedTemplateIdRef" @click="removeTemplate">删除模版</el-button>
      </el-form-item>
    </el-form>
    <div v-if="loadingRef || runningRef" class="strategy-test__loading">
      正在{{ isCompare ? `对比 ${props.strategies.length} 个战法` : '测试' }}…已用时 {{ elapsedRef }} 秒
    </div>
    <StrategyTestProgress v-if="isCompare && progressRef.length" :items="progressRef" :elapsed="elapsedRef" />
    <StrategyTestResultPanel :result="resultRef" :compare="compareRef" :elapsed="elapsedRef" />
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="isCompare && runningRef" type="danger" plain @click="abortCompare">中止</el-button>
      <el-button v-else type="primary" :loading="loadingRef" @click="handleRun">
        {{ isCompare ? '开始对比' : '开始测试' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type {
  StrategyItem,
  StrategyTestResult,
  StrategyTestRuleType,
  StrategyTestTemplate,
} from '@/types/strategy'
import {
  createStrategyTestTemplate,
  deleteStrategyTestTemplate,
  getStrategyTestTemplates,
  runStrategyTest,
} from '@/api/strategy'
import { lookupStock } from '@/api/stockPool'
import {
  isBuiltinStrategyKey,
  STRATEGY_TEST_RULE_OPTIONS,
  STRATEGY_TEST_RULE_PARAM_DEFS,
  type StrategyTestRuleParamDef,
} from '@/constants/strategy'
import StrategyTestResultPanel from './StrategyTestResultPanel.vue'
import StrategyTestProgress from './StrategyTestProgress.vue'
import { useStrategyTestCompare } from '@/composables/useStrategyTestCompare'

const props = withDefaults(defineProps<{
  modelValue: boolean
  mode?: 'single' | 'compare'
  strategies?: StrategyItem[]
}>(), {
  mode: 'single',
  strategies: () => [],
})
const emit = defineEmits<{ 'update:modelValue': [v: boolean] }>()
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit('update:modelValue', v) })
const isCompare = computed(() => props.mode === 'compare' && props.strategies.length > 1)
const dialogTitle = computed(() => (isCompare.value
  ? `战法批量对比（${props.strategies.length} 个）`
  : `战法测试：${props.strategies[0]?.strategyName || ''}`))
const availableRules = computed(() => {
  const hasCustom = props.strategies.some((s) => !isBuiltinStrategyKey(s.strategyKey))
  return STRATEGY_TEST_RULE_OPTIONS.filter((o) => !(hasCustom && o.value === 'direction_follow'))
})
const defaultRule = computed<StrategyTestRuleType>(() => {
  const first = props.strategies[0]
  return first && isBuiltinStrategyKey(first.strategyKey) ? 'direction_follow' : 'ma_cross'
})
const loadingRef = ref(false)
const templatesRef = ref<StrategyTestTemplate[]>([])
const selectedTemplateIdRef = ref<number | null>(null)
const resultRef = ref<StrategyTestResult | null>(null)
const elapsedRef = ref(0)
const ruleTypeRef = ref<StrategyTestRuleType>('direction_follow')
const {
  progressRef,
  compareRef,
  runningRef,
  run: runCompareStream,
  abort: abortCompare,
  reset: resetCompare,
} = useStrategyTestCompare()
const ruleParams = reactive<Record<string, number>>({})
const form = reactive({
  stockCode: '000063',
  stockName: '中兴通讯',
  dateRange: ['2025-01-01', '2026-12-04'],
  initialCash: 100000,
  orderAmount: 20000,
})
let timer: ReturnType<typeof setInterval> | null = null
const paramDefs = computed<StrategyTestRuleParamDef[]>(() => STRATEGY_TEST_RULE_PARAM_DEFS[ruleTypeRef.value] || [])
function applyRuleDefaults() {
  Object.keys(ruleParams).forEach((k) => delete ruleParams[k])
  for (const p of STRATEGY_TEST_RULE_PARAM_DEFS[ruleTypeRef.value] || []) ruleParams[p.key] = p.default
}
function startElapsed() {
  stopElapsed()
  elapsedRef.value = 0
  timer = setInterval(() => { elapsedRef.value += 1 }, 1000)
}
function stopElapsed() {
  if (timer) { clearInterval(timer); timer = null }
}
async function loadTemplates() {
  const strategyId = props.strategies[0]?.id
  if (!strategyId || isCompare.value) return
  try {
    const res = await getStrategyTestTemplates(strategyId)
    templatesRef.value = res.data || []
    const preferred = templatesRef.value.find((t) => t.isDefault) || templatesRef.value[0]
    if (preferred) {
      selectedTemplateIdRef.value = preferred.id
      selectTemplate(preferred.id)
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '加载测试模版失败')
  }
}

function selectTemplate(id: number | string | null) {
  const t = templatesRef.value.find((x) => x.id === Number(id))
  if (!t) return
  selectedTemplateIdRef.value = t.id
  form.stockCode = t.stockCode
  form.stockName = t.stockName
  form.dateRange = [t.start, t.end]
  form.initialCash = t.initialCash
  form.orderAmount = t.orderAmount
  if (t.ruleType) ruleTypeRef.value = t.ruleType
  applyRuleDefaults()
  Object.assign(ruleParams, t.ruleParams || {})
}
async function lookupStockName() {
  if (!/^\d{6}$/.test(form.stockCode)) { ElMessage.warning('请输入 6 位股票代码'); return }
  try {
    const res = await lookupStock(form.stockCode)
    const match = res.data?.matches?.[0]
    if (match?.name && !match.name.includes('?')) form.stockName = match.name
    else if (!form.stockName) ElMessage.warning('未查到该股票')
  } catch (e: any) {
    ElMessage.error(e?.message || '查询股票失败')
  }
}

function buildTemplate() {
  const [start, end] = form.dateRange || []
  if (!/^\d{6}$/.test(form.stockCode) || !start || !end) {
    throw new Error('请填写 6 位股票代码与完整时间区间')
  }
  return {
    stockCode: form.stockCode,
    stockName: form.stockName,
    start,
    end,
    initialCash: form.initialCash,
    orderAmount: isCompare.value ? form.initialCash : form.orderAmount,
  }
}
async function saveTemplate() {
  const strategyId = props.strategies[0]?.id
  if (!strategyId) return
  try {
    const template = buildTemplate()
    const { value } = await ElMessageBox.prompt('模版名称', '保存测试模版', {
      inputValue: `${props.strategies[0]?.strategyName || '战法'}-${form.stockCode}`,
      confirmButtonText: '保存',
      cancelButtonText: '取消',
    })
    const res = await createStrategyTestTemplate(strategyId, {
      name: value,
      ...template,
      ruleType: ruleTypeRef.value,
      ruleParams: { ...ruleParams },
      isDefault: templatesRef.value.length === 0,
    })
    ElMessage.success('模版已保存')
    await loadTemplates()
    selectedTemplateIdRef.value = res.data.id
  } catch (e: any) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e?.message || '保存模版失败')
  }
}

async function removeTemplate() {
  const strategyId = props.strategies[0]?.id
  if (!strategyId || !selectedTemplateIdRef.value) return
  try {
    await ElMessageBox.confirm('确定删除该测试模版吗？', '删除确认', { type: 'warning' })
    await deleteStrategyTestTemplate(strategyId, selectedTemplateIdRef.value)
    ElMessage.success('模版已删除')
    selectedTemplateIdRef.value = null
    await loadTemplates()
  } catch (e: any) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e?.message || '删除模版失败')
  }
}

async function handleRun() {
  resultRef.value = null
  loadingRef.value = true
  startElapsed()
  try {
    const template = buildTemplate()
    if (isCompare.value) {
      if (props.strategies.length < 2) throw new Error('请至少选择 2 个战法')
      // 计算由后端代码完成；这里只消费 SSE 进度与结果
      await runCompareStream(props.strategies, { ...template, orderAmount: form.initialCash })
    } else {
      const strategyId = props.strategies[0]?.id
      if (!strategyId) throw new Error('未选择战法')
      const res = await runStrategyTest(strategyId, {
        templateId: selectedTemplateIdRef.value || undefined,
        template,
        ruleType: ruleTypeRef.value,
        ruleParams: { ...ruleParams },
      })
      resultRef.value = res.data
    }
  } catch (e: any) {
    if (e?.name === 'AbortError') ElMessage.info('已中止')
    else ElMessage.error(e?.message || '测试失败')
  } finally {
    loadingRef.value = false
    stopElapsed()
  }
}

watch(ruleTypeRef, () => applyRuleDefaults())
watch(() => props.modelValue, (v) => {
  if (!v) return
  resultRef.value = null
  resetCompare()
  selectedTemplateIdRef.value = null
  templatesRef.value = []
  ruleTypeRef.value = defaultRule.value
  applyRuleDefaults()
  loadTemplates()
})
onUnmounted(() => {
  abortCompare()
  stopElapsed()
})
</script>

<style scoped>
.strategy-test__stock-name { margin-left: 8px; color: var(--el-text-color-secondary); }
.strategy-test__unit { margin: 0 8px; color: var(--el-text-color-secondary); }
.strategy-test__loading { margin: 8px 0; color: var(--el-color-primary); font-size: 13px; }
</style>
