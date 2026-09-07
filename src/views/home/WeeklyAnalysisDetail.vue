<!--
 * 周分析报告详情页
 * 从首页「周分析」卡片「查看完整周报告」跳转进入，展示固定 JSON 报告的完整 ①-⑦ 区块
 * 数据加载/生成逻辑与首页卡片一致（getLatestWeeklyAnalysis / weeklyAnalysisHotspots）
 * 本页独立拉取数据（noCache），不复用首页内存状态
-->
<template>
  <div class="weekly-detail-page">
    <!-- 顶部操作栏 -->
    <div class="page-header">
      <el-button :icon="ArrowLeft" @click="goBack">返回</el-button>
      <h2 class="page-title">周分析报告</h2>
      <el-button type="primary" :loading="weeklyLoading" @click="handleWeeklyAnalysis">
        生成周分析报告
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

      <!-- 完整报告（①-⑦） -->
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
        description="每交易日 10:00 自动生成，或点击「生成周分析报告」立即获取"
        :image-size="80"
      />
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WeeklyAnalysisDetail' })

import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { BaseCard } from '@/components/base'
import {
  weeklyAnalysisHotspots,
  getLatestWeeklyAnalysis,
  type WeeklyAnalysisReportData,
} from '@/api/hotspot'
import WeeklyAnalysisReport from '@/views/investment/WeeklyAnalysisReport.vue'

const router = useRouter()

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

/** 页面加载：自动读取最近一次定时/手动生成的周分析报告 */
async function loadLatestWeeklyAnalysis() {
  initialLoading.value = true
  try {
    const res = await getLatestWeeklyAnalysis()
    const run = res.code === 0 ? res.data?.run : null
    if (run) {
      weeklyReportJson.value = run.report || null
      weeklyReportRaw.value = run.report ? '' : (run.rawResult || '')
      weeklyMeta.value = {
        dataFetchedAt: run.dataFetchedAt,
        dataSource: run.dataSource,
        usedAiMode: run.usedAiMode || null,
        usedAiModel: run.usedAiModel || null,
        generatedAt: run.generatedAt,
        source: run.source,
      }
      if (run.status === 'ERROR' && !run.report && !run.rawResult) {
        weeklyError.value = run.errorMessage || '最近一次周分析生成失败'
      }
    }
  } catch (e: any) {
    // 加载失败静默处理，保持空态可手动生成
    console.warn('加载最近周分析报告失败:', e?.message || e)
  } finally {
    initialLoading.value = false
  }
}

/** 生成周分析报告：调用「周分析」AI 模式，固定 JSON 渲染（后端同步落库 source=MANUAL） */
async function handleWeeklyAnalysis() {
  if (weeklyLoading.value) return
  weeklyLoading.value = true
  weeklyError.value = ''
  weeklyReportJson.value = null
  weeklyReportRaw.value = ''
  weeklyMeta.value = null
  try {
    const res = await weeklyAnalysisHotspots({})
    const data = res.data
    const run = data.result?.run
    if (run?.status === 'error' || run?.errorMessage) {
      weeklyError.value = run?.errorMessage || '周分析生成失败'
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
    weeklyError.value = e?.message || '周分析生成失败'
    ElMessage.error(e?.message || '周分析生成失败')
  } finally {
    weeklyLoading.value = false
  }
}

onMounted(loadLatestWeeklyAnalysis)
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
