<template>
  <div>
    <BaseCard body-padding="10px" style="margin-bottom: 8px;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 8px;">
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
      <el-table :data="reviewList" v-loading="loading" style="width: 100%;">
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="title" label="复盘标题" min-width="200" show-overflow-tooltip />
        <el-table-column prop="overallFeeling" label="总体感受" min-width="250" show-overflow-tooltip />
        <el-table-column prop="positionPercent" label="今日持仓(%)" width="120" align="center">
          <template #default="{ row }">
            <span v-if="row.positionPercent !== null && row.positionPercent !== undefined" class="position-percent">
              {{ row.positionPercent }}%
            </span>
            <span v-else class="empty-value">-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="130">
          <template #default="{ row }">
            <!-- AI 分析运行中：优先展示运行状态与进度（总览/逐股阶段由后端 progress 驱动） -->
            <template v-if="isAiRunning(row)">
              <el-tooltip :content="aiProgressMessage(row)" placement="top">
                <div class="ai-running">
                  <el-tag type="warning" size="small">正在 AI 分析</el-tag>
                  <el-progress
                    :percentage="aiProgressPercent(row)"
                    :stroke-width="6"
                    :show-text="false"
                    style="width: 90px; margin-top: 4px;"
                  />
                  <span class="ai-progress-num">{{ aiProgressPercent(row) }}%</span>
                </div>
              </el-tooltip>
            </template>
            <el-tag v-else-if="row.status === 'COMPLETED'" type="success" size="small">AI复盘完成</el-tag>
            <el-tag v-else-if="row.status === 'PERSONAL_REVIEWED'" type="primary" size="small">待AI复盘</el-tag>
            <el-tag v-else-if="row.status === 'PENDING'" type="warning" size="small">待个人复盘</el-tag>
            <el-tag v-else type="danger" size="small">失败</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="使用智能体" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tooltip v-if="typeModeSummary(row)" :content="typeModeDetail(row)" placement="top">
              <el-tag size="small" type="info">
                {{ row.usedAiMode?.modeName || '-' }} · {{ typeModeSummary(row) }}
              </el-tag>
            </el-tooltip>
            <el-tag v-else-if="row.usedAiMode?.modeName" size="small" type="info">
              {{ row.usedAiMode.modeName }}
            </el-tag>
            <span v-else class="empty-value">-</span>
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
      <div style="padding: 8px; display: flex; justify-content: flex-end;">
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
defineOptions({ name: 'ReviewDaily' })

import { ref, onMounted, onUnmounted } from 'vue'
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
const pageSize = ref(10)
const total = ref(0)
const statusFilter = ref('')

/** AI 分析轮询间隔（ms）：列表存在运行中记录时定时刷新进度 */
const AI_POLL_INTERVAL = 3000
/** 轮询次数上限（约 20 分钟）：防后端进程重启后进度停留中间态导致死轮询 */
const AI_POLL_MAX_COUNT = 400
let pollTimer: ReturnType<typeof setInterval> | null = null
/** 本轮轮询已执行次数：停止后清零，下一轮重新计数 */
let pollCount = 0

/** 是否 AI 分析运行中（后端 progress 的 overall 总览 / stock 逐股阶段） */
function isAiRunning(row: ReviewRecord) {
  const phase = row.aiReviewResult?.progress?.phase
  return phase === 'overall' || phase === 'stock'
}

/** AI 进度百分比：overall 显示 0%（总览阶段），stock 按 currentIndex/total 计算，收敛 0-100 */
function aiProgressPercent(row: ReviewRecord) {
  const p = row.aiReviewResult?.progress
  if (!p) return 0
  const totalCount = Number(p.total) || 0
  if (p.phase === 'stock' && totalCount > 0) {
    const idx = Number(p.currentIndex) || 0
    return Math.max(0, Math.min(100, Math.round((idx / totalCount) * 100)))
  }
  return 0
}

/** AI 进度消息（悬停 tooltip 展示后端文案） */
function aiProgressMessage(row: ReviewRecord) {
  return row.aiReviewResult?.progress?.message || ''
}

/** 类型中文名（usedAiModes 摘要展示用） */
const TYPE_LABEL: Record<string, string> = { STOCK: '股票', ETF: 'ETF', CB: '债券' }

/** 各类型模式摘要：与主模式不同的类型集合，如「股票+ETF」；全同或为空时返回 '' */
function typeModeSummary(row: ReviewRecord) {
  const modes = row.usedAiModes
  if (!Array.isArray(modes) || modes.length <= 1) return ''
  const mainName = row.usedAiMode?.modeName
  const extra = modes.filter((m) => m.modeName !== mainName)
  if (!extra.length) return ''
  return extra.map((m) => TYPE_LABEL[m.type] || m.type).join('+')
}

/** 各类型模式详情（tooltip 多行：类型：模式名） */
function typeModeDetail(row: ReviewRecord) {
  const modes = row.usedAiModes
  if (!Array.isArray(modes)) return ''
  return modes.map((m) => `${TYPE_LABEL[m.type] || m.type}：${m.modeName}`).join('\n')
}

async function fetchReviews() {
  // 轮询/翻页/筛选触发时避免请求重叠
  if (loading.value) return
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
    refreshPolling()
  } catch (e) {
    console.error('获取复盘列表失败', e)
  } finally {
    loading.value = false
  }
}

/** 停止轮询并复位计数 */
function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  pollCount = 0
}

/** 单轮轮询：先累加计数，超限即停并提示，避免长驻定时器 */
function pollTick() {
  pollCount++
  if (pollCount > AI_POLL_MAX_COUNT) {
    stopPolling()
    ElMessage.warning('AI 分析时间过长，请稍后刷新页面或重新生成')
    return
  }
  fetchReviews()
}

/** 存在 AI 运行中记录则启动轮询刷新，否则停止 */
function refreshPolling() {
  if (!reviewList.value.some(isAiRunning)) {
    stopPolling()
    return
  }
  // 轮询进行中：保留定时器与计数，不重建
  if (pollTimer) return
  // 已达上限且未手动刷新：不再自动轮询
  if (pollCount > AI_POLL_MAX_COUNT) return
  pollTimer = setInterval(pollTick, AI_POLL_INTERVAL)
}

function goCreate() {
  router.push('/reviews/create')
}

function goRowDetail(row: ReviewRecord) {
  // 状态分流：已完成复盘直接进入复盘完成页（环节5 主动ETF，与完成个人复盘后落地页一致）；
  // 其余状态（待个人复盘/待AI复盘/失败）走壳默认入口（环节2，AI 总览可见、可重试）
  if (row.status === 'COMPLETED') {
    router.push({ path: '/reviews/personal/active-etf', query: { uuid: row.uuid } })
  } else {
    router.push({ path: '/reviews/personal', query: { uuid: row.uuid } })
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

onUnmounted(() => {
  // 离开列表页时停止 AI 进度轮询，避免定时器泄漏
  stopPolling()
})
</script>

<style scoped>
.position-percent {
  font-weight: 600;
  color: var(--el-color-primary);
}

.empty-value {
  color: var(--el-text-secondary, var(--text-tertiary));
}

.ai-running {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ai-progress-num {
  font-size: 12px;
  color: var(--el-color-warning);
  font-weight: 600;
}
</style>
