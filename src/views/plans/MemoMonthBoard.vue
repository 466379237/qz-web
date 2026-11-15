<!--
 * 备忘录 — 按月分组概览
 * 将带「适用月份」的备忘按 1-12 月分组展示，未指定月份的归入独立分组
-->
<template>
  <div v-loading="loading" class="month-board">
    <template v-if="hasData">
      <section v-for="group in groups" :key="group.month" class="month-group">
        <div class="month-group__header">
          <span class="month-group__title">{{ group.month }} 月</span>
          <span class="month-group__count">{{ group.items.length }} 项</span>
        </div>
        <div
          v-for="memo in group.items"
          :key="memo.id"
          class="month-item"
        >
          <el-tag v-if="memo.ruleType" size="small" effect="light" :type="memoRuleTypeTagType(memo.ruleType)">
            {{ memoRuleTypeLabel(memo.ruleType) }}
          </el-tag>
          <el-tag
            v-if="memo.impactDirection"
            size="small"
            effect="light"
            :type="memoImpactTagType(memo.impactDirection)"
          >
            {{ memoImpactLabel(memo.impactDirection) }}
          </el-tag>
          <el-tag v-if="memo.action" size="small" effect="plain">{{ memoActionLabel(memo.action) }}</el-tag>
          <span class="month-item__target">{{ formatMemoTargets(memo.targets) }}</span>
          <span class="month-item__title">{{ memo.title || memo.content || '备忘' }}</span>
          <el-button size="small" type="primary" link @click="emit('edit', memo)">编辑</el-button>
        </div>
      </section>

      <section v-if="unassigned.length" class="month-group">
        <div class="month-group__header">
          <span class="month-group__title">未指定月份</span>
          <span class="month-group__count">{{ unassigned.length }} 项</span>
        </div>
        <div
          v-for="memo in unassigned"
          :key="memo.id"
          class="month-item"
        >
          <el-tag v-if="memo.ruleType" size="small" effect="light" :type="memoRuleTypeTagType(memo.ruleType)">
            {{ memoRuleTypeLabel(memo.ruleType) }}
          </el-tag>
          <el-tag
            v-if="memo.impactDirection"
            size="small"
            effect="light"
            :type="memoImpactTagType(memo.impactDirection)"
          >
            {{ memoImpactLabel(memo.impactDirection) }}
          </el-tag>
          <el-tag v-if="memo.action" size="small" effect="plain">{{ memoActionLabel(memo.action) }}</el-tag>
          <span class="month-item__target">{{ formatMemoTargets(memo.targets) }}</span>
          <span class="month-item__title">{{ memo.title || memo.content || '备忘' }}</span>
          <el-button size="small" type="primary" link @click="emit('edit', memo)">编辑</el-button>
        </div>
      </section>
    </template>

    <el-empty v-else description="暂无备忘录">
      <el-button type="primary" size="small" @click="emit('create')">新建备忘</el-button>
    </el-empty>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'MemoMonthBoard' })

import { computed } from 'vue'
import {
  MEMO_MONTH_OPTIONS,
  formatMemoTargets,
  memoActionLabel,
  memoImpactLabel,
  memoImpactTagType,
  memoRuleTypeLabel,
  memoRuleTypeTagType,
  parseMemoMonths,
} from '@/constants/memo'
import type { Memo } from '@/types'

const props = defineProps<{
  memos: Memo[]
  loading?: boolean
}>()

const emit = defineEmits<{
  edit: [memo: Memo]
  create: []
}>()

/** 有月份的备忘按月归组，空月份分组不展示 */
const groups = computed(() =>
  MEMO_MONTH_OPTIONS.map((option) => ({
    month: option.value,
    items: props.memos.filter((memo) => parseMemoMonths(memo.months).includes(option.value)),
  })).filter((group) => group.items.length > 0),
)

/** 未设置适用月份的备忘 */
const unassigned = computed(() => props.memos.filter((memo) => parseMemoMonths(memo.months).length === 0))

const hasData = computed(() => groups.value.length > 0 || unassigned.value.length > 0)
</script>

<style scoped>
.month-board {
  min-height: 120px;
}

.month-group {
  border: 1px solid var(--border-light);
  border-radius: 6px;
  padding: 8px 12px;
}

.month-group + .month-group {
  margin-top: 10px;
}

.month-group__header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.month-group__title {
  font-size: 14px;
  font-weight: 600;
}

.month-group__count {
  font-size: 12px;
  color: var(--text-tertiary);
}

.month-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  border-top: 1px dashed var(--border-light);
  font-size: 13px;
}

.month-item__target {
  flex-shrink: 0;
  max-width: 200px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.month-item__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
