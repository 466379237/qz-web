<template>
  <div class="wf-batch-frame" :class="{ 'wf-batch-frame--issue': data.issues.length > 0 }">
    <div class="wf-batch-frame__head" :title="headTitle">
      <span class="wf-batch-frame__icon">⧉</span>
      <span class="wf-batch-frame__title">{{ summary }}</span>
      <span v-if="data.issues.length" class="wf-batch-frame__chip wf-batch-frame__chip--warn">
        {{ data.issues.length }} 项约束问题
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { batchFrameSummary, type BatchFrameData } from './batchContainers'

defineOptions({ name: 'BatchContainerNode' })

const props = defineProps<{ data: BatchFrameData }>()

const summary = computed(() => batchFrameSummary(props.data))

/** 约束问题直接挂在容器头上，编辑时就地可读，不必先点「校验」 */
const headTitle = computed(() => {
  const lines = [summary.value, ...props.data.issues]
  return lines.join('\n')
})
</script>

<style scoped>
.wf-batch-frame {
  width: 100%;
  height: 100%;
  border: 1.5px dashed #38bdf8;
  border-radius: 14px;
  background: rgba(14, 165, 233, 0.06);
  pointer-events: none;
}

.wf-batch-frame--issue {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.07);
}

.wf-batch-frame__head {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  color: #0369a1;
  font-size: 11px;
  font-weight: 600;
  line-height: 30px;
  white-space: nowrap;
  /* 整框穿透：标题条也不能吃事件，否则容器上部无法右键/平移 */
  pointer-events: none;
}

.wf-batch-frame__icon {
  font-size: 13px;
}

.wf-batch-frame__title {
  overflow: hidden;
  text-overflow: ellipsis;
}

.wf-batch-frame__chip {
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(14, 165, 233, 0.14);
  font-size: 10px;
  font-weight: 500;
  line-height: 18px;
}

.wf-batch-frame__chip--warn {
  color: #b45309;
  background: rgba(245, 158, 11, 0.18);
}
</style>
