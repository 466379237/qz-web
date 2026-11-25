<template>
  <!-- 环节5：主动ETF（完成个人复盘后展示；未完成时锁定） -->
  <div v-if="!store.reviewCompleted" class="personal-review-locked">
    <el-empty description="请先完成个人复盘，完成后即可查看主动ETF分析结果" :image-size="72">
      <el-button type="primary" @click="goBackToIndividual">返回个人复盘</el-button>
    </el-empty>
  </div>

  <div v-else class="active-etf-phase" data-toc-key="activeEtfCheck">
    <ActiveEtfHoldingsPanel
      :check="store.activeEtfCheck"
      :loading="store.activeEtfLoading"
      :running="store.activeEtfRunning"
      @run-ai="store.rerunActiveEtfCheck"
      @refresh="store.refreshActiveEtfCheck"
    />
    <div class="wizard-actions">
      <el-button @click="goBack">
        <el-icon><ArrowLeft /></el-icon>
        返回
      </el-button>
      <div class="wizard-actions-right">
        <el-button type="primary" @click="goDetail">
          <el-icon><Document /></el-icon>
          查看复盘详情
        </el-button>
      </div>
    </div>
  </div>

  <!-- 右侧悬浮目录：主动ETF面板锚点 -->
  <FloatingToc
    v-if="store.reviewCompleted"
    :items="tocItems"
    :scroll-delay="300"
  />
</template>

<script setup lang="ts">
/**
 * 环节5（主动ETF）页面 —— /reviews/personal/active-etf?uuid=xxx
 * 完成个人复盘后进入：后端已异步触发 review_active_etf_v1，
 * 本页只负责读取结果、RUNNING 轮询与手动重采；不承载个股数据。
 */
defineOptions({ name: 'ActiveEtfCheckPage' })

import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Document } from '@element-plus/icons-vue'
import ActiveEtfHoldingsPanel from '@/components/reviews/ActiveEtfHoldingsPanel.vue'
import FloatingToc from '@/components/FloatingToc.vue'
import { useReviewFlowStore } from '@/stores/reviewFlow'

const route = useRoute()
const router = useRouter()
const store = useReviewFlowStore()

/** 返回上一页 */
function goBack() {
  router.back()
}

/** 未完成个人复盘时返回环节2 继续 */
function goBackToIndividual() {
  const uuid = String(route.query.uuid || store.reviewId || '')
  router.push({ path: '/reviews/personal/individual', query: { uuid } })
}

/** 查看复盘详情 */
function goDetail() {
  router.push({ path: '/reviews/detail', query: { uuid: String(route.query.uuid || store.reviewId || '') } })
}

const tocItems = computed(() => [
  { key: 'activeEtfCheck', label: '主动ETF持仓' },
])

// 兜底加载（父壳 setPhase(4) 已幂等加载；直接刷新页面时由此触发）
onMounted(() => {
  if (!store.activeEtfLoaded) {
    store.loadActiveEtfCheck()
  }
})
</script>

<style scoped>
.personal-review-locked {
  margin-top: 8px;
  padding: 12px 0;
  background: var(--el-fill-color-blank, #fff);
  border-radius: 8px;
}

.wizard-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 8px;
  margin-top: 8px;
  border-top: 1px solid var(--border, var(--border));
}

.wizard-actions-right {
  display: flex;
  gap: 8px;
}

[data-toc-key] {
  scroll-margin-top: 240px;
}
</style>
