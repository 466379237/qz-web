<!--
 * 首页-周·月速览折叠条（交易日模式底部）
 * 收起时仅一行标题；展开后以 3 列网格展示父组件传入的内嵌卡片（slot）。
 * 展开状态为会话内记忆（组件卸载即复位），不持久化。
-->
<template>
  <div class="home-digest" :class="{ 'is-open': open }">
    <div class="home-digest__header" role="button" tabindex="0" @click="open = !open" @keydown.enter="open = !open">
      <span class="home-digest__title">周 · 月速览</span>
      <span class="home-digest__hint">{{ open ? '收起周/月内容' : '展开查看周分析 / 本月板块计划 / 备忘录' }}</span>
      <el-icon class="home-digest__arrow" :class="{ 'is-open': open }"><ArrowDown /></el-icon>
    </div>
    <div v-show="open" class="home-digest__body">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'HomeDigestBar' })

import { ref } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'

/** 是否展开（默认收起） */
const open = ref(false)
</script>

<style scoped>
.home-digest {
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.home-digest__header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  cursor: pointer;
  user-select: none;
  border-radius: var(--radius);
}

.home-digest__header:hover {
  background: #fafbfc;
}

.home-digest__title {
  font-size: 13px;
  font-weight: 600;
}

.home-digest__hint {
  font-size: 12px;
  color: var(--text-tertiary);
}

.home-digest__arrow {
  margin-left: auto;
  color: var(--text-tertiary);
  font-size: 14px;
  transition: transform 0.2s;
}

.home-digest__arrow.is-open {
  transform: rotate(180deg);
}

.home-digest__body {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
  padding: 0 12px 12px;
  align-items: start;
}

@media (max-width: 1200px) {
  .home-digest__body {
    grid-template-columns: 1fr;
  }
}
</style>
