<!--
 * 周期复盘报告详情页（周复盘 / 月复盘）
 * 从首页复盘卡片「查看完整复盘」跳转进入（query.period 初始化周期），展示融合六区块报告
 * 数据加载/生成逻辑与首页卡片一致（getLatestWeeklyAnalysis / weeklyAnalysisHotspots，按 period 切换）
 * 本页独立拉取数据（noCache），不复用首页内存状态；周期选择落 localStorage 记忆
-->
<template>
  <div class="weekly-detail-page">
    <!-- 顶部操作栏 -->
    <div class="page-header">
      <el-button :icon="ArrowLeft" @click="goBack">返回</el-button>
      <h2 class="page-title">{{ pageTitle }}</h2>
      <el-radio-group v-model="periodRef" size="small" class="period-switch">
        <el-radio-button value="week">周复盘</el-radio-button>
        <el-radio-button value="month">月复盘</el-radio-button>
      </el-radio-group>
      <el-button type="primary" :loading="weeklyLoading" @click="handleWeeklyAnalysis">
        {{ generateText }}
      </el-button>
    </div>

    <BaseCard body-padding="10px">
      <el-alert
        v-if="weeklyError"
        type="error"
        :title="weeklyError"
        show-icon
        :closable="false"
        class="weekly-alert"
      />

      <!-- 数据时间常显：有报告即展示 数据时间 / 生成时间 / 来源 -->
      <div v-if="weeklyMeta && hasReport" class="weekly-meta">
        <span v-if="weeklyMeta.usedAiMode">模式：{{ weeklyMeta.usedAiMode.modeName }}</span>
        <span v-if="weeklyMeta.usedAiModel">模型：{{ weeklyMeta.usedAiModel.modelName }}</span>
        <span v-if="weeklyMeta.dataFetchedAt" class="weekly-meta__time">
          数据时间：{{ weeklyMeta.dataFetchedAt }}
          <template v-if="weeklyMeta.dataSource === 'stale_snapshot'">（降级快照）</template>
        </span>
        <span v-if="weeklyMeta.generatedAt" class="weekly-meta__time">
          生成时间：{{ formatGenTime(weeklyMeta.generatedAt) }} · {{ weeklyMeta.source === 'MANUAL' ? '手动' : '定时' }}
        </span>
      </div>

      <!-- 完整报告（融合六区块） -->
      <div v-if="weeklyReportJson" class="weekly-report-wrap">
        <WeeklyAnalysisReport :report="weeklyReportJson" />
      </div>
      <!-- JSON 解析失败时降级展示原文 -->
      <template v-else-if="weeklyReportRaw">
        <el-alert
          type="warning"
          title="AI 未按约定输出固定 JSON，以下为原始返回内容"
          show-icon
          :closable="false"
          class="weekly-alert"
        />
        <pre class="weekly-raw">{{ weeklyReportRaw }}</pre>
      </template>
      <el-empty
        v-else-if="!weeklyLoading && !initialLoading && !weeklyError"
        :description="emptyDesc"
        :image-size="80"
      />
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WeeklyAnalysisDetail' })

import { ref, computed, watch, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { BaseCard } from '@/components/base'
import {
  weeklyAnalysisHotspots,
  getLatestWeeklyAnalysis,
  type ReviewPeriod,
  type WeeklyAnalysisReportData,
} from '@/api/hotspot'
import WeeklyAnalysisReport from '@/views/investment/WeeklyAnalysisReport.vue'

const router = useRouter()
const route = useRoute()

/** localStorage 记忆键：与首页卡片跳转 query 共同决定初始周期 */
const REVIEW_PERIOD_KEY = 'review-period'

/** 初始周期：URL query 优先（首页卡片携带），其次本地记忆，默认周复盘 */
function resolveInitialPeriod(): ReviewPeriod {
  const q = route.query.period
  if (q === 'week' || q === 'month') return q
  try {
    return localStorage.getItem(REVIEW_PERIOD_KEY) === 'month' ? 'month' : 'week'
  } catch {
    return 'week'
  }
}

const periodRef = ref<ReviewPeriod>(resolveInitialPeriod())

/** 周期文案：周分析/月分析，标题与按钮随周期自适应 */
const periodName = computed(() => (periodRef.value === 'month' ? '月分析' : '周分析'))
const pageTitle = computed(() => `${periodName.value}报告`)
const generateText = computed(() => `生成${periodName.value}报告`)
const emptyDesc = computed(() =>
  periodRef.value === 'month'
    ? `暂无月复盘报告，点击「${generateText.value}」立即获取`
    : `每交易日 10:00 自动生成，或点击「${generateText.value}」立即获取`,
)

/** 持久化周期选择（隐私模式写入失败静默，不影响主流程） */
function persistPeriod(p: ReviewPeriod) {
  try {
    localStorage.setItem(REVIEW_PERIOD_KEY, p)
  } catch {
    /* ignore */
  }
}

/** 切换周期：记忆 + 同步 URL query（刷新/分享不丢周期）+ 重新拉取对应周期报告 */
watch(periodRef, (p) => {
  persistPeriod(p)
  router.replace({ query: { ...route.query, period: p } })
  loadLatestWeeklyAnalysis()
})

/** 周分析报告生成状态 */
const weeklyLoading = ref(false)
/** 首次加载最近报告的进行中状态（避免空态闪烁） */
const initialLoading = ref(true)
const weeklyError = ref('')
const weeklyReportJson = ref<WeeklyAnalysisReportData | null>(null)
const weeklyReportRaw = ref('')
const weeklyMeta = ref<{
  dataFetchedAt?: string | null
  /** live=实时拉取；stale_snapshot=降级旧快照 */
  dataSource?: 'live' | 'stale_snapshot' | null
  usedAiMode: { id: number; modeName: string } | null
  usedAiModel: { id: number; modelName: string } | null
  /** 报告生成时间（后端 created_at，ISO 或本地字符串） */
  generatedAt?: string | null
  /** SCHEDULE=定时 / MANUAL=手动 */
  source?: 'SCHEDULE' | 'MANUAL'
} | null>(null)

/** 是否已有可展示的报告内容（JSON 或降级原文） */
const hasReport = computed(() => !!weeklyReportJson.value || !!weeklyReportRaw.value)

/** 返回首页 */
function goBack() {
  router.push({ name: 'Home' })
}

/** 生成时间格式化为 MM-DD HH:mm（兼容 ISO 字符串） */
function formatGenTime(raw: string): string {
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}`
}

/** 加载序号：快速切换周期时丢弃过期响应，避免旧周期报告覆盖新周期 */
let loadSeq = 0

/** 页面加载/切换周期：读取最近一次对应周期的复盘报告 */
async function loadLatestWeeklyAnalysis() {
  const seq = ++loadSeq
  initialLoading.value = true
  weeklyError.value = ''
  try {
    const res = await getLatestWeeklyAnalysis(periodRef.value)
    if (seq !== loadSeq) return
    const run = res.code === 0 ? res.data?.run : null
    // 无论有无报告都重置展示态，避免切换周期后残留上一周期的内容
    weeklyReportJson.value = run?.report || null
    weeklyReportRaw.value = run?.report ? '' : (run?.rawResult || '')
    weeklyMeta.value = run
      ? {
          dataFetchedAt: run.dataFetchedAt,
          dataSource: run.dataSource,
          usedAiMode: run.usedAiMode || null,
          usedAiModel: run.usedAiModel || null,
          generatedAt: run.generatedAt,
          source: run.source,
        }
      : null
    if (run?.status === 'ERROR' && !run.report && !run.rawResult) {
      weeklyError.value = run.errorMessage || `最近一次${periodName.value}生成失败`
    }
  } catch (e: any) {
    // 加载失败静默处理，保持空态可手动生成
    console.warn('加载最近复盘报告失败:', e?.message || e)
  } finally {
    if (seq === loadSeq) initialLoading.value = false
  }
}

/** 生成复盘报告：按当前周期调用统一复盘工作流，固定 JSON 渲染（后端同步落库 source=MANUAL） */
async function handleWeeklyAnalysis() {
  if (weeklyLoading.value) return
  weeklyLoading.value = true
  weeklyError.value = ''
  weeklyReportJson.value = null
  weeklyReportRaw.value = ''
  weeklyMeta.value = null
  try {
    const res = await weeklyAnalysisHotspots({ period: periodRef.value })
    const data = res.data
    const run = data.result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      weeklyError.value = run?.errorMessage || `${periodName.value}生成失败`
    } else {
      // 优先展示固定 JSON（parseResult），解析失败时降级展示原文
      weeklyReportJson.value = (data.result?.parseResult as WeeklyAnalysisReportData | null) || null
      weeklyReportRaw.value = data.result?.responseLog || ''
      weeklyMeta.value = {
        dataFetchedAt: data.dataFetchedAt,
        dataSource: data.dataSource,
        usedAiMode: data.usedAiMode,
        usedAiModel: data.usedAiModel,
        // 手动生成即视为当前时间，与定时记录展示口径一致
        generatedAt: new Date().toISOString(),
        source: 'MANUAL',
      }
    }
  } catch (e: any) {
    weeklyError.value = e?.message || `${periodName.value}生成失败`
    ElMessage.error(e?.message || `${periodName.value}生成失败`)
  } finally {
    weeklyLoading.value = false
  }
}

onMounted(() => {
  // query 初始化周期时也落记忆，保证下次进入沿用同一周期
  persistPeriod(periodRef.value)
  loadLatestWeeklyAnalysis()
})
</script>

<style scoped>
.weekly-detail-page {
  padding: 0 8px;
}

.page-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.page-title {
  flex: 1;
  margin: 0;
  font-size: 16px;
}

.period-switch {
  flex-shrink: 0;
}

.weekly-alert {
  margin: 10px 0;
}

.weekly-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 8px;
  margin: 8px 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.weekly-meta__time {
  color: var(--text-secondary);
}

.weekly-raw {
  margin: 0;
  max-height: 60vh;
  overflow: auto;
  padding: 6px;
  background: var(--bg-main);
  border-radius: var(--radius);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}

.weekly-report-wrap {
  margin-top: 8px;
}
</style>
