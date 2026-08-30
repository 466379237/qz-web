<template>
  <el-dialog
    :model-value="visible"
    title="今日盯盘 AI 分析"
    width="640px"
    append-to-body
    @update:model-value="emit('update:visible', $event)"
  >
    <div class="ai-analysis-dialog">
      <p class="ai-analysis-dialog__tip">
        已自动生成 {{ items.length }} 份盘中 AI 分析：
      </p>
      <ul class="ai-analysis-dialog__list">
        <li v-for="item in items" :key="item.id" class="ai-analysis-dialog__item">
          <div class="ai-analysis-dialog__header">
            <el-tag size="small" effect="light" class="ai-analysis-dialog__phase">
              {{ item.direction || '分析' }}
            </el-tag>
            <span class="ai-analysis-dialog__name">{{ item.name }}</span>
            <el-tag
              v-if="item.parseResult?.viewpoint"
              size="small"
              effect="light"
              :type="viewpointTagType(item.parseResult.viewpoint)"
              class="ai-analysis-dialog__view"
            >
              {{ item.parseResult.viewpoint }}
            </el-tag>
            <span class="ai-analysis-dialog__time">{{ item.runTime || '-' }}</span>
          </div>
          <div class="ai-analysis-dialog__body">
            {{ contentSummary(item) }}
          </div>
        </li>
      </ul>
    </div>
    <template #footer>
      <el-button @click="handleSeen">知道了</el-button>
      <el-button type="primary" @click="goHotspots">查看详情</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * 今日盯盘 AI 分析结果通知弹框（全局提示系统）
 * 由 usePlanReminder 轮询 scheduled_ai_runs 检测到今日新生成的分析后弹出，
 * 展示方向分类 / 规则名 / 观点标签 / 执行时间与结论摘要，与待办计划弹框一致的中央样式
 */
defineOptions({ name: 'AiAnalysisDialog' })

import { useRouter } from 'vue-router'
import type { ScheduledAiRun } from '@/types'

const props = defineProps<{
  /** 弹框显隐（v-model） */
  visible: boolean
  /** 今日新生成的 AI 分析列表 */
  items: ScheduledAiRun[]
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  /** 「知道了」：通知父组件清空待读列表 */
  seen: []
}>()

const router = useRouter()

/** 观点标签颜色：看多红 / 看空绿 / 震荡橙 / 其他灰（沿用 A 股红涨绿跌 + 热点页约定） */
function viewpointTagType(viewpoint?: unknown): 'danger' | 'success' | 'warning' | 'info' {
  if (viewpoint === '看多') return 'danger'
  if (viewpoint === '看空') return 'success'
  if (viewpoint === '震荡') return 'warning'
  return 'info'
}

/**
 * 结论摘要：优先取解析信封中可见文本（suggestion/结论字段），
 * 否则回退 LLM 原始返回，超长由外层 tooltip 兜底省略展示
 */
function contentSummary(item: ScheduledAiRun): string {
  const parsed = item.parseResult
  if (parsed && (typeof parsed.suggestion === 'string' || typeof parsed.content === 'string')) {
    return (parsed.suggestion || parsed.content || item.result || '-') as string
  }
  return item.result || '-'
}

function handleSeen() {
  emit('seen')
  emit('update:visible', false)
}

function goHotspots() {
  emit('seen')
  emit('update:visible', false)
  router.push('/investment/hotspots')
}
</script>

<style scoped>
.ai-analysis-dialog__tip {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--text-secondary, var(--text-tertiary));
}

.ai-analysis-dialog__list {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 360px;
  overflow-y: auto;
}

.ai-analysis-dialog__item {
  padding: 10px 6px;
  border-radius: 6px;
  background: var(--bg-main, #f5f7fa);
}

.ai-analysis-dialog__item + .ai-analysis-dialog__item {
  margin-top: 8px;
}

.ai-analysis-dialog__header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.ai-analysis-dialog__name {
  flex: 1;
  font-size: 14px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-analysis-dialog__time {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

.ai-analysis-dialog__body {
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-regular, var(--text-secondary));
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>