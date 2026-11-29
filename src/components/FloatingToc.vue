<!--
 * FloatingToc 悬浮目录（公用组件）
 * 长页面右侧固定目录：点击滚动到 data-toc-key 锚点，随滚动高亮当前项。
 * 使用方式：目标区块加 data-toc-key，传入 items 即可；可选 @select 做展开等前置逻辑。
-->
<template>
  <div class="floating-toc" :class="{ 'is-collapsed': collapsed, 'has-children': hasChildren }" v-show="items.length > 0">
    <!-- 目录标题：点击可收起/展开目录列表 -->
    <div class="floating-toc__title" @click="collapsed = !collapsed">
      <span>{{ title }}</span>
      <el-icon class="floating-toc__arrow" :class="{ 'is-collapsed': collapsed }"><ArrowDown /></el-icon>
    </div>
    <ul v-show="!collapsed" class="floating-toc__list">
      <li v-for="item in items" :key="item.key" class="floating-toc__group">
        <div
          class="floating-toc__item"
          :class="{ 'is-active': item.key === activeKey }"
          @click="handleSelect(item.key)"
        >
          {{ item.label }}
        </div>
        <!-- 股票级子项：缩进展示「股票名称 + AI 状态标签」，点击直达该股票卡片 -->
        <ul v-if="item.children?.length" class="floating-toc__sublist">
          <li
            v-for="child in item.children"
            :key="child.key"
            class="floating-toc__subitem"
            :class="{ 'is-active': child.key === activeKey }"
            @click="handleSelect(child.key)"
          >
            <span class="floating-toc__subname">{{ child.label }}</span>
            <span v-if="child.tag" class="floating-toc__subtag" :class="`is-${child.tag.type}`">{{ child.tag.text }}</span>
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'

/** 目录项：key 对应页面锚点 data-toc-key，label 为显示名 */
export interface FloatingTocItem {
  key: string
  label: string
  /** 子项：股票级目录（缩进展示，仅父项使用） */
  children?: FloatingTocItem[]
  /** 子项 AI 状态标签（仅子项使用；为空则不渲染标签） */
  tag?: { text: string; type: string } | null
}

const props = withDefaults(defineProps<{
  items?: FloatingTocItem[]
  /** 目录标题 */
  title?: string
  /** 滚动容器选择器 */
  scroller?: string
  /** 点击后是否自动滚动到锚点 */
  autoScroll?: boolean
  /** 滚动前延迟（ms），给折叠展开等动画留时间 */
  scrollDelay?: number
  /** 初始是否收起（默认展开，长页面可按需设为收起） */
  defaultCollapsed?: boolean
}>(), {
  items: () => [],
  title: '目录',
  scroller: '.el-main',
  autoScroll: true,
  scrollDelay: 0,
  defaultCollapsed: false,
})

const emit = defineEmits<{
  select: [key: string]
}>()

/** 目录收起状态：初始值由 defaultCollapsed 决定 */
const collapsed = ref(props.defaultCollapsed)

/** 是否存在股票级子项（决定面板是否加宽，避免名称与状态标签挤压） */
const hasChildren = computed(() => props.items.some((i) => i.children?.length))

/** 扁平化后的全部项（含子项）：高亮定位与变更监听都需覆盖子项 */
const flatItems = computed(() => props.items.flatMap((i) => [i, ...(i.children || [])]))

/** 当前高亮模块 key */
const activeKey = ref('')

/** 顶部高亮判定阈值 */
const ACTIVE_THRESHOLD = 120

/**
 * 重新计算当前高亮模块
 * 按锚点在视口中的垂直位置排序后，取「最后一个 top <= 阈值」的模块（首个兜底）
 * 用 DOM 实际位置而非 items 声明顺序，避免模块挪位后目录高亮错位
 */
function updateActive() {
  const scrollEl = document.querySelector(props.scroller)
  if (!scrollEl) return
  let current = flatItems.value[0]?.key || ''
  const positions = flatItems.value
    .map((item) => {
      const el = document.querySelector(`[data-toc-key="${item.key}"]`) as HTMLElement | null
      if (!el) return null
      return { key: item.key, top: el.getBoundingClientRect().top }
    })
    .filter((p): p is { key: string; top: number } => p != null)
    .sort((a, b) => a.top - b.top)

  for (const pos of positions) {
    if (pos.top <= ACTIVE_THRESHOLD) current = pos.key
  }
  activeKey.value = current
}

/** 点击目录项：派发 select，并按配置自动滚动到锚点 */
function handleSelect(key: string) {
  emit('select', key)
  if (!props.autoScroll) return
  const delay = props.scrollDelay || 0
  setTimeout(() => {
    document.querySelector(`[data-toc-key="${key}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, delay)
}

/** 主动刷新高亮（布局变化后由父组件调用） */
function refresh() {
  updateActive()
}

let scrollEl: Element | null = null
function onScroll() {
  updateActive()
}

onMounted(() => {
  scrollEl = document.querySelector(props.scroller)
  if (scrollEl) scrollEl.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  updateActive()
})

onUnmounted(() => {
  if (scrollEl) scrollEl.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})

// 目录项增减或顺序变化后重算高亮（含股票级子项）
watch(() => flatItems.value.map((i) => i.key).join(','), () => {
  updateActive()
})

defineExpose({ refresh })
</script>

<style scoped>
/* 悬浮目录：视口右侧垂直居中固定 */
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
  border: 1px solid var(--border, var(--border));
  padding: 10px 0;
  transition: width 0.2s;
}

.floating-toc.is-collapsed {
  width: 60px;
}

/* 含股票子项时加宽，避免「股票名称 + AI 状态标签」挤压换行（收起态仍保持窄条） */
.floating-toc.has-children:not(.is-collapsed) {
  width: 168px;
}

.floating-toc__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 7px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  border-bottom: 1px solid var(--border, var(--border));
  margin-bottom: 6px;
  cursor: pointer;
  user-select: none;
}

.floating-toc__title:hover {
  color: var(--info, var(--info));
}

.floating-toc.is-collapsed .floating-toc__title {
  justify-content: center;
  padding: 4px 0;
  border-bottom: none;
  margin-bottom: 0;
}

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

/* 股票子项较多时列表内部滚动，避免目录超出视口（仅含子项时启用，普通目录不受影响） */
.floating-toc.has-children .floating-toc__list {
  max-height: 60vh;
  overflow-y: auto;
}

.floating-toc__item {
  padding: 6px 7px;
  font-size: 13px;
  color: var(--text-regular, var(--text-secondary));
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.2s, background 0.2s;
}

.floating-toc__item:hover {
  color: var(--info, var(--info));
  background: rgba(var(--primary-rgb), 0.06);
}

.floating-toc__item.is-active {
  color: var(--info, var(--info));
  font-weight: 600;
  background: rgba(var(--primary-rgb), 0.1);
  border-right: 3px solid var(--info, var(--info));
}

/* ========== 股票级子项 ========== */
.floating-toc__sublist {
  list-style: none;
  margin: 0;
  padding: 0;
}

.floating-toc__subitem {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 7px 4px 14px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  cursor: pointer;
  transition: color 0.2s, background 0.2s;
}

.floating-toc__subitem:hover {
  color: var(--info, var(--info));
  background: rgba(var(--primary-rgb), 0.06);
}

.floating-toc__subitem.is-active {
  color: var(--info, var(--info));
  font-weight: 600;
}

.floating-toc__subname {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* AI 状态标签：小尺寸淡底彩字，与面板内的深色标签区分（目录内以轻量为主） */
.floating-toc__subtag {
  flex-shrink: 0;
  padding: 0 3px;
  font-size: 10px;
  line-height: 15px;
  border-radius: 3px;
}

.floating-toc__subtag.is-success {
  color: var(--success, #1ebf6f);
  background: var(--success-light, #e2f5eb);
}

.floating-toc__subtag.is-warning {
  color: var(--warning, #de9400);
  background: var(--warning-light, #fdf3de);
}

.floating-toc__subtag.is-danger {
  color: var(--danger, #f65159);
  background: var(--danger-light, #feeced);
}

.floating-toc__subtag.is-info {
  color: var(--text-tertiary, #86909c);
  background: var(--border-light, #eaedf1);
}

@media (max-width: 1280px) {
  .floating-toc {
    display: none;
  }
}
</style>
