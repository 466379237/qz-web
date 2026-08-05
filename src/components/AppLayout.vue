<template>
  <el-container style="min-height: 100vh; height: 100vh;">
    <!-- 侧边栏 -->
    <el-aside :width="isCollapse ? '64px' : '200px'" style="background: var(--sidebar); transition: width 0.3s; overflow: hidden;">
      <div class="sidebar-logo" @click="router.push('/dashboard')" style="cursor: pointer;">
        <svg viewBox="0 0 24 24" width="20" height="20" style="stroke: var(--info); fill: none;">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
        <span v-show="!isCollapse" style="font-size: 15px; color: white; font-weight: 500; margin-left: 8px;">股票短信管理</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        :collapse="isCollapse"
        background-color="var(--sidebar)"
        text-color="var(--sidebar-text)"
        active-text-color="#fff"
        router
        style="border-right: none;"
      >
        <el-menu-item index="/dashboard"><el-icon><Grid /></el-icon><span>持仓看板</span></el-menu-item>
        <el-menu-item index="/trades"><el-icon><Upload /></el-icon><span>上传记录</span></el-menu-item>
        <el-menu-item index="/stock-pool"><el-icon><Collection /></el-icon><span>股池管理</span></el-menu-item>
        <!-- 核心功能与管理功能之间的分隔线 -->
        <el-menu-item index="" disabled style="height: 1px; padding: 0; background: var(--sidebar-divider); cursor: default; opacity: 1;" />
        <el-menu-item index="/plans"><el-icon><Calendar /></el-icon><span>计划管理</span></el-menu-item>
        <el-sub-menu index="/settings">
          <template #title><el-icon><Setting /></el-icon><span>系统设置</span></template>
          <el-menu-item index="/settings/common"><span>常用设置</span></el-menu-item>
          <el-menu-item index="/settings/data-dict"><span>数据字典</span></el-menu-item>
        </el-sub-menu>
        <el-sub-menu index="/ai">
          <template #title><el-icon><MagicStick /></el-icon><span>AI 管理</span></template>
          <el-menu-item index="/ai/settings"><span>AI 设置</span></el-menu-item>
          <el-menu-item index="/ai/skills"><span>skills 管理</span></el-menu-item>
          <el-menu-item index="/ai/modes"><span>AI 模式</span></el-menu-item>
        </el-sub-menu>
        <!-- 功能与复盘管理之间的分隔线 -->
        <el-menu-item index="" disabled style="height: 1px; padding: 0; background: var(--sidebar-divider); cursor: default; opacity: 1;" />
        <el-menu-item index="/reviews"><el-icon><Notebook /></el-icon><span>复盘管理</span></el-menu-item>
      </el-menu>
    </el-aside>

    <el-container style="flex: 1; overflow: hidden;">
      <!-- 顶部栏 -->
      <el-header style="background: var(--header); border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; padding: 0 24px; height: 56px; flex-shrink: 0;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <el-icon @click="isCollapse = !isCollapse" style="cursor: pointer; font-size: 18px;"><Fold /></el-icon>
          <h2 style="font-size: 18px; font-weight: 500;">{{ pageTitle }}</h2>
        </div>
        <div style="display: flex; align-items: center; gap: 16px; font-size: 13px; color: var(--text-secondary);">
          <span style="font-size: 12px;">最后更新: {{ lastUpdateTime }}</span>
          <span v-if="authStore.user">{{ authStore.user.displayName }}</span>
          <el-dropdown>
            <span style="cursor: pointer; display: flex; align-items: center; gap: 4px;">
              <el-avatar :size="32" style="background: var(--info);">{{ authStore.user?.displayName?.charAt(0) || '管' }}</el-avatar>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="handleLogout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <!-- 内容区：独立滚动 -->
      <el-main style="background: var(--bg-main); padding: 18px 8px; overflow-y: auto; height: calc(100vh - 56px);">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useLayoutStore } from '@/stores/layout'
import {
  Grid, Upload,
  Calendar, Setting, Fold, Collection, Notebook, MagicStick,
} from '@element-plus/icons-vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const layoutStore = useLayoutStore()
const isCollapse = ref(false)
/* 顶部栏最后更新时间 */
const lastUpdateTime = ref('')

const activeMenu = computed(() => {
  const path = route.path
  // 子菜单路径也能匹配到父级
  if (path.startsWith('/settings')) return '/settings'
  if (path.startsWith('/reviews')) return '/reviews'
  if (path.startsWith('/stock-pool')) return '/stock-pool'
  if (path.startsWith('/ai')) return '/ai'
  return path
})
/**
 * 顶栏标题：优先展示布局 store 中的动态标题（如个人复盘页跟随股票切换），
 * 为空时回退到路由静态 meta.title，确保其他页面标题不受影响
 */
const pageTitle = computed(() => layoutStore.pageTitle || (route.meta.title as string) || '')

function updateTime() {
  const now = new Date()
  lastUpdateTime.value = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`
}

onMounted(() => {
  updateTime()
})

/* 路由切换时更新时间 */
watch(() => route.path, () => {
  updateTime()
})

async function handleLogout() {
  await authStore.logout()
  router.push('/login')
}
</script>

<style scoped>
.sidebar-logo {
  display: flex;
  align-items: center;
  padding: 18px 16px;
  border-bottom: 1px solid var(--sidebar-divider);
}
.el-menu-item.is-active {
  background: rgba(56, 123, 255, 0.15) !important;
  border-right: 3px solid var(--info);
}
</style>
