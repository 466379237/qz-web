<!--
 * 股票测评页
 * 复用通用 AiStockAnalyzer（输入代码/名称 → 统一测评接口 AI 分析 → AiStockAssessmentPanel 展示）
 * 页面只保留「加入关注 / 返回」等测评特有动作，分析交互与个人复盘「AI 复盘」卡片保持一致
-->
<template>
  <div class="stock-eval-page">
    <BaseCard title="股票测评" body-padding="8px 12px 12px">
      <p class="hint">输入股票名称或代码，获取与复盘一致的多角色 AI 评估；最终是否关注由您判断。</p>

      <AiStockAnalyzer
        ref="analyzerRef"
        @result="handleAnalyzeResult"
        @error="handleAnalyzeError"
      />

      <div v-if="hasResult" class="actions">
        <el-button type="primary" :loading="adding" :disabled="!canAdd" @click="handleAdd">
          加入关注
        </el-button>
        <el-button @click="goBack">不加入，返回</el-button>
      </div>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentStockEvaluate' })

import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { BaseCard } from '@/components/base'
import AiStockAnalyzer from '@/components/AiStockAnalyzer.vue'
import type { StockEvalParsed } from '@/api/stockEval'
import { createWatchlist } from '@/api/watchlist'

const router = useRouter()
const route = useRoute()

/** 通用分析组件实例：路由携带 keyword 时编程触发分析 */
const analyzerRef = ref<InstanceType<typeof AiStockAnalyzer>>()
const aiQueryText = ref('')
const aiQueryMeta = ref<{
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
} | null>(null)
const evaluatedAt = ref('')
const adding = ref(false)
const parsed = ref<StockEvalParsed | null>(null)

const hasResult = computed(() => !!parsed.value)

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

/**
 * 通用组件分析完成：保存结构化结果与 AI 原文，供「加入关注」写入关注列表
 * @param payload 组件 emit 的 result（含 parsed / raw / meta）
 */
function handleAnalyzeResult(payload: {
  parsed: StockEvalParsed | null
  raw: string
  meta: { usedAiMode: { id: number; modeName: string }; usedAiModel: { id: number; modelName: string } } | null
  keyword: string
}) {
  parsed.value = payload.parsed
  aiQueryText.value = payload.raw
  aiQueryMeta.value = payload.meta
  if (payload.parsed) {
    evaluatedAt.value = new Date().toISOString()
  }
}

/** 通用组件分析失败：清空页面侧结果，避免与旧结果混淆（错误提示由组件内部展示） */
function handleAnalyzeError() {
  parsed.value = null
  aiQueryText.value = ''
  aiQueryMeta.value = null
}

async function handleAdd() {
  const p = parsed.value
  const stockCode = String(p?.code || '').trim()
  const stockName = String(p?.name || '').trim()
  if (!stockCode || !stockName) {
    ElMessage.warning('未能解析股票代码/名称，请重新测评后再加入')
    return
  }

  adding.value = true
  try {
    const res = await createWatchlist({
      stockCode,
      stockName,
      source: 'MANUAL',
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
  // 路由携带 keyword 直达：复用组件 query 方法自动分析（如关注列表页跳转测评）
  const kw = String(route.query.keyword || '').trim()
  if (!kw) return
  analyzerRef.value?.query(kw)
})
</script>

<style scoped>
.hint {
  margin: 0 0 8px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
}

.actions {
  display: flex;
  gap: 6px;
  margin-top: 8px;
}
</style>
