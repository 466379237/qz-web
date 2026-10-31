<!--
 * 做T 监听名单区块（列表页「/records/do-t」内展示）
 * 维护「准备做T」但当日还没有做T记录的股票；P0 只落名单，现价/涨跌待 P1 行情接入。
-->
<template>
  <div class="dot-watch">
    <div class="dot-watch__header">
      <div class="dot-watch__title">
        <span>监听名单</span>
        <el-tag size="small" type="info">{{ totalRef }}/{{ maxRef }}</el-tag>
      </div>
      <div class="dot-watch__hint">准备做T的股票即使没有做T记录也会纳入监听池；P0 暂无行情</div>
    </div>

    <el-table
      v-loading="loadingRef"
      :data="listRef"
      size="small"
      stripe
      class="dot-watch__table"
      row-key="id"
    >
      <el-table-column label="股票" min-width="140">
        <template #default="{ row }">
          <div class="dot-watch__stock">
            <span class="dot-watch__name">{{ row.stockName }}</span>
            <span class="dot-watch__code">{{ row.stockCode }}</span>
          </div>
        </template>
      </el-table-column>

      <el-table-column prop="note" label="备注" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.note || '-' }}</template>
      </el-table-column>

      <el-table-column label="目标买入价" width="110" align="right">
        <template #default="{ row }">
          <span class="num">{{ row.targetPrice == null ? '-' : formatPrice(row.targetPrice, row.stockCode) }}</span>
        </template>
      </el-table-column>

      <el-table-column label="今日做T" width="96">
        <template #default="{ row }">
          <el-tag size="small" :type="row.hasTodayRecord ? 'success' : 'info'">
            {{ row.hasTodayRecord ? '已做T' : '未做T' }}
          </el-tag>
        </template>
      </el-table-column>

      <el-table-column label="现价 / 涨跌" width="100">
        <template #default>
          <span class="dot-watch__pending" title="待接入行情（P1）">-</span>
        </template>
      </el-table-column>

      <el-table-column label="操作" width="120" fixed="right">
        <template #default="{ row }">
          <el-button size="small" type="primary" link @click="openEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" link @click="handleRemove(row)">移除</el-button>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty :image-size="60" description="还没有监听股票，添加后准备做T时也能被盯住" />
      </template>
    </el-table>

    <DoTWatchDialog v-model="dialogVisible" :item="editItemRef" @success="handleSuccess" />
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTWatchList' })

import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { deleteDoTWatch, getDoTWatchlist } from '@/api/doT'
import DoTWatchDialog from './DoTWatchDialog.vue'
import { formatPrice } from '@/utils/format'
import type { DoTWatchItem } from '@/types/doT'

/**
 * 对外能力：
 *   - openAdd()：页面顶部「添加监听」按钮调用
 *   - reload()：外部需要刷新名单时调用
 * 事件：changed —— 新增/编辑/移除成功后触发，供页面刷新列表与统计
 */
const emit = defineEmits<{ changed: [] }>()

const loadingRef = ref(false)
const listRef = ref<DoTWatchItem[]>([])
const totalRef = ref(0)
const maxRef = ref(50)

const dialogVisible = ref(false)
const editItemRef = ref<DoTWatchItem | null>(null)

async function load() {
  loadingRef.value = true
  try {
    const res = await getDoTWatchlist()
    if (res.code !== 0) {
      listRef.value = []
      return
    }
    listRef.value = res.data?.list ?? []
    totalRef.value = res.data?.total ?? 0
    maxRef.value = res.data?.max ?? 50
  } catch {
    listRef.value = []
  } finally {
    loadingRef.value = false
  }
}

function openAdd() {
  editItemRef.value = null
  dialogVisible.value = true
}

function openEdit(row: DoTWatchItem) {
  editItemRef.value = row
  dialogVisible.value = true
}

async function handleRemove(row: DoTWatchItem) {
  try {
    await ElMessageBox.confirm(
      `确定从监听名单中移除「${row.stockName || row.stockCode}」吗？`,
      '移除监听',
      { type: 'warning', confirmButtonText: '移除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }

  const res = await deleteDoTWatch(row.id)
  if (res.code !== 0) {
    ElMessage.error(res.message || '移除失败，请稍后重试')
    return
  }
  ElMessage.success('已移除监听股票')
  await load()
  emit('changed')
}

function handleSuccess() {
  load()
  emit('changed')
}

onMounted(load)

defineExpose({ openAdd, reload: load })
</script>

<style scoped>
.dot-watch {
  padding: 10px 12px;
  margin-bottom: 10px;
  background: var(--bg-elevated, var(--bg-secondary));
  border: 1px solid var(--border-color);
  border-radius: 6px;
}

.dot-watch__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.dot-watch__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
}

.dot-watch__hint {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-watch__stock {
  display: flex;
  flex-direction: column;
  line-height: 1.4;
}

.dot-watch__name {
  font-size: 13px;
  font-weight: 600;
}

.dot-watch__code {
  font-size: 11px;
  color: var(--text-tertiary);
}

.dot-watch__pending {
  color: var(--text-tertiary);
}
</style>
