<!--
 * FloatingToc 悬浮目录组件
 * 用于长页面（如个人复盘）的模块快速导航：右侧固定悬浮展示目录，
 * 点击派发 select 事件（展开/滚动由父组件处理），并随页面滚动高亮当前模块
-->
<template>
  <div class="floating-toc" :class="{ 'is-collapsed': collapsed }" v-show="items.length > 0">
    <!-- 目录标题：点击可收起/展开目录列表（避免长时间遮挡右侧内容） -->
    <div class="floating-toc__title" @click="collapsed = !collapsed">
      <span>目录</span>
      <el-icon class="floating-toc__arrow" :class="{ 'is-collapsed': collapsed }"><ArrowDown /></el-icon>
    </div>
    <ul v-show="!collapsed" class="floating-toc__list">
      <li
        v-for="item in items"
        :key="item.key"
        class="floating-toc__item"
        :class="{ 'is-active': item.key === activeKey }"
        @click="$emit('select', item.key)"
      >
        {{ item.label }}
      </li>
    </ul>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'

/** 目录项：key 对应页面锚点的 data-toc-key 属性，label 为目录显示名 */
const props = defineProps({
  items: {
    type: Array,
    default: () => [],
  },
})

defineEmits(['select'])

/** 目录收起状态（点击「目录」标题切换；收起后只保留标题条） */
const collapsed = ref(false)

/** 当前高亮模块 key */
const activeKey = ref('')

/** 顶部高亮判定阈值：模块进入视口顶部（含顶栏下方留白）即视为当前模块 */
const ACTIVE_THRESHOLD = 120

/**
 * 重新计算当前高亮模块
 * 取「最后一个 top <= 阈值」的模块（即首个进入视口顶部区域的模块），无命中时回退首个
 */
function updateActive() {
  const scroller = document.querySelector('.el-main')
  if (!scroller) return
  let current = props.items[0]?.key || ''
  for (const item of props.items) {
    const el = document.querySelector(`[data-toc-key="${item.key}"]`)
    if (!el) continue
    const top = el.getBoundingClientRect().top
    if (top <= ACTIVE_THRESHOLD) current = item.key
  }
  activeKey.value = current
}

/** 主动刷新高亮（供父组件在切换股票、数据加载后调用，卡片高度变化会改变模块位置） */
function refresh() {
  updateActive()
}

let scroller = null
function onScroll() {
  updateActive()
}

onMounted(() => {
  scroller = document.querySelector('.el-main')
  if (scroller) scroller.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  updateActive()
})

onUnmounted(() => {
  if (scroller) scroller.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})

defineExpose({ refresh })
</script>

<style scoped>
/* 悬浮目录：视口右侧垂直居中固定，不受滚动影响 */
.floating-toc {
  position: fixed;
  right: 24px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 100;
  width: 128px;
  background: var(--bg-card, #fff);
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
  border: 1px solid var(--border, #ebeef5);
  padding: 10px 0;
  transition: width 0.2s;
}

/* 收起态：只保留标题条，卡片收窄 */
.floating-toc.is-collapsed {
  width: 60px;
}

/* 目录标题：可点击切换收起/展开 */
.floating-toc__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 14px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
  border-bottom: 1px solid var(--border, #ebeef5);
  margin-bottom: 6px;
  cursor: pointer;
  user-select: none;
}

.floating-toc__title:hover {
  color: var(--info, #387bff);
}

/* 收起态标题：文字居中、去掉分隔线 */
.floating-toc.is-collapsed .floating-toc__title {
  justify-content: center;
  padding: 4px 0;
  border-bottom: none;
  margin-bottom: 0;
}

/* 箭头：收起时旋转 180°（向下箭头变向上） */
.floating-toc__arrow {
  font-size: 12px;
  transition: transform 0.2s;
}

.floating-toc__arrow.is-collapsed {
  transform: rotate(180deg);
}

.floating-toc__list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.floating-toc__item {
  padding: 6px 14px;
  font-size: 13px;
  color: var(--text-regular, #606266);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.2s, background 0.2s;
}

.floating-toc__item:hover {
  color: var(--info, #387bff);
  background: rgba(56, 123, 255, 0.06);
}

/* 当前模块高亮：主题色 + 加粗 */
.floating-toc__item.is-active {
  color: var(--info, #387bff);
  font-weight: 600;
  background: rgba(56, 123, 255, 0.1);
  border-right: 3px solid var(--info, #387bff);
}

/* 窄屏隐藏，避免遮挡内容 */
@media (max-width: 1280px) {
  .floating-toc {
    display: none;
  }
}
</style>
