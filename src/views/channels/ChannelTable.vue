<!--
 * ChannelTable 频道列表表格组件（三 Tab 共用）
 * 根据 tabType 显示不同列和操作按钮
-->
<template>
  <el-table :data="items" v-loading="loading" stripe style="width: 100%; font-size: 13px;">
    <el-table-column prop="stockCode" label="代码" width="80" />
    <el-table-column prop="stockName" label="名称" width="100">
      <template #default="{ row }"><strong>{{ row.stockName }}</strong></template>
    </el-table-column>
    <el-table-column prop="sourceChannel" label="频道" width="100">
      <template #default="{ row }">{{ row.sourceChannel || '-' }}</template>
    </el-table-column>
    <el-table-column prop="note" label="备注" min-width="160">
      <template #default="{ row }">{{ row.note || '-' }}</template>
    </el-table-column>
    <el-table-column label="状态" width="80">
      <template #default="{ row }">
        <span class="badge" :class="{
          'badge-done': row.status === 'HOLDING',
          'badge-wait': row.status === 'WATCHING',
          'badge-cancel': row.status === 'PAST_HOLDING',
        }">
          {{ channelStatusMap[row.status as keyof typeof channelStatusMap] || row.status }}
        </span>
      </template>
    </el-table-column>
    <el-table-column label="操作" width="160" fixed="right">
      <template #default="{ row }">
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
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import type { WatchlistItem } from '@/types'
import type { ChannelTabType } from '@/stores/channel'

const channelStatusMap: Record<string, string> = { HOLDING: '持有', WATCHING: '关注中', PAST_HOLDING: '已清仓' }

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
