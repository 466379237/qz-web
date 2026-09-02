<script setup lang="ts">
/**
 * 渠道商股票确认步骤（新建复盘流程的前置环节）
 * 新建复盘后首先展示：用户确认渠道商股票候选是否有更换需求（可新增/移除股票），
 * 确认后进入个人复盘；确认期间后端已在后台跑个人复盘 AI（进度在上方总览卡片展示）
 */
import { computed } from 'vue'
import type { ChannelHoldingCheck, ChannelHoldingCheckItem } from '@/types'

const props = defineProps<{
  check: ChannelHoldingCheck | null
  loading?: boolean
}>()

const emit = defineEmits<{
  confirm: []
  'add-stock': [channelId: number, channelName: string]
  'remove-stock': [channelId: number, stockId: number]
}>()

const items = computed(() => props.check?.items || [])

/** 按渠道商分组展示（items 平铺，前端按 channelId 聚合） */
const groups = computed(() => {
  const map = new Map<number, { channelId: number; channelName: string; items: ChannelHoldingCheckItem[] }>()
  for (const it of items.value) {
    let group = map.get(it.channelId)
    if (!group) {
      group = { channelId: it.channelId, channelName: it.channelName, items: [] }
      map.set(it.channelId, group)
    }
    group.items.push(it)
  }
  return Array.from(map.values())
})

const isEmpty = computed(() => !props.loading && groups.value.length === 0)

function formatPrice(val: number | null | undefined) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  return Number(val).toFixed(2)
}

function formatChange(val: number | null | undefined) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  const n = Number(val)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}
</script>

<template>
  <div class="channel-confirm-step" v-loading="loading">
    <div class="ccs-header">
      <div class="ccs-title-row">
        <span class="ccs-title">渠道商股票确认</span>
        <el-tag v-if="!isEmpty" size="small" type="info">{{ items.length }} 只候选股票</el-tag>
      </div>
      <p class="ccs-desc">
        请确认当前渠道商推荐股票是否有更换需求：可新增或移除股票；确认后系统将按当前清单自动进行 AI 分析（与个人复盘并行，无需等待）
      </p>
    </div>

    <el-empty
      v-if="isEmpty"
      description="当前没有启用的渠道商股票，可直接进入个人复盘"
      :image-size="64"
    />

    <template v-else>
      <div v-for="group in groups" :key="group.channelId" class="ccs-group">
        <div class="ccs-group-head">
          <span class="ccs-group-name">{{ group.channelName }}</span>
          <span class="ccs-group-count">{{ group.items.length }} 只股票</span>
          <el-button
            size="small"
            type="primary"
            plain
            @click="emit('add-stock', group.channelId, group.channelName)"
          >+ 新增股票</el-button>
        </div>

        <!-- 方块网格：每个股票一个卡片，悬停高亮 -->
        <div class="ccs-list">
          <div v-for="item in group.items" :key="item.stockId" class="ccs-item">
            <el-popconfirm
              title="确定从该渠道商移除这只股票？"
              confirm-button-text="移除"
              cancel-button-text="取消"
              width="200"
              @confirm="emit('remove-stock', group.channelId, item.stockId)"
            >
              <template #reference>
                <el-button size="small" type="danger" plain class="ccs-remove-btn">移除</el-button>
              </template>
            </el-popconfirm>

            <div class="ccs-item-head">
              <span class="ccs-name">{{ item.stockName }}</span>
              <el-tag size="small" type="info">{{ item.stockCode }}</el-tag>
            </div>

            <div class="ccs-quote">
              <span class="ccs-price">{{ formatPrice(item.price) }}</span>
              <span :class="['ccs-chg', Number(item.changePct) >= 0 ? 'up' : 'down']">
                {{ formatChange(item.changePct) }}
              </span>
              <span class="ccs-date" v-if="item.dataDate">{{ item.dataDate }}</span>
            </div>

            <!-- 渠道商建议区间 -->
            <div v-if="item.buyRange || item.stopLossRange || item.position" class="ccs-ranges">
              <el-tag v-if="item.buyRange" size="small" effect="plain">调入 {{ item.buyRange }}</el-tag>
              <el-tag v-if="item.stopLossRange" size="small" effect="plain" type="danger">止损 {{ item.stopLossRange }}</el-tag>
              <el-tag v-if="item.position" size="small" effect="plain" type="warning">仓位 {{ item.position }}</el-tag>
            </div>
          </div>
        </div>
      </div>
    </template>

    <div class="ccs-actions">
      <el-button type="primary" size="large" @click="emit('confirm')">
        确认，进入个人复盘
      </el-button>
    </div>
  </div>
</template>

<style scoped>
.channel-confirm-step {
  margin: 8px 0;
  padding: 8px 9px;
  background: var(--el-fill-color-blank, #fff);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.ccs-header {
  margin-bottom: 6px;
}
.ccs-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.ccs-title {
  font-size: 16px;
  font-weight: 600;
}
.ccs-desc {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.ccs-group {
  margin-bottom: 7px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  overflow: hidden;
}
.ccs-group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 6px;
  background: var(--el-fill-color-light);
}
.ccs-group-name {
  font-size: 14px;
  font-weight: 600;
}
.ccs-group-count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.ccs-group-head .el-button {
  margin-left: auto;
}
/* 方块网格：自适应列数，窄屏自动降列 */
.ccs-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 8px;
  padding: 6px;
}
.ccs-item {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  transition: all 0.2s;
}
/* 悬停高亮：边框 + 背景 + 阴影 */
.ccs-item:hover {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}
.ccs-item-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  /* 给右上角移除按钮留出空间 */
  padding-right: 48px;
}
.ccs-name {
  font-weight: 600;
  font-size: 15px;
}
.ccs-quote {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.ccs-price {
  font-weight: 600;
}
.ccs-chg.up { color: var(--rise); }
.ccs-chg.down { color: var(--fall); }
.ccs-date {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
/* 移除按钮固定右上角，不占方块纵向空间 */
.ccs-remove-btn {
  position: absolute;
  top: 6px;
  right: 6px;
}
.ccs-ranges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
}
.ccs-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}
</style>
