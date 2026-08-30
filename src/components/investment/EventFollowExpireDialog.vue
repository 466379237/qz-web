<!--
 * 关注事件 — 关注到期提醒弹窗
 * 逐条处理已到期事件：延续 1 个月 或 不再关注
-->
<template>
  <el-dialog
    v-model="visible"
    title="关注到期提醒"
    width="560px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="以下事件的持续关注时间已到期，请选择延续关注或不再关注"
      class="expire-alert"
    />
    <div class="expire-list">
      <div v-for="item in events" :key="item.id" class="expire-list__item">
        <div class="expire-list__info">
          <div class="expire-list__title">{{ item.title }}</div>
          <div class="expire-list__meta">到期于 {{ formatDateTime(item.followExpireAt!) }}</div>
        </div>
        <div class="expire-list__actions">
          <el-button
            size="small"
            type="primary"
            :loading="actingId === item.id"
            @click="handleExtend(item)"
          >
            延续 1 个月
          </el-button>
          <el-button size="small" :disabled="actingId === item.id" @click="handleUnfollow(item)">
            不再关注
          </el-button>
        </div>
      </div>
    </div>
    <template #footer>
      <el-button size="small" @click="visible = false">稍后处理</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'EventFollowExpireDialog' })

import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { updateInvestmentEvent } from '@/api/investmentEvent'
import type { InvestmentEvent } from '@/types'
import { formatDateTime } from '@/utils/format'
import { addMonths } from '@/utils/investmentEvent'

const props = defineProps<{
  modelValue: boolean
  events: InvestmentEvent[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  refreshed: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

/** 当前正在操作的事件 id（按钮 loading） */
const actingId = ref<number | null>(null)

/** 延续 1 个月：在原到期时间上加 1 自然月 */
async function handleExtend(item: InvestmentEvent) {
  actingId.value = item.id
  try {
    await updateInvestmentEvent(item.id, {
      followExpireAt: addMonths(item.followExpireAt as string, 1),
    })
    ElMessage.success('已延续 1 个月')
  } catch {
    /* 拦截器已提示 */
  } finally {
    actingId.value = null
  }
}

/** 不再关注：状态切换为 IGNORED */
async function handleUnfollow(item: InvestmentEvent) {
  actingId.value = item.id
  try {
    await updateInvestmentEvent(item.id, { status: 'IGNORED' })
    ElMessage.success('已切换为不关注')
  } catch {
    /* 拦截器已提示 */
  } finally {
    actingId.value = null
  }
}

function handleClose() {
  // 无论处理与否都刷新列表，保持页面与最新状态一致
  emit('refreshed')
}
</script>

<style scoped>
.expire-alert {
  margin-bottom: 10px;
}

.expire-list {
  max-height: 320px;
  overflow-y: auto;
}

.expire-list__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px solid var(--el-border-color-lighter, var(--border));
}

.expire-list__item:last-child {
  border-bottom: none;
}

.expire-list__title {
  font-size: 13px;
  line-height: 1.5;
}

.expire-list__meta {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

.expire-list__actions {
  flex-shrink: 0;
}
</style>
