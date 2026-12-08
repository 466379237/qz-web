<!--
 * Strategies 战法管理页
 * 战法全生命周期管理：新增/编辑/删除/启停 + 绩效统计（实时聚合交易轮次）
 * 写操作后 invalidate strategy store，实现与投资意向界面维度联动
-->
<template>
  <ListPage title="战法管理">
    <template #toolbar>
      <el-button type="primary" size="small" @click="handleCreate">新增战法</el-button>
      <el-button type="success" size="small" :disabled="selectedRowsRef.length < 2" @click="handleCompare">批量测试对比</el-button>
    </template>

    <template #table>
      <el-table
        v-loading="loadingRef"
        :data="mergedRows"
        size="small"
        stripe
        :row-key="(row: any) => row.id"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="42" />
        <el-table-column label="战法名称" min-width="150">
          <template #default="{ row }">
            <span class="strategy-page__name">{{ row.strategyName }}</span>
            <el-tag v-if="row.isBuiltin" size="small" type="info" effect="plain" class="strategy-page__name-tag">内置</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关键指标" min-width="180">
          <template #default="{ row }">
            <template v-if="row.indicators.length">
              <el-tag v-for="tag in row.indicators" :key="tag" size="small" type="info" effect="plain" class="strategy-page__tag">{{ tag }}</el-tag>
            </template>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="启用" width="70" align="center">
          <template #default="{ row }">
            <el-switch
              :model-value="row.enabled"
              :loading="row.statusLoading"
              @change="(v: any) => handleToggle(row, !!v)"
            />
          </template>
        </el-table-column>
        <el-table-column label="轮次(进行/平仓)" width="130" align="center">
          <template #default="{ row }">
            {{ row.roundCount }} / {{ row.closedRoundCount }}
          </template>
        </el-table-column>
        <el-table-column label="总盈利" width="110" align="right">
          <template #default="{ row }">
            <span :class="row.totalProfitAmount > 0 ? 'up' : ''">{{ formatMoney(row.totalProfitAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="总亏损" width="110" align="right">
          <template #default="{ row }">
            <span :class="row.totalLossAmount < 0 ? 'down' : ''">{{ formatMoney(row.totalLossAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="胜率" width="80" align="right">
          <template #default="{ row }">{{ row.winRate.toFixed(1) }}%</template>
        </el-table-column>
        <el-table-column label="盈亏比" width="80" align="right">
          <template #default="{ row }">{{ row.profitLossRatio != null ? row.profitLossRatio.toFixed(2) : '-' }}</template>
        </el-table-column>
        <el-table-column prop="description" label="描述" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.description || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="success" size="small" @click="handleTest(row)">测试</el-button>
            <el-button link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button
              link
              type="danger"
              size="small"
              :disabled="row.isBuiltin"
              :title="row.isBuiltin ? '内置战法不可删除' : ''"
              @click="handleDelete(row)"
            >删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </template>

    <template #dialog>
      <StrategiesDialog
        v-model="dialogVisibleRef"
        :is-edit="isEditRef"
        :initial-data="editingRef"
        @confirm="handleConfirm"
      />
      <StrategyTestDialog v-model="singleTestVisibleRef" mode="single" :strategies="singleTestStrategiesRef" />
      <StrategyTestDialog v-model="compareTestVisibleRef" mode="compare" :strategies="compareTestStrategiesRef" />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import ListPage from '@/components/base/ListPage.vue'
import StrategiesDialog from './StrategiesDialog.vue'
import StrategyTestDialog from './StrategyTestDialog.vue'
import {
  getStrategies,
  createStrategy,
  updateStrategy,
  deleteStrategy,
  toggleStrategyStatus,
  getStrategyPerformance,
} from '@/api/strategy'
import type { StrategyItem, StrategyPerformanceItem } from '@/types/strategy'
import { isBuiltinStrategyKey } from '@/constants/strategy'
import { useStrategyStore } from '@/stores/strategy'
import { formatMoney } from '@/utils/format'

defineOptions({ name: 'InvestmentStrategies' })

const strategyStore = useStrategyStore()

const loadingRef = ref(false)
const listRef = ref<StrategyItem[]>([])
const perfMapRef = ref<Map<number, StrategyPerformanceItem>>(new Map())
const dialogVisibleRef = ref(false)
const isEditRef = ref(false)
const editingRef = ref<StrategyItem | null>(null)

/** 战法测试：单测 / 批量对比 */
const selectedRowsRef = ref<StrategyItem[]>([])
const singleTestVisibleRef = ref(false)
const singleTestStrategiesRef = ref<StrategyItem[]>([])
const compareTestVisibleRef = ref(false)
const compareTestStrategiesRef = ref<StrategyItem[]>([])
/** 列表行：战法元数据 + 绩效统计合并（无绩效时给默认值） */
interface MergedStrategyRow extends StrategyItem {
  isBuiltin: boolean
  statusLoading: boolean
  roundCount: number
  closedRoundCount: number
  totalProfitAmount: number
  totalLossAmount: number
  winRate: number
  profitLossRatio: number | null
}

const mergedRows = computed<MergedStrategyRow[]>(() =>
  listRef.value.map((s) => {
    const perf = perfMapRef.value.get(s.id)
    return {
      ...s,
      isBuiltin: isBuiltinStrategyKey(s.strategyKey),
      statusLoading: false,
      roundCount: perf?.roundCount ?? 0,
      closedRoundCount: perf?.closedRoundCount ?? 0,
      totalProfitAmount: perf?.totalProfitAmount ?? 0,
      totalLossAmount: perf?.totalLossAmount ?? 0,
      winRate: perf?.winRate ?? 0,
      profitLossRatio: perf?.profitLossRatio ?? null,
    }
  }),
)

onMounted(fetchAll)
/** 拉取战法列表 + 绩效统计 */
async function fetchAll() {
  loadingRef.value = true
  try {
    const [listRes, perfRes] = await Promise.all([
      getStrategies(),
      getStrategyPerformance(),
    ])
    listRef.value = listRes.data || []
    perfMapRef.value = new Map((perfRes.data || []).map((p) => [p.strategyId, p]))
  } catch (e: any) {
    ElMessage.error(e?.message || '加载战法数据失败')
  } finally {
    loadingRef.value = false
  }
}

function handleCreate() {
  isEditRef.value = false
  editingRef.value = null
  dialogVisibleRef.value = true
}

function handleEdit(row: StrategyItem) {
  isEditRef.value = true
  editingRef.value = row
  dialogVisibleRef.value = true
}

function handleSelectionChange(rows: StrategyItem[]) {
  selectedRowsRef.value = rows
}
/** 单战法测试 */
function handleTest(row: StrategyItem) {
  compareTestVisibleRef.value = false
  singleTestStrategiesRef.value = [row]
  singleTestVisibleRef.value = true
}
/** 多战法批量对比 */
function handleCompare() {
  if (selectedRowsRef.value.length < 2) {
    ElMessage.warning('请至少选择 2 个战法')
    return
  }
  singleTestVisibleRef.value = false
  compareTestStrategiesRef.value = [...selectedRowsRef.value]
  compareTestVisibleRef.value = true
}

/** 弹窗确认：新增 or 编辑（enabled 变化时额外调用启停接口） */
async function handleConfirm(data: { strategyName: string; description?: string; indicators?: string[]; enabled?: boolean }) {
  try {
    if (isEditRef.value && editingRef.value) {
      const id = editingRef.value.id
      const enabledChanged = data.enabled != null && data.enabled !== editingRef.value.enabled
      // 启停单独走 patch 接口，编辑仅更新名称/描述/指标
      const { enabled: _enabled, ...dto } = data
      await updateStrategy(id, dto)
      if (enabledChanged) await toggleStrategyStatus(id, data.enabled!)
      ElMessage.success('战法已更新')
    } else {
      await createStrategy(data)
      ElMessage.success('战法已创建，启用后自动同步到 AI 分析与投资意向维度')
    }
    dialogVisibleRef.value = false
    strategyStore.invalidate()
    await fetchAll()
  } catch (e: any) {
    ElMessage.error(e?.message || '保存战法失败')
  }
}

/** 启停切换 */
async function handleToggle(row: MergedStrategyRow, enabled: boolean) {
  row.statusLoading = true
  try {
    await toggleStrategyStatus(row.id, enabled)
    row.enabled = enabled
    ElMessage.success(`战法已${enabled ? '启用' : '停用'}`)
    strategyStore.invalidate()
  } catch (e: any) {
    ElMessage.error(e?.message || '操作失败')
  } finally {
    row.statusLoading = false
  }
}

/** 删除战法（内置战法前端禁用，后端同样拦截） */
async function handleDelete(row: MergedStrategyRow) {
  try {
    await ElMessageBox.confirm(
      `确定删除战法「${row.strategyName}」吗？关联的交易轮次将解除归因但保留盈亏数据。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await deleteStrategy(row.id)
    ElMessage.success('战法已删除')
    strategyStore.invalidate()
    await fetchAll()
  } catch (e: any) {
    ElMessage.error(e?.message || '删除战法失败')
  }
}
</script>

<style scoped>
.strategy-page__name {
  font-weight: 600;
}

.strategy-page__name-tag {
  margin-left: 6px;
}

.strategy-page__tag {
  margin-right: 4px;
}

.up {
  color: var(--rise);
  font-weight: 600;
}

.down {
  color: var(--fall);
  font-weight: 600;
}
</style>
