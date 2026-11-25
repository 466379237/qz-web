<!--
 * 训练页折叠卡片
 * 统一标题栏 + 箭头 + 高度过渡；折叠状态按 storageKey 持久化到 localStorage。
 * 标题栏整行可点击，extra 插槽内的按钮/文本不会触发折叠。
-->
<template>
  <el-card shadow="never" class="training-card" :body-style="bodyStyle">
    <template #header>
      <div
        class="training-card__head"
        role="button"
        tabindex="0"
        :aria-expanded="!isCollapsed"
        @click="toggle"
        @keydown.enter.prevent="toggle"
        @keydown.space.prevent="toggle"
      >
        <div class="training-card__left">
          <span class="training-card__title">{{ title }}</span>
          <div v-if="$slots.extra" class="training-card__extra" @click.stop>
            <slot name="extra" />
          </div>
        </div>
        <el-icon class="training-card__arrow" :class="{ 'is-expanded': !isCollapsed }">
          <ArrowDown />
        </el-icon>
      </div>
    </template>

    <el-collapse-transition>
      <div v-show="!isCollapsed" class="training-card__body">
        <!-- 首次展开前不挂载正文：避免 ECharts 在 display:none 容器里以 0 宽高初始化 -->
        <template v-if="hasMountedBody">
          <slot />
        </template>
      </div>
    </el-collapse-transition>
  </el-card>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import { useTrainingCardCollapse } from '@/composables/useTrainingCardCollapse'
import type { TrainingCardKey } from '@/composables/useTrainingCardCollapse'

defineOptions({ name: 'TrainingCollapsibleCard' })

const props = defineProps<{
  title: string
  storageKey: TrainingCardKey
}>()

const { collapsed } = useTrainingCardCollapse()

const isCollapsed = computed(() => collapsed[props.storageKey])

/** 正文是否已挂载：默认展开的卡片立即挂载，持久化为收起的卡片等首次展开再挂载 */
const hasMountedBody = ref(!isCollapsed.value)

watch(isCollapsed, async (value) => {
  if (value) return
  // 等 v-show 把容器恢复为可见、且浏览器完成一次布局后再挂载正文，
  // 否则 ECharts 会在 display:none / 0 宽高的容器里初始化并告警
  await nextTick()
  requestAnimationFrame(() => {
    hasMountedBody.value = true
  })
})

/** 收起时去掉 el-card body 的 padding，避免标题栏下残留空白条 */
const bodyStyle = computed(() => (isCollapsed.value ? { padding: '0' } : undefined))

function toggle(): void {
  collapsed[props.storageKey] = !collapsed[props.storageKey]
}
</script>

<style scoped>
.training-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  user-select: none;
}
.training-card__left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
  min-width: 0;
}
.training-card__title {
  font-size: 13px;
  font-weight: 600;
}
.training-card__extra {
  display: flex;
  align-items: center;
  gap: 8px;
}
.training-card__arrow {
  flex: none;
  font-size: 14px;
  color: var(--text-secondary);
  transition: transform 0.25s;
}
.training-card__arrow.is-expanded {
  transform: rotate(180deg);
}
</style>
