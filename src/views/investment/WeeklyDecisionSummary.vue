<!--
 * 周分析报告 — ① 决策摘要（字段卡）
 * 从 WeeklyAnalysisReport 抽离，供首页周分析卡片与详情页报告共用，
 * 保证首页「只展示总结」与详情页「完整报告」中该区块渲染口径一致。
-->
<template>
  <section v-if="report.decisionSummary" class="weekly-report__section">
    <h3 class="weekly-report__title">① 决策摘要</h3>
    <div class="summary-grid">
      <div class="summary-item">
        <div class="summary-item__label">{{ nextDirectionLabel }}</div>
        <span :class="['direction-badge', directionClass(summary.direction)]">
          {{ ua(summary.direction) }}
        </span>
      </div>
      <div class="summary-item">
        <div class="summary-item__label">风险等级</div>
        <span :class="['risk-badge', riskClass(summary.riskLevel)]">{{ ua(summary.riskLevel) }}</span>
      </div>
      <div class="summary-item">
        <div class="summary-item__label">建议仓位</div>
        <span class="summary-item__value">{{ ua(summary.suggestedPosition) }}</span>
      </div>
      <div class="summary-item">
        <div class="summary-item__label">核心区间</div>
        <span class="summary-item__value">{{ ua(summary.coreRange) }}</span>
      </div>
      <div class="summary-item">
        <div class="summary-item__label">领涨方向</div>
        <span class="summary-item__value">{{ ua(summary.leadingSector) }}</span>
      </div>
      <div class="summary-item">
        <div class="summary-item__label">回避方向</div>
        <span class="summary-item__value">{{ ua(summary.avoidSector) }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { WeeklyAnalysisReportData } from '@/api/hotspot'

defineOptions({ name: 'WeeklyDecisionSummary' })

const props = defineProps<{
  report: WeeklyAnalysisReportData
}>()

/** 空值兜底：统一显示「暂无法确认」 */
function ua(value: string | number | null | undefined): string {
  if (value == null) return '暂无法确认'
  const s = String(value).trim()
  return s || '暂无法确认'
}

/** 方向徽章：看多红 / 看空绿 / 震荡黄（遵循 A 股红涨绿跌习惯） */
function directionClass(dir?: string): string {
  const d = String(dir || '').trim()
  if (d.includes('看多') || d.includes('多')) return 'direction--up'
  if (d.includes('看空') || d.includes('空')) return 'direction--down'
  if (d.includes('震荡')) return 'direction--flat'
  return ''
}

/** 风险等级徽章：高红 / 中黄 / 低绿 */
function riskClass(level?: string): string {
  const l = String(level || '').trim()
  if (l.includes('高')) return 'risk--high'
  if (l.includes('低')) return 'risk--low'
  if (l.includes('中')) return 'risk--mid'
  return ''
}

const summary = computed(() => props.report.decisionSummary ?? {})

/** 方向标签随复盘周期自适应：周复盘→下周方向，月复盘→下月方向 */
const nextDirectionLabel = computed(() =>
  props.report.period === 'month' ? '下月方向' : '下周方向',
)
</script>

<style scoped>
.weekly-report__section {
  font-size: 13px;
  line-height: 1.7;
  word-break: break-word;
}

.weekly-report__title {
  margin: 0 0 10px;
  font-size: 14px;
  line-height: 1.4;
}

/* 决策摘要网格卡片 */
.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.summary-item {
  padding: 8px 10px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

.summary-item__label {
  margin-bottom: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.summary-item__value {
  font-weight: 600;
}

/* 方向 / 风险徽章 */
.direction-badge,
.risk-badge {
  display: inline-block;
  padding: 1px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
}

.direction--up,
.risk--high {
  background: var(--rise);
}

.direction--down,
.risk--low {
  background: var(--fall);
}

.direction--flat,
.risk--mid {
  background: #f59e0b;
}
</style>
