<!--
 * StockDetail 股池详情页
 * 展示股票信息、编辑元数据、管理轮次记录
-->
<template>
  <div class="stock-detail">
    <!-- 顶部操作栏 -->
    <div class="page-header">
      <el-button @click="goBack" :icon="ArrowLeft">返回</el-button>
      <h2 class="page-title">{{ stockName }} ({{ stockCode }})</h2>
    </div>

    <div v-loading="loading" class="collapse-group">
      <!-- 股票信息 -->
      <BaseCard title="股票信息" body-padding="20px" class="collapse-group__item">
        <div class="detail-grid">
          <div class="detail-item">
            <span class="label">证券代码</span>
            <span class="value">{{ item?.stockCode || '-' }}</span>
          </div>
          <div class="detail-item">
            <span class="label">证券名称</span>
            <span class="value">{{ item?.stockName || '-' }}</span>
          </div>
          <div class="detail-item">
            <span class="label">本轮次数</span>
            <span class="value">{{ (item?.version ?? 0) + 1 }}</span>
          </div>
          <div class="detail-item">
            <span class="label">持仓数量</span>
            <span class="value">{{ item?.quantity ?? '-' }}</span>
          </div>
          <div class="detail-item">
            <span class="label">成本价</span>
            <span class="value">{{ formatMoney(item?.costPrice) }}</span>
          </div>
          <div class="detail-item">
            <span class="label">最新价</span>
            <span class="value">{{ formatMoney(item?.latestPrice) }}</span>
          </div>
          <div class="detail-item">
            <span class="label">市值</span>
            <span class="value">{{ formatMoney(item?.marketValue) }}</span>
          </div>
          <div class="detail-item">
            <span class="label">盈亏</span>
            <span class="value" :class="pnlClass">
              {{ formatMoney(item?.unrealizedPnl) }}
              <span v-if="item?.pnlRatio != null">({{ formatPercent(item.pnlRatio) }})</span>
            </span>
          </div>
          <div class="detail-item">
            <span class="label">最高盈利</span>
            <span class="value">{{ formatMoney(item?.highestProfit) }}</span>
          </div>
          <div class="detail-item">
            <span class="label">最高价</span>
            <span class="value">{{ formatMoney(item?.highestPrice) }}</span>
          </div>
          <div class="detail-item">
            <span class="label">当前跌落</span>
            <span class="value down">{{ item?.currentDrawdown != null ? `${item.currentDrawdown}%` : '-' }}</span>
          </div>
          <div class="detail-item">
            <span class="label">危险等级</span>
            <el-tag :type="dangerTagType" size="small">{{ dangerLabel }}</el-tag>
          </div>
        </div>
      </BaseCard>

      <!-- 编辑信息 -->
      <BaseCard title="编辑信息" body-padding="20px" class="collapse-group__item">
        <BaseForm
          ref="formRef"
          :fields="editFields"
          :model="editForm"
          :rules="editRules"
          label-width="100px"
          size="small"
        />
        <div style="margin-top: 12px;">
          <el-button type="primary" @click="handleSaveEdit" :loading="editSaving">保存</el-button>
        </div>
      </BaseCard>

      <!-- 轮次记录 -->
      <BaseCard title="轮次记录" body-padding="20px" class="collapse-group__item">
        <template #header>
          <el-button size="small" type="primary" @click="addDialogVisible = true">+ 添加记录</el-button>
        </template>
        <el-table :data="roundRecords" stripe size="small" style="width: 100%; margin-bottom: 16px;" max-height="300">
          <el-table-column prop="roundNumber" label="轮次" width="80" align="center">
            <template #default="{ row }">
              第{{ row.roundNumber }}轮
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="原因" min-width="160">
            <template #default="{ row }">
              <span v-if="!editingRecord || editingRecord.id !== row.id">{{ row.reason || '-' }}</span>
              <el-input v-else v-model="editRoundForm.reason" size="small" placeholder="输入原因" />
            </template>
          </el-table-column>
          <el-table-column prop="note" label="备注" min-width="160">
            <template #default="{ row }">
              <span v-if="!editingRecord || editingRecord.id !== row.id">{{ row.note || '-' }}</span>
              <el-input v-else v-model="editRoundForm.note" size="small" placeholder="输入备注" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="140" align="center">
            <template #default="{ row }">
              <template v-if="editingRecord?.id !== row.id">
                <el-button size="small" type="primary" link @click="startEditRound(row)">编辑</el-button>
                <el-button size="small" type="danger" link @click="handleDeleteRound(row)">删除</el-button>
              </template>
              <template v-else>
                <el-button size="small" type="primary" link @click="confirmEditRound" :loading="roundSaving">保存</el-button>
                <el-button size="small" link @click="cancelEditRound">取消</el-button>
              </template>
            </template>
          </el-table-column>
        </el-table>
      </BaseCard>
    </div>

    <!-- 添加轮次记录弹窗 -->
    <AddRoundRecordDialog
      v-model="addDialogVisible"
      :stock-code="stockCode"
      :round-options="roundOptions"
      @success="handleRoundAdded"
    />

    <!-- 删除轮次记录确认弹窗 -->
    <ConfirmDialog
      v-model="deleteDialogVisible"
      title="确认删除"
      :message="deleteMessage"
      confirm-text="删除"
      @confirm="handleDeleteRoundConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { BaseCard, BaseForm, ConfirmDialog } from '@/components/base'
import { formatMoney, formatPercent } from '@/utils/format'
import type { StockPoolItem, StockRoundRecord } from '@/types'
import {
  getStockPoolByCode,
  updateStockPool,
  getRoundRecords,
  updateRoundRecord,
  deleteRoundRecord,
} from '@/api/stockPool'
import AddRoundRecordDialog from './AddRoundRecordDialog.vue'

const route = useRoute()
const router = useRouter()
const stockCode = route.params.stockCode as string

const loading = ref(true)
const item = ref<StockPoolItem | null>(null)
const stockName = ref('')

/* ========== 加载数据 ========== */

async function loadData() {
  loading.value = true
  try {
    const [poolRes, recordsRes] = await Promise.all([
      getStockPoolByCode(stockCode),
      getRoundRecords(stockCode),
    ])
    item.value = poolRes.data
    stockName.value = poolRes.data.stockName || ''
    roundRecords.value = recordsRes.data || []
    // 同步编辑表单
    syncEditForm(poolRes.data)
  } catch {
    ElMessage.error('加载数据失败')
  } finally {
    loading.value = false
  }
}

onMounted(loadData)

/* ========== 股票信息展示 ========== */

const pnlClass = computed(() => {
  const pnl = item.value?.unrealizedPnl
  if (pnl == null) return ''
  return pnl >= 0 ? 'up' : 'down'
})

const dangerTagType = computed(() => {
  if (item.value?.dangerLevel === 'danger') return 'danger'
  if (item.value?.dangerLevel === 'warning') return 'warning'
  return 'success'
})

const dangerLabel = computed(() => {
  if (item.value?.dangerLevel === 'danger') return '危险'
  if (item.value?.dangerLevel === 'warning') return '注意'
  return '安全'
})

/* ========== 编辑表单 ========== */

const editForm = reactive({
  warningLine: undefined as number | undefined,
  withdrawalLine: undefined as number | undefined,
  stockStatus: '持有' as string,
  industry: '',
  stockSource: '',
  note: '',
})
const formRef = ref()

/** 编辑信息字段配置 */
const editFields = [
  { prop: 'warningLine', label: '警戒线(%)', type: 'number', min: 0, max: 50, precision: 2, step: 0.5, width: '160px' },
  { prop: 'withdrawalLine', label: '撤离线(%)', type: 'number', min: 0, max: 50, precision: 2, step: 0.5, width: '160px' },
  { prop: 'stockStatus', label: '持股状态', type: 'select', width: '140px',
    options: [
      { label: '持有', value: '持有' },
      { label: '试探', value: '试探' },
      { label: '稳定', value: '稳定' },
      { label: '紧急', value: '紧急' },
      { label: '撤离', value: '撤离' },
    ],
  },
  { prop: 'industry', label: '行业', type: 'input', placeholder: '所属行业' },
  { prop: 'stockSource', label: '股票来源', type: 'select', dictKey: 'stock_source', placeholder: '选择股票来源' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '备注信息' },
]
const editSaving = ref(false)

const editRules = {}

function syncEditForm(data: StockPoolItem) {
  editForm.warningLine = data.warningLine
  editForm.withdrawalLine = data.withdrawalLine
  editForm.stockStatus = data.stockStatus || '持有'
  editForm.industry = data.industry || ''
  editForm.stockSource = data.stockSource || ''
  editForm.note = data.note || ''
}

async function handleSaveEdit() {
  editSaving.value = true
  try {
    await updateStockPool(item.value!.id, {
      warningLine: editForm.warningLine,
      withdrawalLine: editForm.withdrawalLine,
      stockStatus: editForm.stockStatus,
      industry: editForm.industry || undefined,
      stockSource: editForm.stockSource || undefined,
      note: editForm.note || undefined,
    })
    ElMessage.success('保存成功')
    await loadData()
  } catch {
    ElMessage.error('保存失败')
  } finally {
    editSaving.value = false
  }
}

/* ========== 轮次记录 ========== */

const roundRecords = ref<StockRoundRecord[]>([])

// 添加轮次记录弹窗
const addDialogVisible = ref(false)

// 轮次下拉选项（取当前版本和已有记录中最大的轮次号）
const roundOptions = computed(() => {
  const currentVersion = item.value?.version ?? 0
  const maxRecordRound = Math.max(...roundRecords.value.map(r => r.roundNumber), 0)
  const max = Math.max(currentVersion, maxRecordRound)
  const options = []
  for (let i = 1; i <= Math.max(max, 1); i++) {
    options.push(i)
  }
  return options
})

/** 添加成功后刷新列表 */
async function handleRoundAdded() {
  const res = await getRoundRecords(stockCode)
  roundRecords.value = res.data || []
}

// 编辑轮次记录
const editingRecord = ref<StockRoundRecord | null>(null)
const editRoundForm = reactive({ reason: '', note: '' })
const roundSaving = ref(false)

function startEditRound(row: StockRoundRecord) {
  editingRecord.value = row
  editRoundForm.reason = row.reason || ''
  editRoundForm.note = row.note || ''
}

function cancelEditRound() {
  editingRecord.value = null
  editRoundForm.reason = ''
  editRoundForm.note = ''
}

async function confirmEditRound() {
  if (!editingRecord.value) return
  roundSaving.value = true
  try {
    await updateRoundRecord(editingRecord.value.id, {
      reason: editRoundForm.reason || undefined,
      note: editRoundForm.note || undefined,
    })
    ElMessage.success('更新成功')
    editingRecord.value = null
    const res = await getRoundRecords(stockCode)
    roundRecords.value = res.data || []
  } catch {
    ElMessage.error('更新失败')
  } finally {
    roundSaving.value = false
  }
}

/** 删除轮次记录 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<StockRoundRecord | null>(null)
const deleteMessage = ref('')

function handleDeleteRound(row: StockRoundRecord) {
  deleteTarget.value = row
  deleteMessage.value = `确定删除第${row.roundNumber}轮的记录吗？`
  deleteDialogVisible.value = true
}

async function handleDeleteRoundConfirm() {
  if (!deleteTarget.value) return
  try {
    await deleteRoundRecord(deleteTarget.value.id)
    ElMessage.success('已删除')
    const res = await getRoundRecords(stockCode)
    roundRecords.value = res.data || []
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/* ========== 导航 ========== */

function goBack() {
  router.push({ name: 'StockPool' })
}
</script>

<style scoped>
.stock-detail { padding: 16px; }
.page-header { display: flex; align-items: center; gap: 16px; margin-bottom: 16px; }
.page-title { font-size: 20px; font-weight: 600; margin: 0; }

/* collapse 堆叠组：整个组带一个外边框 + 圆角 */
.collapse-group {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-card);
}
/* 每个 BaseCard 去掉自身的 el-card 边框和圆角 */
.collapse-group__item { margin-bottom: 0; }
.collapse-group__item:deep(.el-card) {
  border: none;
  border-radius: 0;
  box-shadow: none;
}
/* 相邻项之间用 border-top 做分割线 */
.collapse-group__item + .collapse-group__item {
  border-top: 1px solid var(--border);
}

.detail-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
.detail-item { display: flex; flex-direction: column; gap: 4px; }
.detail-item .label { font-size: 13px; color: var(--text-secondary); }
.detail-item .value { font-size: 15px; font-weight: 500; }
.up { color: var(--danger); }
.down { color: var(--success); }
</style>
