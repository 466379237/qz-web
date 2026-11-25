<!--
 * 训练控制条：进度 + 下一日 / 快进 5 日 / 播放暂停 / 倍速 / 新训练
-->
<template>
  <div class="training-header">
    <div class="training-header__left">
      <span class="stock-code">{{ session.stockCode }}</span>
      <span class="stock-name">{{ session.stockName }}</span>
      <el-tag size="small" effect="plain">{{ session.startDate }} → {{ session.endDate }}</el-tag>
      <el-tag size="small" :type="session.status === 'ENDED' ? 'info' : 'success'" effect="plain">
        {{ session.status === 'ENDED' ? '已结束' : '训练中' }}
      </el-tag>
    </div>

    <div class="training-header__mid">
      <span class="progress-text">第 {{ progress.index }} / {{ progress.total }} 日</span>
      <span class="progress-date">{{ session.cursorDate }}</span>
    </div>

    <div class="training-header__right">
      <el-button size="small" :disabled="disabledNext" @click="emit('next')">下一日</el-button>
      <el-button size="small" :disabled="disabledNext" @click="emit('fast')">快进 5 日</el-button>
      <el-button size="small" type="primary" :disabled="disabledNext" @click="emit('toggle')">
        {{ playing ? '暂停' : '播放' }}
      </el-button>
      <el-select
        :model-value="speed"
        size="small"
        style="width: 84px"
        @update:model-value="handleSpeed"
      >
        <el-option v-for="item in TRAINING_SPEED_OPTIONS" :key="item" :label="`${item}×`" :value="item" />
      </el-select>
      <el-button
        size="small"
        type="primary"
        plain
        :disabled="session.status === 'ENDED'"
        @click="emit('openTrade')"
      >
        交易
      </el-button>
      <el-button size="small" plain type="danger" :loading="loading" @click="emit('reset')">新训练</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TRAINING_SPEED_OPTIONS } from '@/constants/training'
import type { TrainingSession } from '@/types'

defineOptions({ name: 'TrainingHeader' })

const props = defineProps<{
  session: TrainingSession
  progress: { index: number; total: number }
  playing: boolean
  speed: number
  loading: boolean
}>()

const emit = defineEmits<{
  next: []
  fast: []
  toggle: []
  speed: [value: number]
  reset: []
  openTrade: []
}>()

/** 已结束或已到末日，都不能再推进 */
const disabledNext = computed(
  () => props.session.status === 'ENDED' || props.progress.index >= props.progress.total,
)

function handleSpeed(value: number): void {
  emit('speed', value)
}
</script>

<style scoped>
.training-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: var(--header, #fff);
  border: 1px solid var(--border);
  border-radius: 8px;
}
.training-header__left,
.training-header__mid,
.training-header__right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.stock-code {
  font-weight: 600;
}
.stock-name {
  color: var(--text-secondary);
  font-size: 13px;
}
.progress-text {
  font-weight: 600;
  font-size: 13px;
}
.progress-date {
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
