<!--
 * 通用 AI 股票分析组件
 * 输入股票代码/名称 → 触发事件后统一调用测评接口 aiQueryStockEval → AiStockAssessmentPanel 展示
 * 供股票测评页、个人复盘「AI 复盘」卡片等复用，一处修改处处同步
-->
<template>
  <div class="ai-stock-analyzer">
    <!-- 查询输入区：回车或按钮均可触发统一 AI 分析 -->
    <div class="ai-stock-analyzer__query-row">
      <el-input
        v-model="keywordRef"
        clearable
        :placeholder="placeholder"
        class="ai-stock-analyzer__input"
        @keyup.enter="handleQuery"
      />
      <el-button type="primary" :loading="loadingRef || props.loading" @click="handleQuery">
        {{ hasResultRef ? '重新 AI 分析' : 'AI 分析' }}
      </el-button>
    </div>

    <!-- 使用的 智能体 / 模型信息 -->
    <div v-if="metaRef" class="ai-stock-analyzer__meta">
      <span>模式：{{ metaRef.usedAiMode.modeName }}</span>
      <span>模型：{{ metaRef.usedAiModel.modelName }}</span>
    </div>

    <!-- 分析失败提示 -->
    <el-alert
      v-if="errorRef"
      type="error"
      :title="errorRef"
      show-icon
      :closable="false"
      class="ai-stock-analyzer__alert"
    />

    <!-- 解析不完整警告：仅「本次查询」结果解析不完整时才提示（预置已有结果展示不提示，
         否则查看已保存评估会无条件误报；后端真实解析失败会返回具体 parseMessage） -->
    <el-alert
      v-if="queriedRef && !parseOkRef && !errorRef && (displayParsed || textRef)"
      type="warning"
      :title="parseMessageRef || '结构化解析不完整，请核对原始回复'"
      show-icon
      :closable="false"
      class="ai-stock-analyzer__alert"
    />

    <!-- 结果展示：优先展示本次查询结果，无查询结果时回退展示预置的已有结果（免重复查询） -->
    <AiStockAssessmentPanel
      v-if="displayParsed"
      :title="panelTitle"
      :stock="displayParsed"
      :raw-json="textRef"
      :hover-zoom="hoverZoom"
      :tech-pattern="techPattern"
    />
    <el-empty
      v-else
      description="输入股票名称或代码，点击「AI 分析」获取多角色 AI 评估"
      :image-size="60"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import { aiQueryStockEval, type StockEvalParsed } from '@/api/stockEval'

defineOptions({ name: 'AiStockAnalyzer' })

const props = withDefaults(defineProps<{
  /** 初始预填关键字（股票名称/代码） */
  initialKeyword?: string
  /** 初始已有评估结果：有值时直接展示，避免进入页面重复查询 */
  initialStock?: StockEvalParsed | null
  /** 输入框占位文案 */
  placeholder?: string
  /** 挂载后是否自动触发一次分析（供测评页 ?keyword= 场景） */
  autoQuery?: boolean
  /** 展示面板标题：默认空（不显示内层标题，避免与使用方卡片标题重复） */
  panelTitle?: string
  /** 外部追加的加载态（如个人复盘页保存结果中），叠加到「AI 分析」按钮上 */
  loading?: boolean
  /** 长文本是否支持鼠标悬浮放大（仅 AI 复盘等长文场景开启，默认关闭） */
  hoverZoom?: boolean
  /** 主力行为（洗盘/破位）判断：个人复盘按当前股票传入，其他页面不传 */
  techPattern?: Record<string, any> | null
}>(), {
  initialKeyword: '',
  initialStock: null,
  placeholder: '请输入股票名称或代码，如 贵州茅台 / 600519',
  autoQuery: false,
  panelTitle: '',
  loading: false,
  hoverZoom: false,
  techPattern: null,
})

const emit = defineEmits<{
  (e: 'result', payload: { parsed: StockEvalParsed | null; raw: string; meta: { usedAiMode: { id: number; modeName: string }; usedAiModel: { id: number; modelName: string } } | null; keyword: string }): void
  (e: 'error', message: string): void
}>()

const keywordRef = ref<string>(props.initialKeyword)
const loadingRef = ref(false)
const errorRef = ref('')
const textRef = ref('')
const parsedRef = ref<StockEvalParsed | null>(null)
const metaRef = ref<{ usedAiMode: { id: number; modeName: string }; usedAiModel: { id: number; modelName: string } } | null>(null)
const parseOkRef = ref(false)
const parseMessageRef = ref('')
/** 本次是否查询过（区分「本次查询结果」与「预置已有结果」，避免预置展示误报解析不完整） */
const queriedRef = ref(false)

/** 已有结果（本次查询或预置已有评估），用于按钮文案（避免按钮文案闪现「AI 分析」） */
const hasResultRef = computed(() => !!(parsedRef.value || textRef.value || props.initialStock) && !errorRef.value)

/** 展示结构：优先本次查询结果，其次预置已有结果 */
const displayParsed = computed<StockEvalParsed | null>(() => parsedRef.value || props.initialStock || null)

/**
 * 触发统一 AI 分析：调用测评接口 aiQueryStockEval（只读查询，超时放宽）
 * 成功后向外 emit result，由使用方决定后续动作（如个人复盘页保存到复盘记录）
 */
async function handleQuery() {
  const kw = keywordRef.value.trim()
  if (!kw) {
    ElMessage.warning('请输入股票名称或代码')
    return
  }
  if (loadingRef.value) return
  loadingRef.value = true
  errorRef.value = ''
  textRef.value = ''
  parsedRef.value = null
  metaRef.value = null
  parseOkRef.value = false
  parseMessageRef.value = ''
  queriedRef.value = false
  try {
    const res = await aiQueryStockEval({ keyword: kw })
    const data = res.data
    metaRef.value = {
      usedAiMode: data.usedAiMode,
      usedAiModel: data.usedAiModel,
    }
    const result = data.result
    const run = result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      const msg = run.errorMessage || 'AI 调用失败'
      errorRef.value = msg
      emit('error', msg)
      return
    }
    // aiRaw 优先保存 bundle（AI 输出 + 行情/股东户数/融资融券权威覆盖），
    // 保证后续能展示权威快照字段；bundle 缺失时回退 AI 原文
    textRef.value = (data.bundle?.stocks?.length ? JSON.stringify(data.bundle, null, 2) : '')
      || result?.responseLog
      || (result?.parseResult ? JSON.stringify(result.parseResult, null, 2) : '')
    parsedRef.value = data.parsed || null
    parseOkRef.value = !!data.parseOk
    parseMessageRef.value = data.parseMessage || ''
    // 已拿到本次查询响应：解析是否完整由 parseOk 决定，据此决定是否展示解析不完整警告
    queriedRef.value = true
    if (!parsedRef.value && !textRef.value) {
      errorRef.value = '（无返回内容）'
      emit('error', errorRef.value)
      return
    }
    emit('result', { parsed: parsedRef.value, raw: textRef.value, meta: metaRef.value, keyword: kw })
  } catch (e: any) {
    const msg = e?.response?.data?.message || e?.message || 'AI 分析失败'
    errorRef.value = msg
    emit('error', msg)
  } finally {
    loadingRef.value = false
  }
}

/** 对外暴露 query 方法：使用方可编程触发（如测评页挂载后自动分析） */
function query(keyword?: string) {
  if (typeof keyword === 'string' && keyword.trim()) {
    keywordRef.value = keyword.trim()
  }
  void handleQuery()
}

defineExpose({ query })

/**
 * 目标股票变化（如个人复盘页切换股票 tab）：同步输入框为新的代码/名称，
 * 并清空上一只股票的本次查询残留，使结果面板回退展示新股票预置评估（initialStock），
 * 避免跨股票残留上一只股票的分析结果
 */
watch(() => props.initialKeyword, (keyword) => {
  keywordRef.value = keyword || ''
  parsedRef.value = null
  textRef.value = ''
  metaRef.value = null
  errorRef.value = ''
  parseOkRef.value = false
  parseMessageRef.value = ''
  // 切换目标：回到「预置结果展示」态，不展示上一次查询的解析警告
  queriedRef.value = false
})

onMounted(() => {
  // 自动分析：仅在提供了初始关键字且为首次挂载时触发（测评页 ?keyword= 直达场景）
  if (props.autoQuery && keywordRef.value.trim()) {
    void handleQuery()
  }
})
</script>

<style scoped>
/* BEM 命名：ai-stock-analyzer__element */
.ai-stock-analyzer__query-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-bottom: 8px;
}

.ai-stock-analyzer__input {
  max-width: 420px;
}

.ai-stock-analyzer__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.ai-stock-analyzer__alert {
  margin-bottom: 8px;
}
</style>
