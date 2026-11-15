<!--
 * 计划管理页布局
 * 内层 keep-alive：日历 / 定时计划 / 备忘录切换时保留状态
-->
<template>
  <div class="plans-layout">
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

defineOptions({ name: 'PlansLayout' })

const route = useRoute()
const tabsStore = useTabsStore()
</script>
