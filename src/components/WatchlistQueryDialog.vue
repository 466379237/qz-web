<!--
 * WatchlistQueryDialog 关注列表查询弹框
 * 公共组件，查询展示关注列表数据，支持复制内容
-->
<template>
  <el-dialog
    v-model="visible"
    title="关注股票"
    width="700px"
    :close-on-click-modal="false"
    draggable
    @close="handleClose"
  >
    <div class="watchlist-query">
      <!-- 加载中状态 -->
      <div v-if="loading" class="watchlist-loading">
        <el-skeleton :rows="5" animated />
      </div>

      <!-- 空状态 -->
      <el-empty v-else-if="list.length === 0" description="暂无关注股票" />

      <!-- 数据表格 -->
      <el-table
        v-else
        :data="list"
        border
        stripe
        size="small"
        style="width: 100%"
        max-height="400px"
      >
        <el-table-column prop="stockCode" label="股票代码" width="100" />
        <el-table-column prop="stockName" label="股票名称" width="120" />
        <el-table-column prop="source" label="来源" width="90">
          <template #default="{ row }">
            <el-tag :type="row.source === 'SIGNAL' ? 'warning' : 'info'" size="small">
              {{ row.source === 'SIGNAL' ? '信号' : '手动' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="110">
          <template #default="{ row }">
            <el-tag
              :type="statusTagType(row.status)"
              size="small"
            >
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="note" label="备注" min-width="140" show-overflow-tooltip />
        <el-table-column prop="createdAt" label="添加时间" width="170">
          <template #default="{ row }">
            {{ formatTime(row.createdAt) }}
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 底部按钮：复制 -->
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button type="primary" @click="handleCopy" :disabled="list.length === 0">
        复制
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getWatchlist } from '@/api/watchlist'
import type { WatchlistItem } from '@/types'

const props = defineProps<{
  modelValue: boolean
  filterStockCode?: string
  filterStatus?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
})

const loading = ref(false)
const list = ref<WatchlistItem[]>([])

/** 弹框打开时加载数据 */
watch(() => props.modelValue, async (val) => {
  if (!val) return
  loading.value = true
  try {
    const params: { status?: string; stockCode?: string } = {}
    if (props.filterStatus) params.status = props.filterStatus
    if (props.filterStockCode) params.stockCode = props.filterStockCode

    const res = await getWatchlist(params)
    list.value = (res.data || []) as any[]
  } catch {
    ElMessage.error('获取关注列表失败')
    list.value = []
  } finally {
    loading.value = false
  }
})

function handleClose() {
  visible.value = false
}

/** 状态标签样式映射 */
function statusTagType(status: string): string {
  switch (status) {
    case 'WATCHING': return 'info'
    case 'HOLDING': return 'success'
    case 'PAST_HOLDING': return 'warning'
    default: return 'info'
  }
}

/** 状态中文标签映射 */
function statusLabel(status: string): string {
  switch (status) {
    case 'WATCHING': return '关注中'
    case 'HOLDING': return '已持有'
    case 'PAST_HOLDING': return '曾持有'
    default: return status
  }
}

/** 格式化时间 */
function formatTime(timeStr: string): string {
  if (!timeStr) return '-'
  // 只保留日期部分 "2026-07-22"
  return timeStr.substring(0, 10)
}

/** 生成复制文本：表格按行格式化 */
function generateCopyText(): string {
  const header = '股票代码 | 股票名称 | 来源 | 状态 | 备注 | 添加时间'
  const divider = '-'.repeat(header.length)
  const rows = list.value.map(item => {
    const source = item.source === 'SIGNAL' ? '信号' : '手动'
    const status = statusLabel(item.status)
    const date = formatTime(item.createdAt)
    const note = item.note || '-'
    return `${item.stockCode} | ${item.stockName} | ${source} | ${status} | ${note} | ${date}`
  })
  return [header, divider, ...rows].join('\n')
}

/** 复制到剪贴板 */
async function handleCopy() {
  try {
    const text = generateCopyText()
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制到剪贴板')
  } catch {
    ElMessage.error('复制失败，请手动选择复制')
  }
}
</script>

<style scoped>
.watchlist-query {
  min-height: 100px;
}
.watchlist-loading {
  padding: 10px;
}
</style>
