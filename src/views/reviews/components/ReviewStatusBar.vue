<!--
 * 逐股复盘 - 保存状态条
 * 解决的问题：原来「暂存 / 下一只」之后页面没有任何「已保存」的确定感，
 * 用户不知道到底存上了没、这一只还差什么、整份进度到哪。
 * 现在顶部常驻一行：已保存时间 + 本只必填进度（可点击定位）+ 整份进度。
-->
<template>
  <div class="save-status">
    <span class="save-status__saved" :class="{ 'is-unsaved': !savedAt }">
      <span class="save-status__dot" />
      {{ savedAt ? `已保存 ${savedAt}` : '本次尚未保存' }}
    </span>

    <span class="save-status__sep" />

    <span class="save-status__fill">
      本只必填
      <strong class="save-status__count" :class="{ 'is-warn': fill.done < fill.total }">
        {{ fill.done }}/{{ fill.total }}
      </strong>
      <button
        v-for="item in fill.items"
        :key="item.key"
        type="button"
        class="fill-chip"
        :class="{ 'is-done': item.done }"
        :title="item.done ? `${item.label} 已填` : `去填写${item.label}`"
        @click="emit('focus', item.key)"
      >
        {{ item.done ? '✓' : '○' }} {{ item.label }}
      </button>
    </span>

    <span class="save-status__spacer" />

    <span class="save-status__progress">整份 {{ progressText }}</span>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewStatusBar' })

interface FillItem { key: string; label: string; done: boolean }

withDefaults(defineProps<{
  /** 最近一次保存时间 HH:mm；空串表示还没保存过 */
  savedAt?: string
  /** 本只股票必填项完成情况 */
  fill?: { items: FillItem[]; done: number; total: number }
  /** 整份复盘进度文案，如「5/8」 */
  progressText?: string
}>(), {
  savedAt: '',
  fill: () => ({ items: [], done: 0, total: 0 }),
  progressText: '',
})

const emit = defineEmits<{ focus: [key: string] }>()
</script>

<style scoped>
.save-status {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 5px 10px;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--bg-card, #fff);
  border: 1px solid var(--border-light);
  border-radius: var(--radius);
}

.save-status__saved {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
  color: var(--success);
}

.save-status__saved.is-unsaved {
  color: var(--text-tertiary);
  font-weight: 500;
}

.save-status__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.save-status__sep {
  width: 1px;
  height: 12px;
  background: var(--border);
}

.save-status__fill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.save-status__count {
  font-weight: 700;
  color: var(--text-primary);
}

.save-status__count.is-warn {
  color: var(--warning);
}

.fill-chip {
  border: 1px solid var(--border);
  background: transparent;
  border-radius: 10px;
  padding: 0 7px;
  height: 19px;
  font-size: 11px;
  line-height: 17px;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: all 0.15s;
}

.fill-chip:hover {
  border-color: var(--info);
  color: var(--info);
}

.fill-chip.is-done {
  border-color: var(--success-light);
  background: var(--success-light);
  color: var(--success);
}

.save-status__spacer {
  flex: 1;
}

.save-status__progress {
  font-weight: 600;
  color: var(--text-secondary);
}
</style>
