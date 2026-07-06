<!--
 * 订阅频道管理模块
 * 三 Tab：WATCHING / HOLDING / PAST_HOLDING
 * 转持有调用 POST /watchlist/:id/promote
 * 使用 BaseCard 替换 el-card，BaseTable 替换频道管理 el-table
-->
<template>
  <div>
    <!-- Tab 切换 -->
    <BaseCard body-padding="20px" style="margin-bottom: 16px;">
      <el-tabs v-model="store.activeTab" @tab-change="store.setActiveTab">
        <el-tab-pane label="持有" name="HOLDING" />
        <el-tab-pane label="过去持有" name="PAST_HOLDING" />
        <el-tab-pane label="关注" name="WATCHING" />
      </el-tabs>
    </BaseCard>

    <!-- 列表 -->
    <BaseCard :title="{ HOLDING: '持有', PAST_HOLDING: '过去持有', WATCHING: '关注' }[store.activeTab]" body-padding="20px">
      <template #header>
        <el-button v-if="store.activeTab === 'WATCHING'" size="small" type="primary" @click="showAdd">+ 添加关注</el-button>
      </template>
      <ChannelTable :items="store.currentList" :loading="store.loading" :tab-type="store.activeTab" @promote="showPromote" @delete="handleDelete" @transfer-out="handleTransferOut" />
      <div v-if="!store.currentList.length && !store.loading" style="text-align: center; padding: 40px; color: var(--text-secondary);">暂无数据</div>
    </BaseCard>

    <!-- 频道管理区 -->
    <BaseCard title="频道管理" body-padding="20px" style="margin-top: 16px;">
      <template #header>
        <el-button size="small" type="primary" @click="showAddSource">+ 新增频道</el-button>
      </template>
      <BaseTable :columns="sourceColumns" :data="sources" :loading="sourcesLoading" :show-actions="true" :action-width="120">
        <template #action="{ row }">
          <el-button size="small" text type="primary">编辑</el-button>
          <el-button size="small" text type="danger">禁用</el-button>
        </template>
      </BaseTable>
    </BaseCard>

    <!-- 弹窗 -->
    <WatchlistDialog v-model="addDialogVisible" @confirm="handleAddWatch" />
    <PromoteDialog v-model="promoteDialogVisible" :stock-info="promotingStock" @confirm="handlePromote" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useChannelStore } from '@/stores/channel'
import { getSignalSources } from '@/api/signal'
import { deleteWatchlist } from '@/api/channel'
import { ElMessage, ElMessageBox } from 'element-plus'
import { BaseCard, BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import type { WatchlistItem, SignalSource, PromoteDto } from '@/types'
import ChannelTable from './ChannelTable.vue'
import WatchlistDialog from './WatchlistDialog.vue'
import PromoteDialog from './PromoteDialog.vue'

const store = useChannelStore()
const sources = ref<SignalSource[]>([])
const sourcesLoading = ref(false)

const addDialogVisible = ref(false)
const promoteDialogVisible = ref(false)
const promotingStock = ref<WatchlistItem | null>(null)

/**
 * 频道管理表格列配置
 * 状态列使用 badge 渲染，操作列通过 #action 插槽渲染
 */
const sourceColumns: ColumnConfig[] = [
  { prop: 'sourceName', label: '频道名称', width: 120 },
  { prop: 'sourcePhone', label: '来源号码', width: 130 },
  { prop: 'keywordPattern', label: '关键词模板', minWidth: 160 },
  {
    prop: 'enabled',
    label: '状态',
    width: 70,
    badge: (row: any) => ({ text: row.enabled ? '已启用' : '已禁用', class: 'badge-done' }),
  },
]

onMounted(() => {
  store.fetchGrouped()
  fetchSources()
})

async function fetchSources() {
  sourcesLoading.value = true
  try {
    const res = await getSignalSources()
    sources.value = res.data
  } finally {
    sourcesLoading.value = false
  }
}

function showAdd() { addDialogVisible.value = true }
function showPromote(row: WatchlistItem) {
  promotingStock.value = row
  promoteDialogVisible.value = true
}

async function handleAddWatch(data: Partial<WatchlistItem>) {
  try {
    await store.addWatch(data)
    ElMessage.success('关注成功')
    addDialogVisible.value = false
  } catch { /* ignore */ }
}

async function handlePromote(data: PromoteDto) {
  if (!promotingStock.value) return
  try {
    await store.promoteToHolding(promotingStock.value.id, data)
    ElMessage.success('转持有成功')
    promoteDialogVisible.value = false
  } catch { /* ignore */ }
}

async function handleDelete(row: WatchlistItem) {
  try {
    await ElMessageBox.confirm(`确定移除关注「${row.stockName}」吗？`, '确认移除')
    await store.removeWatch(row.id)
    ElMessage.success('已移除')
  } catch { /* cancelled */ }
}

/* 转出：将持有状态转为过去持有（纯 UI 占位，待后端接口确认） */
async function handleTransferOut(row: WatchlistItem) {
  ElMessage.info(`「${row.stockName}」转出功能待后端接口支持`)
}

function showAddSource() {
  ElMessage.info('请在"系统设置"中添加信号来源')
}
</script>
