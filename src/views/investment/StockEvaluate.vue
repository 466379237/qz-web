<!--
 * 股票测评页
 * 输入名称/代码 → 共用多 Agent AI → AiStockAssessmentPanel 展示 → DK/BOLL → 人工决定是否加入
-->
<template>
  <div class="stock-eval-page">
    <BaseCard title="股票测评" body-padding="8px 12px 12px">
      <p class="hint">输入股票名称或代码，获取与复盘一致的多角色 AI 评估；最终是否关注由您判断。</p>

      <div class="query-row">
        <el-input
          v-model="keyword"
          clearable
          placeholder="请输入股票名称或代码，如 贵州茅台 / 600519"
          style="max-width: 420px"
          @keyup.enter="handleAiQuery"
        />
        <el-button type="primary" :loading="aiQueryLoading" @click="handleAiQuery">开始测评</el-button>
        <el-button @click="goBack">返回列表</el-button>
      </div>

      <div v-if="aiQueryMeta" class="ai-meta">
        <span>模式：{{ aiQueryMeta.usedAiMode.modeName }}</span>
        <span>模型：{{ aiQueryMeta.usedAiModel.modelName }}</span>
      </div>

      <el-alert
        v-if="aiQueryError"
        type="error"
        :title="aiQueryError"
        show-icon
        :closable="false"
        class="ai-alert"
      />

      <template v-if="hasResult && parsed">
        <el-alert
          v-if="!parseOk"
          type="warning"
          :title="parseMessage || '结构化解析不完整，请核对原始回复'"
          show-icon
          :closable="false"
          class="ai-alert"
        />

        <AiStockAssessmentPanel
          title="AI 评估"
          :stock="parsed"
          :raw-json="aiQueryText"
        />

        <div class="indicator-block">
          <div class="section-title">个人指标（DK / BOLL）</div>
          <BaseForm
            :model="indicatorForm"
            :fields="indicatorFields"
            label-width="90px"
            :columns="1"
          />
          <!-- 股票评分面板：填写指标后实时展示综合评分，辅助「加入关注」判断 -->
          <StockScorePanel :model="indicatorForm" />
        </div>

        <div class="actions">
          <el-button type="primary" :loading="adding" :disabled="!canAdd" @click="handleAdd">
            加入关注
          </el-button>
          <el-button @click="goBack">不加入，返回</el-button>
        </div>
      </template>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentStockEvaluate' })

import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { BaseCard, BaseForm } from '@/components/base'
import { StockScorePanel } from '@/components/stock'
import AiStockAssessmentPanel from '@/components/AiStockAssessmentPanel.vue'
import { aiQueryStockEval, type StockEvalParsed } from '@/api/stockEval'
import { createWatchlist } from '@/api/watchlist'
import { useStockIndicator } from '@/composables/useStockIndicator'

const router = useRouter()
const route = useRoute()
const keyword = ref('')
const aiQueryLoading = ref(false)
const aiQueryText = ref('')
const aiQueryError = ref('')
const aiQueryMeta = ref<{
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
} | null>(null)
const evaluatedAt = ref('')
const adding = ref(false)
const parseOk = ref(false)
const parseMessage = ref('')
const parsed = ref<StockEvalParsed | null>(null)

const { form: indicatorForm, fields: indicatorFields, resetForm } = useStockIndicator()

const hasResult = computed(() => (!!parsed.value || !!aiQueryText.value) && !aiQueryError.value)

const canAdd = computed(() => {
  const code = String(parsed.value?.code || '').trim()
  const name = String(parsed.value?.name || '').trim()
  return !!(code && name)
})

function buildSummary(p: StockEvalParsed | null): string {
  if (!p) return ''
  const parts = [
    p.suggest ? `建议${p.suggest}` : '',
    p.volumeChange ? `成交${p.volumeChange}` : '',
    p.sectorLinked ? `板块联动${p.sectorLinked}` : '',
    p.priceStabilized ? `企稳${p.priceStabilized}` : '',
    p.assessment || p.summary,
    p.advice || p.reason,
  ].filter(Boolean)
  return parts.join('；')
}

async function handleAiQuery() {
  const kw = keyword.value.trim()
  if (!kw) {
    ElMessage.warning('请输入股票名称或代码')
    return
  }
  aiQueryLoading.value = true
  aiQueryError.value = ''
  aiQueryText.value = ''
  aiQueryMeta.value = null
  parsed.value = null
  parseOk.value = false
  parseMessage.value = ''
  resetForm()
  try {
    const res = await aiQueryStockEval({ keyword: kw })
    const data = res.data
    aiQueryMeta.value = {
      usedAiMode: data.usedAiMode,
      usedAiModel: data.usedAiModel,
    }
    const result = data.result
    const run = result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      aiQueryError.value = run.errorMessage || 'AI 调用失败'
      return
    }
    // aiRaw 优先保存 bundle（AI 输出 + 行情/股东户数/融资融券权威覆盖），
    // 保证关注详情抽屉能展示权威快照字段；bundle 缺失时回退 AI 原文
    aiQueryText.value = (data.bundle?.stocks?.length ? JSON.stringify(data.bundle, null, 2) : '')
      || result?.responseLog
      || (result?.parseResult ? JSON.stringify(result.parseResult, null, 2) : '')
    parsed.value = data.parsed || null
    parseOk.value = !!data.parseOk
    parseMessage.value = data.parseMessage || ''
    if (!parsed.value && !aiQueryText.value) {
      aiQueryError.value = '（无返回内容）'
      return
    }
    evaluatedAt.value = new Date().toISOString()
  } catch (e: any) {
    aiQueryError.value = e?.response?.data?.message || e?.message || '测评失败'
  } finally {
    aiQueryLoading.value = false
  }
}

async function handleAdd() {
  const p = parsed.value
  const stockCode = String(p?.code || '').trim()
  const stockName = String(p?.name || '').trim()
  if (!stockCode || !stockName) {
    ElMessage.warning('未能解析股票代码/名称，请重新测评后再加入')
    return
  }
  if (!indicatorForm.dkStatus || !indicatorForm.bollStatus) {
    ElMessage.warning('请先选择 DK 状态与 BOLL 指标')
    return
  }

  adding.value = true
  try {
    const res = await createWatchlist({
      stockCode,
      stockName,
      source: 'MANUAL',
      dkStatus: indicatorForm.dkStatus,
      bollStatus: indicatorForm.bollStatus,
      aiSummary: buildSummary(p),
      aiRaw: aiQueryText.value || JSON.stringify(p),
      evaluatedAt: evaluatedAt.value || new Date().toISOString(),
      note: p?.suggest ? `AI建议：${p.suggest}` : undefined,
    })
    if (res.code !== 0) {
      ElMessage.error(res.message || '加入关注失败')
      return
    }
    ElMessage.success('已加入关注列表')
    router.push({ name: 'InvestmentStocks' })
  } catch {
    /* 拦截器已提示 */
  } finally {
    adding.value = false
  }
}

function goBack() {
  router.push({ name: 'InvestmentStocks' })
}

onMounted(() => {
  const kw = String(route.query.keyword || '').trim()
  if (!kw) return
  keyword.value = kw
  void handleAiQuery()
})
</script>

<style scoped>
.hint {
  margin: 0 0 8px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
}

.query-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-bottom: 8px;
}

.ai-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.ai-alert {
  margin-bottom: 8px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}

.indicator-block {
  margin: 10px 0;
  max-width: 640px;
}

.actions {
  display: flex;
  gap: 6px;
}
</style>
