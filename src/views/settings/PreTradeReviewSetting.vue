<!--
 * 交易前复习内容维护
 * 所有登录用户可查看；写操作仅 SUPER_ADMIN（按钮按权限隐藏，后端二次校验）。
 * 任何写入都会提升内容版本，使全员已读记录失效，因此文案中明确提示影响。
-->
<template>
  <ListPage>
    <template #search>
      <SearchBar
        :model="filters"
        :fields="searchFields"
        @search="handleSearch"
        @reset="handleReset"
      >
        <template #extra>
          <el-button v-if="canWrite" type="primary" size="small" @click="handleCreate">新增</el-button>
        </template>
      </SearchBar>
    </template>

    <template #table>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="保存内容会提升内容版本，所有用户需重新复习一次；当前账号无写权限时仅可查看。"
      />
      <div class="ptr-meta">
        当前内容版本：v{{ contentVersion }}
        <span class="ptr-meta__hint">（交易日与时段由后端按北京时间判定）</span>
      </div>

      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        stripe
        show-actions
        :action-width="210"
        :total="total"
        :page="page"
        :page-size="pageSize"
        empty-text="暂无复习内容"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-category="{ row }">
          <el-tag :type="row.category === 'LESSON' ? 'danger' : 'success'" size="small">
            {{ categoryLabel(row.category) }}
          </el-tag>
        </template>
        <template #col-content="{ row }">
          <span class="ptr-content">{{ row.content }}</span>
        </template>
        <template #col-enabled="{ row }">
          <el-tag :type="row.enabled ? 'success' : 'info'" size="small">
            {{ row.enabled ? '启用' : '停用' }}
          </el-tag>
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleView(row)">查看</el-button>
          <template v-if="canWrite">
            <el-button size="small" type="primary" link @click="handleEdit(row)">编辑</el-button>
            <el-button
              size="small"
              :type="row.enabled ? 'warning' : 'success'"
              link
              @click="handleToggle(row)"
            >{{ row.enabled ? '停用' : '启用' }}</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </template>
      </BaseTable>
    </template>

    <template #dialog>
      <PreTradeReviewEditDialog
        v-model="dialogVisible"
        :item="editingItem"
        :readonly="readonlyView"
        :submitting="submitting"
        @submit="handleSubmit"
      />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'PreTradeReviewSetting' })

import { onMounted } from 'vue'
import { ListPage, SearchBar, BaseTable } from '@/components/base'
import PreTradeReviewEditDialog from './PreTradeReviewEditDialog.vue'
import { usePreTradeReviewList } from '@/composables/usePreTradeReviewList'

// 列表状态、筛选与增删改逻辑统一放在 composable，页面只负责展示与弹窗接线
const {
  canWrite,
  loading,
  submitting,
  list,
  total,
  page,
  pageSize,
  contentVersion,
  dialogVisible,
  readonlyView,
  editingItem,
  filters,
  searchFields,
  columns,
  categoryLabel,
  loadList,
  handleSearch,
  handleReset,
  handlePageChange,
  handleSizeChange,
  handleCreate,
  handleEdit,
  handleView,
  handleSubmit,
  handleToggle,
  handleDelete,
} = usePreTradeReviewList()

onMounted(loadList)
</script>

<style scoped>
.ptr-meta {
  margin: 8px 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.ptr-meta__hint {
  color: var(--text-secondary);
  opacity: 0.8;
}

.ptr-content {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
