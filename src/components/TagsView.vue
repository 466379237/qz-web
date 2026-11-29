<!--
 * 顶栏多页签：展示已访问页面，支持切换与关闭；配合 keep-alive 保活
-->
<template>
  <div class="tags-view">
    <div class="tags-view__scroll">
      <div
        v-for="tab in tabsStore.visitedTabs"
        :key="tab.name"
        class="tags-view__item"
        :class="{ 'is-active': isActive(tab) }"
        @click="goTab(tab)"
        @contextmenu.prevent="openContextMenu($event, tab)"
      >
        <span class="tags-view__title">{{ tab.title }}</span>
        <span
          class="tags-view__close"
          @click.stop="closeTab(tab.name)"
        >×</span>
      </div>
    </div>

    <!-- 右键菜单 -->
    <ul
      v-if="contextMenu.visible"
      class="tags-view__menu"
      :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
      @mouseleave="contextMenu.visible = false"
    >
      <li @click="onCloseCurrent">关闭</li>
      <li @click="onCloseOthers">关闭其他</li>
      <li @click="onCloseAll">关闭全部</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTabsStore, getActiveTabName, type VisitedTab } from '@/stores/tabs'

const route = useRoute()
const router = useRouter()
const tabsStore = useTabsStore()

/* 当前路由命中的页签名：走与页签登记一致的解析口径，
   否则「具名父 + 无名子」路由（如个人复盘各环节）route.name 为 undefined，页签与页面会不同步 */
const activeTabName = computed(() => getActiveTabName(route))

const contextMenu = reactive({
  visible: false,
  x: 0,
  y: 0,
  tabName: '',
})

function isActive(tab: VisitedTab) {
  return activeTabName.value === tab.name
}

function goTab(tab: VisitedTab) {
  if (isActive(tab)) return
  router.push(tab.fullPath)
}

/** 关闭页签；若关闭的是当前页则跳转到相邻页签或首页 */
async function closeTab(name: string) {
  const wasActive = activeTabName.value === name
  const next = tabsStore.removeTab(name)
  contextMenu.visible = false
  if (!wasActive) return
  if (next) {
    await router.push(next.fullPath)
  } else {
    await router.push('/dashboard')
  }
}

function openContextMenu(e: MouseEvent, tab: VisitedTab) {
  contextMenu.visible = true
  contextMenu.x = e.clientX
  contextMenu.y = e.clientY
  contextMenu.tabName = tab.name
}

async function onCloseCurrent() {
  if (!contextMenu.tabName) return
  await closeTab(contextMenu.tabName)
}

async function onCloseOthers() {
  const name = contextMenu.tabName || activeTabName.value
  if (!name) return
  tabsStore.closeOthers(name)
  contextMenu.visible = false
  const keep = tabsStore.visitedTabs[0]
  if (keep && activeTabName.value !== keep.name) {
    await router.push(keep.fullPath)
  }
}

async function onCloseAll() {
  tabsStore.closeAll()
  contextMenu.visible = false
  await router.push('/dashboard')
}

function hideContextMenu() {
  contextMenu.visible = false
}

onMounted(() => {
  document.addEventListener('click', hideContextMenu)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', hideContextMenu)
})
</script>

<style scoped>
/* 方案 A：浏览器标签页 — 贴底、无描边、激活底边指示条 */
.tags-view {
  position: relative;
  flex-shrink: 0;
  height: 36px;
  /* 底纹取主题主色阶：切换「正常/轻松/警戒」时整条页签栏一起变色，主题变化更直观 */
  background: var(--el-color-primary-light-7);
  border-bottom: 1px solid var(--el-color-primary-light-5);
  padding: 0 12px;
}

.tags-view__scroll {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.tags-view__scroll::-webkit-scrollbar {
  display: none;
}

.tags-view__item {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 160px;
  height: 30px;
  margin-bottom: -1px;
  padding: 0 8px 0 12px;
  font-size: 12px;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  border-radius: 4px 4px 0 0;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  flex-shrink: 0;
}

.tags-view__item:hover {
  color: var(--info);
  background: rgba(var(--primary-rgb), 0.1);
}

.tags-view__item.is-active {
  color: var(--info);
  font-weight: 500;
  background: #fff;
  box-shadow: inset 0 -2px 0 var(--info);
}

.tags-view__item.is-active:hover {
  background: #fff;
}

.tags-view__title {
  overflow: hidden;
  text-overflow: ellipsis;
}

.tags-view__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  font-size: 14px;
  line-height: 1;
  border-radius: 50%;
  color: var(--text-secondary);
  opacity: 0.35;
  transition: opacity 0.15s ease, background 0.15s ease, color 0.15s ease;
}

.tags-view__item:hover .tags-view__close,
.tags-view__item.is-active .tags-view__close {
  opacity: 1;
}

.tags-view__close:hover {
  color: #fff;
  background: var(--info);
  opacity: 1;
}

.tags-view__menu {
  position: fixed;
  z-index: 3000;
  margin: 0;
  padding: 4px 0;
  list-style: none;
  min-width: 120px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}

.tags-view__menu li {
  padding: 6px 14px;
  font-size: 13px;
  color: var(--text-primary, var(--text-primary));
  cursor: pointer;
}

.tags-view__menu li:hover {
  background: rgba(var(--primary-rgb), 0.08);
  color: var(--info);
}
</style>
