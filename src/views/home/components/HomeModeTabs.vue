<!--
 * 首页-模式切换器（交易日 / 周复盘 / 月复盘 / 外盘）
 * 分段控件样式；状态由 useHomeMode 提供（localStorage 持久化 + 交易日自动默认）
-->
<template>
  <div class="home-mode-tabs">
    <button
      v-for="m in modes"
      :key="m.id"
      type="button"
      class="home-mode-tabs__btn"
      :class="{ 'is-active': currentMode === m.id }"
      @click="setMode(m.id)"
    >
      <span class="home-mode-tabs__label">{{ m.label }}</span>
      <span class="home-mode-tabs__sub">{{ m.sub }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'HomeModeTabs' })

import { useHomeMode } from '@/composables/useHomeMode'

const { currentMode, setMode, modes } = useHomeMode()
</script>

<style scoped>
.home-mode-tabs {
  display: inline-flex;
  background: #eceef1;
  border-radius: 10px;
  padding: 3px;
  gap: 2px;
}

.home-mode-tabs__btn {
  border: none;
  background: transparent;
  border-radius: 8px;
  padding: 5px 20px;
  cursor: pointer;
  font-family: var(--font);
  font-size: 13px;
  color: var(--text-secondary);
  transition: background 0.18s, color 0.18s, box-shadow 0.18s;
  text-align: center;
}

.home-mode-tabs__btn:hover {
  color: var(--text-primary);
}

.home-mode-tabs__btn.is-active {
  background: #fff;
  color: var(--text-primary);
  font-weight: 600;
  box-shadow: var(--shadow);
}

.home-mode-tabs__label {
  display: block;
  line-height: 18px;
}

.home-mode-tabs__sub {
  display: block;
  font-size: 11px;
  font-weight: 400;
  color: var(--text-tertiary);
  line-height: 14px;
}

.home-mode-tabs__btn.is-active .home-mode-tabs__sub {
  color: var(--info);
}

@media (max-width: 960px) {
  .home-mode-tabs__btn {
    padding: 5px 12px;
  }
}
</style>
