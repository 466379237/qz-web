<!--
 * 本月投资板块选择页
 * 从概念板块库中多选 1~5 个作为本月投资方向
 * 支持 localStorage 草稿暂存，防止意外操作导致选择数据丢失
-->
<template>
  <div class="month-sectors">
    <!-- 顶部工具栏：月份切换 + 已选统计 + 保存 -->
    <div class="month-sectors__toolbar">
      <div class="month-sectors__month">
        <el-date-picker
          v-model="monthValue"
          type="month"
          value-format="YYYY-MM"
          placeholder="选择月份"
          :clearable="false"
          @change="handleMonthChange"
        />
      </div>
      <div class="month-sectors__count">
        已选 <span class="month-sectors__count-num">{{ selectedIds.length }}</span> / {{ MAX_SELECTIONS }} 个板块
      </div>
      <div class="month-sectors__sort">
        <el-switch v-model="sortByHeat" size="small" active-text="按热度排序" />
      </div>
      <div class="month-sectors__actions">
        <el-button :loading="saving" type="primary" @click="handleSave">保存本月选择</el-button>
      </div>
    </div>

    <!-- 草稿恢复提示 -->
    <el-alert
      v-if="draftRestored"
      type="info"
      show-icon
      :closable="true"
      title="已恢复未保存的草稿选择，请确认后保存"
      class="month-sectors__draft-alert"
    />

    <!-- 概念板块多选列表 -->
    <div v-loading="loading" class="month-sectors__grid">
      <div
        v-for="concept in sortedConcepts"
        :key="concept.id"
        class="sector-card"
        :class="{
          'sector-card--selected': selectedIds.includes(concept.id),
          'sector-card--disabled': !selectedIds.includes(concept.id) && selectedIds.length >= MAX_SELECTIONS,
        }"
        @click="handleToggle(concept)"
      >
        <div class="sector-card__check">
          <el-icon v-if="selectedIds.includes(concept.id)"><Check /></el-icon>
        </div>
        <div class="sector-card__name">{{ concept.name }}</div>
        <div class="sector-card__meta">
          <span v-if="concept.boardCode" class="sector-card__code">{{ concept.boardCode }}</span>
          <span class="sector-card__count">{{ concept.stockCount }} 只成分</span>
          <span
            class="sector-card__heat"
            :class="heatClass(heatMap.get(concept.id))"
            :title="heatTitle(heatMap.get(concept.id))"
          >{{ formatHeat(heatMap.get(concept.id)) }}</span>
        </div>
      </div>
    </div>

    <el-empty
      v-if="!loading && !concepts.length"
      description="暂无概念板块，请先在「股池管理-概念板块」中创建"
    />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentMonthSectors' })

import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Check } from '@element-plus/icons-vue'
import { getConceptBoardList } from '@/api/conceptBoard'
import { getMonthlySectorSelections, saveMonthlySectorSelections, getMonthlySectorHeat } from '@/api/monthlySector'
import type { ConceptBoardItem } from '@/types'

/** 每月最多可选板块数 */
const MAX_SELECTIONS = 5
/** 草稿 localStorage key 前缀（按年月隔离） */
const DRAFT_KEY_PREFIX = 'monthly-sector-draft'

/** 当前选择月份（YYYY-MM） */
const monthValue = ref('')
/** 概念板块列表 */
const concepts = ref<ConceptBoardItem[]>([])
/** 已选概念 id 列表 */
const selectedIds = ref<number[]>([])
/** 加载状态 */
const loading = ref(false)
/** 保存状态 */
const saving = ref(false)
/** 是否恢复了草稿 */
const draftRestored = ref(false)
/** 板块热度映射（conceptId -> 有效期内积分，可为负） */
const heatMap = ref<Map<number, number>>(new Map())
/** 是否按热度降序排序（默认开启，按积分从大到小） */
const sortByHeat = ref(true)

const router = useRouter()

/** 排序后的概念板块列表：开启热度排序时按热度降序（无热度排末位），否则保持原序 */
const sortedConcepts = computed(() => {
  if (!sortByHeat.value) return concepts.value
  return [...concepts.value].sort((a, b) => (heatMap.value.get(b.id) ?? -Infinity) - (heatMap.value.get(a.id) ?? -Infinity))
})

/** 热度显示：正值红、负值绿（A股红涨绿跌），保留1位小数带符号；无匹配显示 - */
function formatHeat(heat?: number) {
  if (heat == null) return '-'
  const v = heat.toFixed(1)
  return heat > 0 ? `+${v}` : v
}

function heatClass(heat?: number) {
  if (heat == null) return 'heat-none'
  if (heat > 0) return 'heat-up'
  if (heat < 0) return 'heat-down'
  return 'heat-flat'
}

function heatTitle(heat?: number) {
  return heat == null ? '暂无热度数据' : `有效期内热度积分 ${heat.toFixed(2)}`
}

/** 拉取板块热度（失败不阻断页面，仅无热度展示） */
async function fetchHeat() {
  try {
    const res = await getMonthlySectorHeat()
    const map = new Map<number, number>()
    for (const item of res.data || []) {
      if (item.heat != null) map.set(item.conceptId, item.heat)
    }
    heatMap.value = map
  } catch {
    heatMap.value = new Map()
  }
}

/** 解析当前年月 */
function getYm() {
  const [year, month] = monthValue.value.split('-').map(Number)
  return { year, month }
}

/** 草稿 key（按年月隔离，避免不同月份草稿互相覆盖） */
function draftKey() {
  return `${DRAFT_KEY_PREFIX}-${monthValue.value}`
}

/** 拉取概念板块列表（全部，供多选） */
async function fetchConcepts() {
  loading.value = true
  try {
    const res = await getConceptBoardList({ page: 1, pageSize: 500 })
    concepts.value = res.data.list || []
  } catch {
    concepts.value = []
  } finally {
    loading.value = false
  }
}

/** 加载该月已保存选择，并尝试恢复草稿 */
async function loadSelection() {
  const { year, month } = getYm()
  try {
    const res = await getMonthlySectorSelections({ year, month })
    selectedIds.value = (res.data || []).map((item) => item.conceptId)
  } catch {
    selectedIds.value = []
  }
  // 若存在该月草稿则覆盖为草稿内容（防意外操作丢失）
  const draft = localStorage.getItem(draftKey())
  if (draft) {
    try {
      const ids = JSON.parse(draft)
      if (Array.isArray(ids) && ids.length) {
        selectedIds.value = ids
        draftRestored.value = true
      }
    } catch {
      /* 草稿解析失败则忽略 */
    }
  }
}

/** 切换选择（含数量上限校验 + 草稿暂存） */
function handleToggle(concept: ConceptBoardItem) {
  if (selectedIds.value.includes(concept.id)) {
    selectedIds.value = selectedIds.value.filter((id) => id !== concept.id)
  } else {
    if (selectedIds.value.length >= MAX_SELECTIONS) {
      ElMessage.warning(`最多只能选择 ${MAX_SELECTIONS} 个投资板块`)
      return
    }
    selectedIds.value = [...selectedIds.value, concept.id]
  }
  saveDraft()
}

/** 草稿暂存到 localStorage（每次选择变化即保存） */
function saveDraft() {
  if (selectedIds.value.length) {
    localStorage.setItem(draftKey(), JSON.stringify(selectedIds.value))
  } else {
    localStorage.removeItem(draftKey())
  }
}

/** 月份切换：重新加载该月已保存选择与草稿 */
function handleMonthChange() {
  draftRestored.value = false
  loadSelection()
}

/** 保存本月选择（替换式，含 1~5 个校验） */
async function handleSave() {
  if (!selectedIds.value.length) {
    ElMessage.warning('请至少选择 1 个投资板块')
    return
  }
  if (selectedIds.value.length > MAX_SELECTIONS) {
    ElMessage.warning(`最多只能选择 ${MAX_SELECTIONS} 个投资板块`)
    return
  }
  saving.value = true
  try {
    const { year, month } = getYm()
    await saveMonthlySectorSelections({ year, month, conceptIds: selectedIds.value })
    localStorage.removeItem(draftKey())
    draftRestored.value = false
    ElMessage.success('保存成功')
    // 保存成功后关闭当前选择页，返回首页展示本月投资板块
    router.push('/home')
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  // 默认当前月份
  const now = new Date()
  monthValue.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  fetchConcepts()
  loadSelection()
  fetchHeat()
})
</script>

<style scoped>
.month-sectors {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.month-sectors__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.month-sectors__count {
  font-size: 13px;
  color: var(--text-secondary);
}

.month-sectors__count-num {
  font-size: 16px;
  font-weight: 600;
  color: var(--info);
}

.month-sectors__actions {
  margin-left: auto;
}

.month-sectors__sort {
  display: flex;
  align-items: center;
}

.month-sectors__draft-alert {
  margin-bottom: 0;
}

.month-sectors__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 6px;
  min-height: 120px;
}

/* 概念板块卡片 */
.sector-card {
  position: relative;
  padding: 7px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-card, #fff);
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.sector-card:hover {
  border-color: var(--info);
}

.sector-card--selected {
  border-color: var(--info);
  box-shadow: 0 0 0 1px var(--info) inset;
  background: rgba(56, 123, 255, 0.06);
}

.sector-card--disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.sector-card__check {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 12px;
}

.sector-card--selected .sector-card__check {
  background: var(--info);
  border-color: var(--info);
}

.sector-card__name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: 6px;
  padding-right: 10px;
}

.sector-card__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.sector-card__code {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--bg-fill, #f5f7fa);
  font-family: monospace;
}

/* 板块热度：A股红涨绿跌，有效期内积分（可为负） */
.sector-card__heat {
  margin-left: auto;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.sector-card__heat.heat-up {
  color: var(--danger, #f56c6c);
}

.sector-card__heat.heat-down {
  color: var(--success, #67c23a);
}

.sector-card__heat.heat-flat {
  color: var(--text-secondary);
}

.sector-card__heat.heat-none {
  color: var(--text-placeholder, #c0c4cc);
  font-weight: 400;
}
</style>
