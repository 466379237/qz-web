<!--
 * 设置页布局组件
 * 内层 keep-alive：同模块内切换子页时保留状态
-->
<template>
  <div class="settings-layout">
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

defineOptions({ name: 'SettingsLayout' })

const route = useRoute()
const tabsStore = useTabsStore()
</script>
