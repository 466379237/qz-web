<!--
 * StatCard 统计卡片组件
 * 展示顶部数据概览卡片
-->
<template>
  <div class="stat-card">
    <div class="stat-label">{{ title }}</div>
    <div class="stat-value" :class="{ 'up': changeType === 'up', 'down': changeType === 'down' }">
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
}>()
</script>

<style scoped>
.stat-card {
  background: var(--bg-card);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  padding: 16px 20px;
}
.stat-label { font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; }
.stat-value { font-size: 24px; font-weight: 500; }
.stat-change { font-size: 12px; margin-top: 4px; }
.up { color: var(--success); }
.down { color: var(--danger); }
</style>
