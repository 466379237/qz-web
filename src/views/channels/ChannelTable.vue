<!--
 * ChannelTable 频道列表表格组件（三 Tab 共用）
 * 根据 tabType 显示不同列和操作按钮
 * 使用 BaseTable 替换 el-table，通过 columns 配置声明列
-->
<template>
  <BaseTable :columns="columns" :data="items" :loading="loading" :show-actions="true" :action-width="160">
    <!-- 名称列：加粗显示 -->
    <template #col-stockName="{ row }"><strong>{{ row.stockName }}</strong></template>
    <!-- 操作列：根据 tabType 显示不同按钮 -->
    <template #action="{ row }">
      <template v-if="tabType === 'WATCHING'">
        <el-button size="small" text type="primary" @click="$emit('promote', row)">转为持有</el-button>
        <el-button size="small" text type="danger" @click="$emit('delete', row)">删除</el-button>
      </template>
      <template v-else-if="tabType === 'HOLDING'">
        <el-button size="small" text type="primary">详情</el-button>
        <el-button size="small" text type="warning" @click="$emit('transferOut', row)">转出</el-button>
      </template>
      <template v-else>
        <el-button size="small" text type="primary">详情</el-button>
      </template>
    </template>
  </BaseTable>
</template>

<script setup lang="ts">
import type { WatchlistItem } from '@/types'
import type { ChannelTabType } from '@/stores/channel'
import type { ColumnConfig } from '@/components/base'

/** 频道状态文案映射 */
const channelStatusMap: Record<string, string> = { HOLDING: '持有', WATCHING: '关注中', PAST_HOLDING: '已清仓' }

/** 状态 badge 样式类映射 */
const statusClassMap: Record<string, string> = {
  HOLDING: 'badge-done',
  WATCHING: 'badge-wait',
  PAST_HOLDING: 'badge-cancel',
}

/**
 * 表格列配置
 * 频道、备注列使用 formatter 处理空值显示
 * 状态列使用 badge 渲染对应样式
 */
const columns: ColumnConfig[] = [
  { prop: 'stockCode', label: '代码', width: 80 },
  { prop: 'stockName', label: '名称', width: 100 },
  { prop: 'sourceChannel', label: '频道', width: 100, formatter: (row: any) => row.sourceChannel || '-' },
  { prop: 'note', label: '备注', minWidth: 160, formatter: (row: any) => row.note || '-' },
  {
    prop: 'status',
    label: '状态',
    width: 80,
    badge: (row: any) => ({
      text: channelStatusMap[row.status] || row.status,
      class: statusClassMap[row.status] || '',
    }),
  },
]

defineProps<{
  items: WatchlistItem[]
  loading?: boolean
  tabType: ChannelTabType
}>()

defineEmits<{
  promote: [row: WatchlistItem]
  delete: [row: WatchlistItem]
  transferOut: [row: WatchlistItem]
}>()
</script>
