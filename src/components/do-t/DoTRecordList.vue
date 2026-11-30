<!--
 * 做T 记录列表（抽屉内，按股票维度条数很少，不做分页）
 * 行操作严格跟随后端状态机：仅 OPEN/PARTIAL 可登记第二腿、编辑、结束。
-->
<template>
  <div class="dot-list">
    <el-table
      v-loading="loading"
      :data="records"
      size="small"
      stripe
      :max-height="260"
      empty-text="暂无做T 记录"
    >
      <el-table-column label="股票" min-width="110">
        <template #default="{ row }">
          <el-button link type="primary" @click="emit('select', row)">
            {{ row.stockName }}
          </el-button>
          <div class="dot-list__code">{{ row.stockCode }}</div>
        </template>
      </el-table-column>

      <el-table-column label="方向" width="60">
        <template #default="{ row }">
          <el-tag size="small" :type="directionMeta(row.direction).tagType">
            {{ directionMeta(row.direction).shortLabel }}
          </el-tag>
        </template>
      </el-table-column>

      <el-table-column label="首腿" min-width="96">
        <template #default="{ row }">
          <span class="num">{{ formatPrice(row.openPrice, row.stockCode) }}</span>
          <div class="dot-list__sub">× {{ row.openQty }} 股</div>
          <div v-if="formatDoTTrigger(row)" class="dot-list__sub">{{ formatDoTTrigger(row) }}</div>
        </template>
      </el-table-column>

      <el-table-column label="不亏 / 目标" min-width="108">
        <template #default="{ row }">
          <span class="num">{{ formatPrice(row.breakevenClosePrice, row.stockCode) }}</span>
          <div class="dot-list__sub num">{{ formatPrice(row.targetClosePrice, row.stockCode) }}</div>
        </template>
      </el-table-column>

      <el-table-column label="已回补" width="84">
        <template #default="{ row }">
          {{ row.closeQty }} / {{ row.openQty }}
        </template>
      </el-table-column>

      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag size="small" :type="dotStatusTagType(row.status)">
            {{ dotStatusLabel(row.status, row.direction) }}
          </el-tag>
          <div class="dot-list__sub">{{ dotConditionLabel(row.conditionOrderStatus) }}</div>
        </template>
      </el-table-column>

      <el-table-column label="净收益" width="92">
        <template #default="{ row }">
          <span :class="profitClass(row.realizedProfit)">
            {{ row.realizedProfit == null ? '-' : formatMoney(row.realizedProfit) }}
          </span>
        </template>
      </el-table-column>

      <el-table-column label="现价" width="56">
        <template #default>
          <span class="dot-list__pending" title="待接入行情（P0 不展示实时价格）">-</span>
        </template>
      </el-table-column>

      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="isActiveStatus(row.status)"
            size="small"
            type="primary"
            link
            @click="emit('fill', row)"
          >
            {{ directionMeta(row.direction).closeSideLabel }}
          </el-button>
          <el-button
            v-if="isActiveStatus(row.status)"
            size="small"
            link
            @click="emit('edit', row)"
          >
            编辑
          </el-button>
          <el-button
            v-if="isActiveStatus(row.status)"
            size="small"
            type="warning"
            link
            @click="emit('close', row)"
          >
            结束
          </el-button>
          <el-button size="small" type="danger" link @click="emit('remove', row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTRecordList' })

import { DOT_DIRECTION_META, dotConditionLabel, dotStatusLabel, dotStatusTagType, isActiveStatus } from '@/constants/doT'
import { formatDoTTrigger } from '@/constants/doTEntry'
import { formatMoney, formatPrice } from '@/utils/format'
import { profitClass } from '@/utils/doT'
import type { DoTDirection, DoTRecord } from '@/types/doT'

withDefaults(defineProps<{
  records: DoTRecord[]
  loading?: boolean
}>(), { loading: false })

const emit = defineEmits<{
  select: [record: DoTRecord]
  fill: [record: DoTRecord]
  edit: [record: DoTRecord]
  close: [record: DoTRecord]
  remove: [record: DoTRecord]
}>()

/** 方向元数据（模板内避免写复杂表达式） */
function directionMeta(direction: DoTDirection) {
  return DOT_DIRECTION_META[direction] ?? DOT_DIRECTION_META.SELL_FIRST
}
</script>

<style scoped>
.dot-list__code,
.dot-list__sub {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-list__pending {
  color: var(--text-tertiary);
}
</style>
