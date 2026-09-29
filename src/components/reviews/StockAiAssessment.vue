<script setup lang="ts">
/**
 * 单股 AI 分析统一展示模块（关注股购入检查 / 渠道商持仓检查复用）
 * 以渠道商「多维智库」三维度结构为唯一基准：AI 建议 + 理由 + 量能指标 / 启动战法匹配度 / 板块热度 / 数据缺失标注。
 * 两个检查面板只负责传入建议枚举与配色映射，模板与样式仅此一处维护，避免结构分叉。
 */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    /** AI 建议文案（关注股：建议购入/观望/不购入；渠道商：继续持有/减仓/卖出） */
    suggest?: string | null
    /** 建议标签配色（父级按各自枚举映射后传入，如 success/warning/danger/info） */
    suggestTagType?: string
    /** AI 建议理由 */
    reason?: string | null
    /** 多维智库结构化结果（含 volumeAnalysis/strategyMatch/sectorHeat/missingInfo） */
    assessment?: Record<string, any> | null
    /** AI 分析中（面板级 AI_RUNNING 或触发按钮 loading）：未出建议时展示「分析中…」 */
    analyzing?: boolean
  }>(),
  {
    suggest: '',
    suggestTagType: 'info',
    reason: '',
    assessment: null,
    analyzing: false,
  },
)

/** 三维度任一命中即渲染维度卡片；兼容旧模式与历史数据（无三维度时仅显示建议+理由） */
const hasDimensions = computed(() => {
  const a = props.assessment
  return Boolean(
    a &&
      (a.volumeAnalysis ||
        (Array.isArray(a.strategyMatch) && a.strategyMatch.length) ||
        a.sectorHeat ||
        (Array.isArray(a.missingInfo) && a.missingInfo.length)),
  )
})

/** 战法匹配度标签颜色（高=success/中=warning/低=danger，其余 info） */
function matchTagType(match: string | null | undefined) {
  const m = String(match || '').trim()
  if (m === '高') return 'success'
  if (m === '中') return 'warning'
  if (m === '低') return 'danger'
  return 'info'
}
</script>

<template>
  <div class="stock-ai-assessment">
    <span class="stock-ai-assessment__label">AI 建议</span>
    <el-tag
      v-if="suggest"
      :type="suggestTagType"
      size="small"
      effect="dark"
    >{{ suggest }}</el-tag>
    <span v-else class="stock-ai-assessment__muted">{{ analyzing ? '分析中…' : '尚未分析' }}</span>
    <p v-if="reason" class="stock-ai-assessment__reason">{{ reason }}</p>

    <!-- 多维智库三维度卡片（量能/战法/板块热度 + 缺失标注），结构与渠道商面板完全同构 -->
    <div
      v-if="hasDimensions"
      class="stock-ai-assessment__dims"
    >
      <div v-if="assessment?.volumeAnalysis" class="stock-ai-assessment__dim">
        <span class="stock-ai-assessment__dim-title">量能指标</span>
        <div class="stock-ai-assessment__dim-body">
          <p v-if="assessment.volumeAnalysis.trend" class="stock-ai-assessment__dim-row">
            <span class="stock-ai-assessment__dim-key">趋势</span>{{ assessment.volumeAnalysis.trend }}
          </p>
          <p v-if="assessment.volumeAnalysis.priceVolumeRelation" class="stock-ai-assessment__dim-row">
            <span class="stock-ai-assessment__dim-key">量价</span>{{ assessment.volumeAnalysis.priceVolumeRelation }}
          </p>
          <p v-if="assessment.volumeAnalysis.fundFlow" class="stock-ai-assessment__dim-row">
            <span class="stock-ai-assessment__dim-key">资金</span>{{ assessment.volumeAnalysis.fundFlow }}
          </p>
          <p v-if="assessment.volumeAnalysis.evidence" class="stock-ai-assessment__dim-evidence">
            {{ assessment.volumeAnalysis.evidence }}
          </p>
        </div>
      </div>

      <div v-if="assessment?.strategyMatch?.length" class="stock-ai-assessment__dim">
        <span class="stock-ai-assessment__dim-title">启动战法匹配度</span>
        <div class="stock-ai-assessment__dim-body">
          <div
            v-for="(s, i) in assessment.strategyMatch"
            :key="i"
            class="stock-ai-assessment__dim-strategy"
          >
            <div class="stock-ai-assessment__dim-shead">
              <span class="stock-ai-assessment__dim-sname">{{ s.strategy }}</span>
              <el-tag v-if="s.match" size="small" :type="matchTagType(s.match)" effect="light">{{ s.match }}</el-tag>
            </div>
            <p v-if="s.relationship" class="stock-ai-assessment__dim-row">{{ s.relationship }}</p>
            <p v-if="s.reason" class="stock-ai-assessment__dim-row">{{ s.reason }}</p>
            <span v-if="s.dataState" class="stock-ai-assessment__dim-state">{{ s.dataState }}</span>
          </div>
        </div>
      </div>

      <div v-if="assessment?.sectorHeat" class="stock-ai-assessment__dim">
        <span class="stock-ai-assessment__dim-title">板块热度</span>
        <div class="stock-ai-assessment__dim-body">
          <p v-if="assessment.sectorHeat.sector" class="stock-ai-assessment__dim-row">
            <span class="stock-ai-assessment__dim-key">板块</span>{{ assessment.sectorHeat.sector }}
          </p>
          <p v-if="assessment.sectorHeat.heat" class="stock-ai-assessment__dim-row">
            <span class="stock-ai-assessment__dim-key">热度</span>{{ assessment.sectorHeat.heat }}
          </p>
          <p v-if="assessment.sectorHeat.rotation" class="stock-ai-assessment__dim-row">
            <span class="stock-ai-assessment__dim-key">轮动</span>{{ assessment.sectorHeat.rotation }}
          </p>
          <p v-if="assessment.sectorHeat.evidence" class="stock-ai-assessment__dim-evidence">
            {{ assessment.sectorHeat.evidence }}
          </p>
        </div>
      </div>

      <div v-if="assessment?.missingInfo?.length" class="stock-ai-assessment__dim stock-ai-assessment__dim--missing">
        <span class="stock-ai-assessment__dim-title">数据缺失标注</span>
        <div class="stock-ai-assessment__dim-body">
          <p
            v-for="(m, i) in assessment.missingInfo"
            :key="i"
            class="stock-ai-assessment__dim-missing"
          >{{ m }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stock-ai-assessment {
  margin-top: 8px;
}
.stock-ai-assessment__label {
  display: inline-block;
  min-width: 64px;
  margin-right: 8px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.stock-ai-assessment__reason {
  margin: 6px 0 0 72px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
}
.stock-ai-assessment__muted {
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}
.stock-ai-assessment__dims {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 8px 0 0 72px;
}
.stock-ai-assessment__dim {
  padding: 7px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  background: var(--el-fill-color-blank, #fff);
}
.stock-ai-assessment__dim--missing {
  border-color: var(--el-color-warning-light-7);
  background: var(--el-color-warning-light-9);
}
.stock-ai-assessment__dim-title {
  display: block;
  margin-bottom: 5px;
  font-size: 13px;
  font-weight: 600;
}
.stock-ai-assessment__dim-body {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}
.stock-ai-assessment__dim-row {
  margin: 0 0 3px;
}
.stock-ai-assessment__dim-key {
  display: inline-block;
  min-width: 44px;
  margin-right: 6px;
  color: var(--el-text-color-secondary);
}
.stock-ai-assessment__dim-evidence {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.stock-ai-assessment__dim-strategy {
  margin-bottom: 4px;
}
.stock-ai-assessment__dim-strategy:last-child {
  margin-bottom: 0;
}
.stock-ai-assessment__dim-shead {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
}
.stock-ai-assessment__dim-sname {
  font-size: 13px;
  font-weight: 600;
}
.stock-ai-assessment__dim-state {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.stock-ai-assessment__dim-missing {
  margin: 0;
  font-size: 12px;
  color: var(--el-color-warning, #e6a23c);
}
</style>
