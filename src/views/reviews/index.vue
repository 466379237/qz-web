<template>
  <div>
    <BaseCard body-padding="20px" style="margin-bottom: 16px;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 16px;">
          <span style="font-size: 16px; font-weight: 500;">复盘记录</span>
          <el-select v-model="statusFilter" placeholder="全部状态" clearable size="small" style="width: 150px;" @change="fetchReviews()">
            <el-option label="待个人复盘" value="PENDING" />
            <el-option label="待AI复盘" value="PERSONAL_REVIEWED" />
            <el-option label="AI复盘完成" value="COMPLETED" />
            <el-option label="失败" value="FAILED" />
          </el-select>
        </div>
        <div style="display: flex; gap: 8px;">
          <el-button type="primary" size="small" @click="goCreate">
            <el-icon style="margin-right: 4px;"><Plus /></el-icon>
            新建复盘
          </el-button>
        </div>
      </div>
    </BaseCard>

    <BaseCard body-padding="0">
      <el-table :data="reviewList" v-loading="loading" style="width: 100%;" @row-click="handleRowClick">
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="title" label="复盘标题" min-width="200" show-overflow-tooltip />
        <el-table-column prop="reviewTime" label="复盘时间" width="170">
          <template #default="{ row }">
            {{ formatDateTime(row.reviewTime) }}
          </template>
        </el-table-column>
        <el-table-column prop="positionPercent" label="今日持仓(%)" width="120" align="center">
          <template #default="{ row }">
            <span v-if="row.positionPercent !== null && row.positionPercent !== undefined" class="position-percent">
              {{ row.positionPercent }}%
            </span>
            <span v-else class="empty-value">-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag v-if="row.status === 'COMPLETED'" type="success" size="small">AI复盘完成</el-tag>
            <el-tag v-else-if="row.status === 'PERSONAL_REVIEWED'" type="primary" size="small">待AI复盘</el-tag>
            <el-tag v-else-if="row.status === 'PENDING'" type="warning" size="small">待个人复盘</el-tag>
            <el-tag v-else type="danger" size="small">失败</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="使用 AI 模式" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag v-if="row.usedAiMode?.modeName" size="small" type="info">
              {{ row.usedAiMode.modeName }}
            </el-tag>
            <span v-else class="empty-value">-</span>
          </template>
        </el-table-column>
        <el-table-column prop="content" label="复盘总结" min-width="250" show-overflow-tooltip />
        <el-table-column prop="createdAt" label="创建时间" width="170">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button
              link
              type="primary"
              size="small"
              @click.stop="goRowDetail(row)"
            >
              {{ row.status === 'PENDING' ? '继续个人复盘' : '查看详情' }}
            </el-button>
            <el-button link type="danger" size="small" @click.stop="handleDelete(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div style="padding: 16px; display: flex; justify-content: flex-end;">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          @size-change="fetchReviews"
          @current-change="fetchReviews"
        />
      </div>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'Reviews' })

import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { BaseCard } from '@/components/base'
import { getReviewList, deleteReview } from '@/api/review'
import type { ReviewRecord } from '@/types'
import { formatDateTime } from '@/utils/format'

const router = useRouter()
const loading = ref(false)
const reviewList = ref<ReviewRecord[]>([])
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
const statusFilter = ref('')

async function fetchReviews() {
  loading.value = true
  try {
    const params: Record<string, any> = {
      page: page.value,
      pageSize: pageSize.value,
    }
    if (statusFilter.value) {
      params.status = statusFilter.value
    }
    const res = await getReviewList(params)
    if (res.code === 0) {
      reviewList.value = res.data.list
      total.value = res.data.total
    }
  } catch (e) {
    console.error('获取复盘列表失败', e)
  } finally {
    loading.value = false
  }
}

function goCreate() {
  router.push('/reviews/create')
}

function goRowDetail(row: ReviewRecord) {
  if (row.status === 'PENDING') {
    router.push({ path: '/reviews/personal', query: { uuid: row.uuid } })
  } else {
    router.push({ path: '/reviews/detail', query: { uuid: row.uuid } })
  }
}

function handleRowClick(row: ReviewRecord) {
  goRowDetail(row)
}

async function handleDelete(id: number | string) {
  try {
    await ElMessageBox.confirm('确定要删除这条复盘记录吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const res = await deleteReview(id)
    if (res.code === 0) {
      ElMessage.success('删除成功')
      fetchReviews()
    }
  } catch (e) {
    if (e !== 'cancel') {
      console.error('删除失败', e)
    }
  }
}

onMounted(() => {
  fetchReviews()
})
</script>

<style scoped>
.position-percent {
  font-weight: 600;
  color: var(--el-color-primary);
}

.empty-value {
  color: var(--el-text-secondary, #909399);
}
</style>
