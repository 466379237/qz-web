<!--
 * 复盘管理布局组件（日复盘 / 周复盘）
 * 内层 keep-alive：同模块内切换子页时保留状态
-->
<template>
  <div class="reviews-layout">
    <router-view v-slot="{ Component }">
      <keep-alive :include="tabsStore.cachedNames">
        <component :is="Component" v-if="Component" :key="route.name" />
      </keep-alive>
    </router-view>
  </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useTabsStore } from '@/stores/tabs'

defineOptions({ name: 'ReviewsLayout' })

const route = useRoute()
const tabsStore = useTabsStore()
</script>