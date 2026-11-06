<!--
 * 渠道商详情 — 维护渠道商股票（含建议买入区间/止损区间/仓位），可纳入关注股票
-->
<template>
  <div class="channel-detail" v-loading="loading">
    <BaseCard v-if="channel" :title="channel.name" body-padding="8px 10px">
      <template #header>
        <el-button size="small" @click="goBack">返回列表</el-button>
        <el-button type="primary" size="small" @click="handleAddStock" style="margin-left: 8px;">+ 添加股票</el-button>
      </template>

      <el-descriptions :column="2" border size="small" class="meta">
        <el-descriptions-item label="渠道商名称">{{ channel.name }}</el-descriptions-item>
        <el-descriptions-item label="股票数">{{ stocks.length }}</el-descriptions-item>
        <el-descriptions-item label="启用状态">
          <el-tag size="small" :type="channel.enabled ? 'success' : 'info'">
            {{ channel.enabled ? '启用' : '停用' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="备注">{{ channel.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <div class="stocks-section">
        <div class="stocks-section__header">
          <h3 class="stocks-section__title">渠道商股票</h3>
          <div class="stocks-section__actions" v-if="selectedIds.length > 0">
            <el-button type="primary" size="small" :loading="batchPromoting" @click="handleBatchPromote">
              批量纳入关注（{{ selectedIds.length }}）
            </el-button>
          </div>
        </div>

        <BaseTable
          :columns="columns"
          :data="stocks"
          :loading="stocksLoading"
          stripe
          show-actions
          :action-width="200"
          show-selection
          :selectable="checkSelectable"
          :show-pagination="false"
          @selection-change="handleSelectionChange"
        >
          <template #col-stockName="{ row }">
            <span class="stock-cell">
              <span class="stock-name">{{ row.stockName }}</span>
              <span class="stock-code">{{ row.stockCode }}</span>
            </span>
          </template>
          <template #col-buyRange="{ row }">
            {{ row.buyRange || '-' }}
          </template>
          <template #col-stopLossRange="{ row }">
            {{ row.stopLossRange || '-' }}
          </template>
          <template #col-position="{ row }">
            {{ row.position || '-' }}
          </template>
          <template #col-syncedAt="{ row }">
            <el-tag v-if="row.syncedAt" size="small" type="success">已纳入</el-tag>
            <el-tag v-else size="small" type="warning">未纳入</el-tag>
          </template>
          <template #col-note="{ row }">
            {{ row.note || '-' }}
          </template>
          <template #action="{ row }">
            <el-button
              v-if="!row.syncedAt"
              size="small"
              type="success"
              link
              @click="handlePromote(row)"
            >纳入关注</el-button>
            <el-button size="small" type="primary" link @click="handleEditStock(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDeleteStock(row)">删除</el-button>
          </template>
        </BaseTable>
      </div>
    </BaseCard>

    <BaseCard v-else-if="!loading" title="渠道商详情">
      <el-empty description="渠道商不存在或已删除" />
    </BaseCard>
  </div>

  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteStockConfirm"
  />

  <ConfirmDialog
    v-model="promoteDialogVisible"
    title="确认纳入关注"
    :message="promoteMessage"
    confirm-text="纳入"
    @confirm="handlePromoteConfirm"
  />

  <ChannelStockDialog
    v-model="stockDialogVisible"
    :channel-name="channel?.name || ''"
    :is-edit="!!editingStockId"
    :initial-data="editingStockId ? editingStockData : undefined"
    :loading="stockSaving"
    @confirm="handleStockConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentChannelDetail' })

import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { BaseCard, BaseTable, ConfirmDialog } from '@/components/base'
import type { ColumnConfig } from '@/components/base'
import ChannelStockDialog from '@/components/investment/ChannelStockDialog.vue'
import type { ChannelStockFormData } from '@/components/investment/ChannelStockDialog.vue'
import {
  getChannelById,
  getChannelStocks,
  addChannelStock,
  updateChannelStock,
  deleteChannelStock,
  promoteChannelStock,
  promoteChannelStockBatch,
} from '@/api/channel'
import type { ChannelItem, ChannelStockItem } from '@/types'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const stocksLoading = ref(false)
const channel = ref<ChannelItem | null>(null)
const stocks = ref<ChannelStockItem[]>([])

const columns: ColumnConfig[] = [
  { prop: 'stockName', label: '股票名称', minWidth: 140 },
  { prop: 'buyRange', label: '建议买入区间', width: 140 },
  { prop: 'stopLossRange', label: '建议止损区间', width: 140 },
  { prop: 'position', label: '建议仓位', width: 100 },
  { prop: 'syncedAt', label: '纳入状态', width: 90, align: 'center' },
  { prop: 'note', label: '备注', minWidth: 160 },
]

/** 从路由 query 解析渠道商 ID */
function channelId(): number | null {
  const raw = route.query.id
  const id = parseInt(String(raw || ''), 10)
  return Number.isFinite(id) && id > 0 ? id : null
}

async function loadChannel() {
  const id = channelId()
  if (!id) {
    channel.value = null
    return
  }
  loading.value = true
  try {
    const res = await getChannelById(id)
    channel.value = res.data
  } catch {
    channel.value = null
  } finally {
    loading.value = false
  }
}

async function loadStocks() {
  const id = channelId()
  if (!id) {
    stocks.value = []
    return
  }
  stocksLoading.value = true
  try {
    const res = await getChannelStocks(id)
    stocks.value = res.data || []
  } catch {
    stocks.value = []
  } finally {
    stocksLoading.value = false
  }
}

function goBack() {
  router.push({ name: 'InvestmentChannels' })
}

/** 多选：已纳入的行不可勾选 */
function checkSelectable(row: ChannelStockItem) {
  return !row.syncedAt
}

const selectedRows = ref<ChannelStockItem[]>([])
const selectedIds = ref<number[]>([])

function handleSelectionChange(rows: ChannelStockItem[]) {
  selectedRows.value = rows
  selectedIds.value = rows.map((r) => r.id)
}

/** 股票新增/编辑 */
const stockDialogVisible = ref(false)
const stockSaving = ref(false)
const editingStockId = ref<number | null>(null)
const editingStockRow = ref<ChannelStockItem | null>(null)

/** 编辑模式时的初始数据 */
const editingStockData = computed<ChannelStockFormData | undefined>(() => {
  if (!editingStockRow.value) return undefined
  const row = editingStockRow.value
  return {
    stockCode: row.stockCode,
    stockName: row.stockName,
    buyRange: row.buyRange || '',
    stopLossRange: row.stopLossRange || '',
    position: row.position || '',
    note: row.note || '',
  }
})

function handleAddStock() {
  editingStockId.value = null
  editingStockRow.value = null
  stockDialogVisible.value = true
}

function handleEditStock(row: ChannelStockItem) {
  editingStockId.value = row.id
  editingStockRow.value = row
  stockDialogVisible.value = true
}

/** 处理组件确认回调：接收已通过妙想校验的数据 */
async function handleStockConfirm(data: ChannelStockFormData) {
  const id = channelId()
  if (!id) return
  stockSaving.value = true
  try {
    const payload = {
      stockCode: data.stockCode.trim(),
      stockName: data.stockName.trim(),
      buyRange: data.buyRange.trim() || undefined,
      stopLossRange: data.stopLossRange.trim() || undefined,
      position: data.position.trim() || undefined,
      note: data.note.trim() || undefined,
    }
    if (editingStockId.value) {
      await updateChannelStock(id, editingStockId.value, payload)
      ElMessage.success('更新成功')
    } else {
      await addChannelStock(id, payload)
      ElMessage.success('添加成功')
    }
    stockDialogVisible.value = false
    await Promise.all([loadChannel(), loadStocks()])
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    stockSaving.value = false
  }
}

/** 删除股票 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<ChannelStockItem | null>(null)
const deleteMessage = ref('')

function handleDeleteStock(row: ChannelStockItem) {
  deleteTarget.value = row
  deleteMessage.value = `确定移除股票「${row.stockName}（${row.stockCode}）」吗？`
  deleteDialogVisible.value = true
}

async function handleDeleteStockConfirm() {
  const id = channelId()
  if (!id || !deleteTarget.value) return
  try {
    await deleteChannelStock(id, deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
    await Promise.all([loadChannel(), loadStocks()])
  } catch {
    /* 错误已由 request 拦截器提示 */
  }
}

/** 单条纳入关注 */
const promoteDialogVisible = ref(false)
const promoteTarget = ref<ChannelStockItem | null>(null)
const promoteMessage = ref('')

function handlePromote(row: ChannelStockItem) {
  promoteTarget.value = row
  promoteMessage.value = `确定将「${row.stockName}（${row.stockCode}）」纳入关注股票吗？`
  promoteDialogVisible.value = true
}

async function handlePromoteConfirm() {
  const id = channelId()
  if (!id || !promoteTarget.value) return
  try {
    const res = await promoteChannelStock(id, promoteTarget.value.id)
    if (res.data.watchlistExisted) {
      ElMessage.warning(`「${res.data.stockName}」已在关注列表中，跳过重复添加`)
    } else {
      ElMessage.success(`「${res.data.stockName}」已纳入关注股票`)
    }
    promoteDialogVisible.value = false
    await loadStocks()
  } catch {
    /* 错误已由 request 拦截器提示 */
  }
}

/** 批量纳入关注 */
const batchPromoting = ref(false)

async function handleBatchPromote() {
  const id = channelId()
  if (!id || selectedIds.value.length === 0) return
  batchPromoting.value = true
  try {
    const res = await promoteChannelStockBatch(id, selectedIds.value)
    const { succeeded, skipped, total } = res.data
    if (succeeded > 0 && skipped > 0) {
      ElMessage.success(`已纳入 ${succeeded}/${total} 只，跳过 ${skipped} 只已存在`)
    } else if (succeeded > 0) {
      ElMessage.success(`已纳入 ${succeeded}/${total} 只股票`)
    } else {
      ElMessage.warning(`全部 ${total} 只已在关注列表中`)
    }
    selectedRows.value = []
    selectedIds.value = []
    await loadStocks()
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    batchPromoting.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadChannel(), loadStocks()])
})
</script>

<style scoped>
.channel-detail {
  min-height: 200px;
}

.meta {
  margin-bottom: 10px;
}

.stocks-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.stocks-section__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
</style>
