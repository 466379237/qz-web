<!--
 * StatCard 统计卡片组件
 * 展示顶部数据概览卡片
 * 支持 themeColor 主题色，用于左侧色条和数值颜色
-->
<template>
  <div
    class="stat-card"
    :style="themeColor ? {
      borderLeft: `3px solid ${themeColor}`,
    } : {}"
  >
    <div class="stat-label">{{ title }}</div>
    <div
      class="stat-value"
      :style="themeColor ? { color: themeColor } : {}"
    >
      <el-skeleton v-if="loading" :rows="1" animated />
      <template v-else>{{ value }}</template>
    </div>
    <div v-if="change" class="stat-change" :class="{ 'up': changeType === 'up', 'down': changeType === 'down' }">
      {{ change }}
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  value: string | number
  change?: string
  changeType?: 'up' | 'down'
  loading?: boolean
  /** 主题色（十六进制色值），会应用到左侧色条和数值颜色 */
  themeColor?: string
}>()
</script>

<style scoped>
.stat-card {
  background: var(--bg-card);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  border-left: 3px solid var(--border);
  padding: 20px 20px 16px;
  transition: box-shadow 0.2s;
}
.stat-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}
.stat-label { font-size: 12px; color: var(--text-secondary); margin-bottom: 6px; }
.stat-value { font-size: 32px; font-weight: 700; line-height: 1.2; }
.stat-change { font-size: 12px; margin-top: 6px; }
.up { color: var(--danger); }
.down { color: var(--success); }
</style>
