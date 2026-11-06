<!--
 * 渠道商管理列表
 * 维护渠道商信息及其股票；股票可纳入关注股票列表
-->
<template>
  <ListPage title="渠道商管理">
    <template #toolbar>
      <el-button type="primary" size="small" @click="handleAdd">+ 新建渠道商</el-button>
    </template>

    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <template #table>
      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        stripe
        show-actions
        :action-width="240"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="page = $event; fetchList()"
        @size-change="handleSizeChange"
      >
        <!-- 启用状态：开关切换 -->
        <template #col-enabled="{ row }">
          <el-switch
            :model-value="row.enabled"
            size="small"
            @change="(val: boolean) => handleToggleEnabled(row, val)"
          />
        </template>
        <!-- 盈亏：红色=盈利，绿色=亏损（A股配色） -->
        <template #col-currentPnl="{ row }">
          <span :style="{ color: pnlColor(row.currentPnl) }">{{ formatPnl(row.currentPnl) }}</span>
        </template>
        <template #col-realizedPnl="{ row }">
          <span :style="{ color: pnlColor(row.realizedPnl) }">{{ formatPnl(row.realizedPnl) }}</span>
        </template>
        <template #col-totalPnl="{ row }">
          <span :style="{ color: pnlColor(row.totalPnl), fontWeight: 'bold' }">{{ formatPnl(row.totalPnl) }}</span>
        </template>
        <template #col-updatedAt="{ row }">
          {{ formatDateTime(row.updatedAt) }}
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleDetail(row)">股票管理</el-button>
          <el-button size="small" type="primary" link @click="handleEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>
  </ListPage>

  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteConfirm"
  />

  <EditDialog
    v-model="formDialogVisible"
    :title="editingId ? '编辑渠道商' : '新建渠道商'"
    width="500px"
    :columns="1"
    submit-text="确定"
    :submitting="formSaving"
    :fields="formFields"
    :model="formModel"
    :rules="formRules"
    @confirm="handleFormConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentChannels' })

import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ListPage, SearchBar, BaseTable, ConfirmDialog, EditDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import {
  getChannelList,
  createChannel,
  updateChannel,
  deleteChannel,
  toggleChannel,
} from '@/api/channel'
import type { ChannelItem } from '@/types'
import { formatDateTime } from '@/utils/format'

const router = useRouter()

/** 格式化盈亏金额：+前缀正数，-前缀负数，0 显示为 0.00 */
function formatPnl(val: number): string {
  if (!val) return '0.00'
  const rounded = Math.round(val * 100) / 100
  return rounded > 0 ? `+${rounded.toFixed(2)}` : rounded.toFixed(2)
}

/** A股配色：盈利红色，亏损绿色，持平灰色 */
function pnlColor(val: number): string {
  if (!val) return 'var(--el-text-color-secondary)'
  return val > 0 ? 'var(--el-color-danger)' : 'var(--el-color-success)'
}

const loading = ref(false)
const list = ref<ChannelItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

const filters = reactive({
  name: '',
  enabled: '',
})

const searchFields: FieldConfig[] = [
  { prop: 'name', label: '渠道商名称', type: 'input', width: '200px', placeholder: '渠道商名称' },
  {
    prop: 'enabled',
    label: '启用状态',
    type: 'select',
    width: '140px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '启用', value: 'true' },
      { label: '停用', value: 'false' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'name', label: '渠道商名称', minWidth: 160 },
  { prop: 'stockCount', label: '股票数', width: 90, align: 'center' },
  { prop: 'holdingCount', label: '持仓数', width: 90, align: 'center' },
  { prop: 'currentPnl', label: '当前盈亏', width: 120, align: 'right' },
  { prop: 'realizedPnl', label: '已实现', width: 120, align: 'right' },
  { prop: 'totalPnl', label: '累计盈亏', width: 120, align: 'right' },
  { prop: 'enabled', label: '启用', width: 80, align: 'center' },
  { prop: 'updatedAt', label: '更新时间', width: 170 },
]

async function fetchList() {
  loading.value = true
  try {
    const res = await getChannelList({
      page: page.value,
      pageSize: pageSize.value,
      name: filters.name || undefined,
      enabled: filters.enabled || undefined,
    })
    list.value = res.data.list || []
    total.value = res.data.total || 0
    page.value = res.data.page || 1
    pageSize.value = res.data.pageSize || 10
  } catch {
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  fetchList()
}

function handleReset() {
  filters.name = ''
  filters.enabled = ''
  page.value = 1
  fetchList()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  fetchList()
}

/** 进入股票管理详情页 */
function handleDetail(row: ChannelItem) {
  router.push({ name: 'InvestmentChannelDetail', query: { id: String(row.id) } })
}

/** 启停切换 */
async function handleToggleEnabled(row: ChannelItem, val: boolean) {
  try {
    await toggleChannel(row.id)
    row.enabled = val
    ElMessage.success(val ? '已启用' : '已停用')
  } catch {
    /* 拦截器已提示 */
  }
}

/** 新增/编辑弹窗 */
const formDialogVisible = ref(false)
const formSaving = ref(false)
const editingId = ref<number | null>(null)
const formModel = reactive({
  name: '',
  remark: '',
})
const formFields: FieldConfig[] = [
  { prop: 'name', label: '渠道商名称', type: 'input', placeholder: '如：某某证券投顾' },
  { prop: 'remark', label: '备注', type: 'textarea', placeholder: '可选备注' },
]
const formRules = {
  name: [{ required: true, message: '请输入渠道商名称', trigger: 'blur' }],
}

function handleAdd() {
  editingId.value = null
  formModel.name = ''
  formModel.remark = ''
  formDialogVisible.value = true
}

function handleEdit(row: ChannelItem) {
  editingId.value = row.id
  formModel.name = row.name
  formModel.remark = row.remark || ''
  formDialogVisible.value = true
}

async function handleFormConfirm() {
  formSaving.value = true
  try {
    const payload = {
      name: formModel.name.trim(),
      remark: formModel.remark.trim() || undefined,
    }
    if (editingId.value) {
      await updateChannel(editingId.value, payload)
      ElMessage.success('更新成功')
    } else {
      await createChannel(payload)
      ElMessage.success('创建成功')
    }
    formDialogVisible.value = false
    await fetchList()
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    formSaving.value = false
  }
}

/** 删除 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<ChannelItem | null>(null)
const deleteMessage = ref('')

function handleDelete(row: ChannelItem) {
  deleteTarget.value = row
  deleteMessage.value = `确定删除渠道商「${row.name}」吗？其下 ${row.stockCount} 只股票将一并移除。`
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  if (!deleteTarget.value) return
  try {
    await deleteChannel(deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
    await fetchList()
  } catch {
    /* 错误已由 request 拦截器提示 */
  }
}

onMounted(() => {
  fetchList()
})
</script>
