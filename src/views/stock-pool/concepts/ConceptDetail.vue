<!--
 * 概念板块详情 — 维护成分股（代码/名称/备注，无行情字段）
-->
<template>
  <div class="concept-detail" v-loading="loading">
    <BaseCard v-if="board" :title="board.name" body-padding="8px 10px">
      <template #header>
        <el-button size="small" @click="goBack">返回列表</el-button>
        <el-button type="primary" size="small" @click="handleAddStock" style="margin-left: 8px;">+ 添加成分股</el-button>
      </template>

      <el-descriptions :column="2" border size="small" class="meta">
        <el-descriptions-item label="概念名称">{{ board.name }}</el-descriptions-item>
        <el-descriptions-item label="成分数">{{ stocks.length }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ board.remark || '-' }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{ formatDateTime(board.updatedAt) }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDateTime(board.createdAt) }}</el-descriptions-item>
      </el-descriptions>

      <div class="stocks-section">
        <h3 class="stocks-section__title">成分股</h3>
        <BaseTable
          :columns="columns"
          :data="stocks"
          :loading="stocksLoading"
          stripe
          show-actions
          :action-width="140"
          :show-pagination="false"
        >
          <template #col-stockName="{ row }">
            <span class="stock-cell">
              <span class="stock-name">{{ row.stockName }}</span>
              <span class="stock-code">{{ row.stockCode }}</span>
            </span>
          </template>
          <template #action="{ row }">
            <el-button size="small" type="primary" link @click="handleEditStock(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDeleteStock(row)">删除</el-button>
          </template>
        </BaseTable>
      </div>
    </BaseCard>

    <BaseCard v-else-if="!loading" title="概念板块详情">
      <el-empty description="概念不存在或已删除" />
    </BaseCard>
  </div>

  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteStockConfirm"
  />

  <EditDialog
    v-model="stockDialogVisible"
    :title="editingStockId ? '编辑成分股' : '添加成分股'"
    width="460px"
    submit-text="确定"
    :submitting="stockSaving"
    :fields="stockFields"
    :model="stockForm"
    :rules="stockRules"
    @confirm="handleStockConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'StockPoolConceptDetail' })

import { ref, reactive, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { BaseCard, BaseTable, ConfirmDialog, EditDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import {
  getConceptBoardById,
  getConceptBoardStocks,
  addConceptBoardStock,
  updateConceptBoardStock,
  deleteConceptBoardStock,
} from '@/api/conceptBoard'
import type { ConceptBoardItem, ConceptBoardStockItem } from '@/types'
import { formatDateTime } from '@/utils/format'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const stocksLoading = ref(false)
const board = ref<ConceptBoardItem | null>(null)
const stocks = ref<ConceptBoardStockItem[]>([])

const columns: ColumnConfig[] = [
  { prop: 'stockName', label: '股票名称', minWidth: 140 },
  { prop: 'note', label: '备注', minWidth: 200, formatter: (row) => row.note || '-' },
]

function conceptId(): number | null {
  const raw = route.query.id
  const id = parseInt(String(raw || ''), 10)
  return Number.isFinite(id) && id > 0 ? id : null
}

async function loadBoard() {
  const id = conceptId()
  if (!id) {
    board.value = null
    return
  }
  loading.value = true
  try {
    const res = await getConceptBoardById(id)
    board.value = res.data
  } catch {
    board.value = null
  } finally {
    loading.value = false
  }
}

async function loadStocks() {
  const id = conceptId()
  if (!id) {
    stocks.value = []
    return
  }
  stocksLoading.value = true
  try {
    const res = await getConceptBoardStocks(id)
    stocks.value = res.data || []
  } catch {
    stocks.value = []
  } finally {
    stocksLoading.value = false
  }
}

function goBack() {
  router.push({ name: 'StockPoolConcepts' })
}

/** 成分股表单 */
const stockDialogVisible = ref(false)
const stockSaving = ref(false)
const editingStockId = ref<number | null>(null)
const stockForm = reactive({
  stockCode: '',
  stockName: '',
  note: '',
})
const stockFields: FieldConfig[] = [
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '股票代码' },
  { prop: 'stockName', label: '股票名称', type: 'input', placeholder: '股票名称' },
  { prop: 'note', label: '备注', type: 'textarea', placeholder: '可选备注' },
]
const stockRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
}

function handleAddStock() {
  editingStockId.value = null
  stockForm.stockCode = ''
  stockForm.stockName = ''
  stockForm.note = ''
  stockDialogVisible.value = true
}

function handleEditStock(row: ConceptBoardStockItem) {
  editingStockId.value = row.id
  stockForm.stockCode = row.stockCode
  stockForm.stockName = row.stockName
  stockForm.note = row.note || ''
  stockDialogVisible.value = true
}

async function handleStockConfirm() {
  const id = conceptId()
  if (!id) return
  stockSaving.value = true
  try {
    const payload = {
      stockCode: stockForm.stockCode.trim(),
      stockName: stockForm.stockName.trim(),
      note: stockForm.note.trim() || undefined,
    }
    if (editingStockId.value) {
      await updateConceptBoardStock(id, editingStockId.value, payload)
      ElMessage.success('更新成功')
    } else {
      await addConceptBoardStock(id, payload)
      ElMessage.success('添加成功')
    }
    stockDialogVisible.value = false
    await Promise.all([loadBoard(), loadStocks()])
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    stockSaving.value = false
  }
}

/** 删除成分股 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<ConceptBoardStockItem | null>(null)
const deleteMessage = ref('')

function handleDeleteStock(row: ConceptBoardStockItem) {
  deleteTarget.value = row
  deleteMessage.value = `确定移除成分股「${row.stockName}（${row.stockCode}）」吗？`
  deleteDialogVisible.value = true
}

async function handleDeleteStockConfirm() {
  const id = conceptId()
  if (!id || !deleteTarget.value) return
  try {
    await deleteConceptBoardStock(id, deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
    await Promise.all([loadBoard(), loadStocks()])
  } catch {
    /* 错误已由 request 拦截器提示 */
  }
}

onMounted(async () => {
  await Promise.all([loadBoard(), loadStocks()])
})
</script>

<style scoped>
.concept-detail {
  min-height: 200px;
}

.meta {
  margin-bottom: 10px;
}

.stocks-section__title {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 600;
}
</style>
