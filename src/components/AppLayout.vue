<template>
  <el-container style="min-height: 100vh; height: 100vh;">
    <!-- 侧边栏：Logo 固定，菜单区域可纵向滚动 -->
    <el-aside :width="isCollapse ? '64px' : 'var(--sidebar-width)'" class="app-aside">
      <div class="sidebar-logo" @click="router.push('/home')">
        <svg viewBox="0 0 24 24" width="20" height="20" style="stroke: var(--info); fill: none;">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
        <span v-show="!isCollapse" class="sidebar-logo__text">个人复盘</span>
      </div>
      <div class="sidebar-menu-scroll">
        <el-menu
          :default-active="activeMenu"
          :collapse="isCollapse"
          background-color="var(--sidebar)"
          text-color="var(--sidebar-text)"
          active-text-color="#fff"
          router
          class="sidebar-menu"
        >
          <el-menu-item index="/home"><el-icon><HomeFilled /></el-icon><span>首页</span></el-menu-item>
          <el-menu-item index="/dashboard"><el-icon><Grid /></el-icon><span>持仓看板</span></el-menu-item>
          <el-menu-item index="/training"><el-icon><DataLine /></el-icon><span>股感训练</span></el-menu-item>
          <el-sub-menu index="/records">
            <template #title><el-icon><Document /></el-icon><span>记录管理</span></template>
            <el-menu-item index="/trades"><span>上传记录</span></el-menu-item>
            <el-menu-item index="/records/operations"><span>操作记录</span></el-menu-item>
            <el-menu-item index="/records/do-t"><span>日内做T</span></el-menu-item>
          </el-sub-menu>
          <el-sub-menu index="/stock-pool">
            <template #title><el-icon><Collection /></el-icon><span>股池管理</span></template>
            <el-menu-item index="/stock-pool/stocks"><span>股票</span></el-menu-item>
            <el-menu-item index="/stock-pool/cb"><span>转债</span></el-menu-item>
            <el-menu-item index="/stock-pool/etf"><span>ETF</span></el-menu-item>
            <el-menu-item index="/stock-pool/concepts"><span>概念板块</span></el-menu-item>
          </el-sub-menu>
          <!-- 核心功能与管理功能之间的分隔线 -->
          <el-menu-item index="" disabled class="sidebar-divider-item" />
          <el-sub-menu index="/plans">
            <template #title><el-icon><Calendar /></el-icon><span>计划管理</span></template>
            <el-menu-item index="/plans/calendar"><span>计划日历</span></el-menu-item>
            <el-menu-item index="/plans/scheduled"><span>定时计划</span></el-menu-item>
            <el-menu-item index="/plans/memos"><span>备忘录</span></el-menu-item>
          </el-sub-menu>
          <el-sub-menu index="/investment">
            <template #title><el-icon><TrendCharts /></el-icon><span>投资意向</span></template>
            <el-menu-item index="/investment/hotspots"><span>热点风向</span></el-menu-item>
            <el-menu-item index="/investment/sectors"><span>投资板块</span></el-menu-item>
            <el-menu-item index="/investment/events"><span>关注事件</span></el-menu-item>
            <el-menu-item index="/investment/channels"><span>渠道商管理</span></el-menu-item>
            <el-menu-item index="/investment/stocks"><span>关注股票</span></el-menu-item>
            <el-menu-item index="/investment/strategies"><span>战法管理</span></el-menu-item>
          </el-sub-menu>
          <el-sub-menu index="/settings">
            <template #title><el-icon><Setting /></el-icon><span>系统设置</span></template>
            <el-menu-item index="/settings/common"><span>常用设置</span></el-menu-item>
            <!-- 交易前复习内容维护：ADMIN 只读，SUPER_ADMIN 可写，菜单对全部登录用户可见 -->
            <el-menu-item index="/settings/pre-trade-review"><span>交易前复习</span></el-menu-item>
            <el-menu-item index="/settings/data-dict"><span>数据字典</span></el-menu-item>
            <el-menu-item v-if="authStore.isSuperAdmin" index="/settings/users"><span>用户管理</span></el-menu-item>
            <el-menu-item v-if="authStore.isSuperAdmin" index="/settings/sync"><span>数据同步</span></el-menu-item>
            <el-menu-item v-if="authStore.isSuperAdmin" index="/settings/data-sources"><span>数据源管理</span></el-menu-item>
          </el-sub-menu>
          <el-sub-menu index="/ai">
            <template #title><el-icon><MagicStick /></el-icon><span>AI 管理</span></template>
            <el-menu-item index="/ai/settings"><span>AI 设置</span></el-menu-item>
            <el-menu-item index="/ai/skills"><span>skills 管理</span></el-menu-item>
            <el-menu-item index="/ai/rag"><span>数据库管理</span></el-menu-item>
            <el-menu-item index="/ai/modes"><span>AI 智能体</span></el-menu-item>
            <el-menu-item index="/ai/workflows"><span>AI 工作流</span></el-menu-item>
            <el-menu-item index="/ai/tools"><span>AI 工具注册</span></el-menu-item>
            <el-menu-item index="/ai/monitor"><span>执行监控</span></el-menu-item>
            <el-menu-item index="/ai/workflows/audit-logs"><span>工作流审计</span></el-menu-item>
          </el-sub-menu>
          <!-- 功能与复盘管理之间的分隔线 -->
          <el-menu-item index="" disabled class="sidebar-divider-item" />
          <el-sub-menu index="/reviews">
            <template #title><el-icon><Notebook /></el-icon><span>复盘管理</span></template>
            <el-menu-item index="/reviews/daily"><span>日复盘</span></el-menu-item>
            <el-menu-item index="/reviews/weekly"><span>周复盘</span></el-menu-item>
          </el-sub-menu>
        </el-menu>
      </div>
    </el-aside>

    <el-container style="flex: 1; overflow: hidden;" direction="vertical">
      <!-- 顶部栏：背景与多页签栏同取主题主色阶，切换主题时整块头部一起变色 -->
      <el-header style="background: var(--el-color-primary-light-7); border-bottom: 1px solid var(--el-color-primary-light-5); display: flex; align-items: center; justify-content: space-between; padding: 0 12px; height: 56px; flex-shrink: 0;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <el-icon @click="isCollapse = !isCollapse" style="cursor: pointer; font-size: 18px;"><Fold /></el-icon>
          <h2 style="font-size: 18px; font-weight: 500;">{{ pageTitle }}</h2>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary);">
          <span style="font-size: 12px;">最后更新: {{ lastUpdateTime }}</span>
          <span v-if="authStore.user">{{ authStore.user.username }}</span>
          <el-dropdown>
            <span style="cursor: pointer; display: flex; align-items: center; gap: 4px;">
              <el-avatar :size="32" style="background: var(--info);">{{ authStore.user?.username?.charAt(0) || '管' }}</el-avatar>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="themeDialogVisible = true">主题色</el-dropdown-item>
                <el-dropdown-item @click="passwordDialogVisible = true">修改密码</el-dropdown-item>
                <el-dropdown-item @click="handleLogout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <!-- 多页签栏：已访问页面切换 + 配合 keep-alive 保活 -->
      <TagsView />

      <!-- 内容区：独立滚动（顶栏 56px + 页签 36px） -->
      <el-main style="background: var(--bg-main); padding: 9px 4px; overflow-y: auto; height: calc(100vh - 92px);">
        <router-view v-slot="{ Component }">
          <keep-alive :include="tabsStore.cachedNames">
            <component :is="Component" v-if="Component" :key="viewKey" />
          </keep-alive>
        </router-view>
      </el-main>
    </el-container>

    <!-- 全局提示系统：定时任务执行提醒 + 待办计划定时弹框 -->
    <PlanReminderHost />

    <!-- 做T 盘中提醒：未读提醒轮询 + 右上角通知弹窗 -->
    <TradingAlertHost />

    <!-- 交易前复习遮罩：挂在本布局下，受保护路由刷新/直接访问内页都会校验 -->
    <PreTradeReviewGate />

    <!-- 修改自己的密码 -->
    <el-dialog v-model="passwordDialogVisible" title="修改密码" width="420px" destroy-on-close @closed="resetPasswordForm">
      <el-form ref="passwordFormRef" :model="passwordForm" :rules="passwordRules" label-width="90px">
        <el-form-item label="原密码" prop="oldPassword">
          <el-input v-model="passwordForm.oldPassword" type="password" show-password autocomplete="off" />
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input v-model="passwordForm.newPassword" type="password" show-password autocomplete="off" />
        </el-form-item>
        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input v-model="passwordForm.confirmPassword" type="password" show-password autocomplete="off" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="passwordDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="passwordSubmitting" @click="handleChangePassword">确定</el-button>
      </template>
    </el-dialog>

    <!-- 主题色选择：顶栏快捷入口 -->
    <ThemePickerDialog v-model="themeDialogVisible" />

    <!-- AI 聊天悬浮窗：全站可用 -->
    <ChatWidget />
  </el-container>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import ChatWidget from '@/components/chat/ChatWidget.vue'
import ThemePickerDialog from '@/components/theme/ThemePickerDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useLayoutStore } from '@/stores/layout'
import { useTabsStore } from '@/stores/tabs'
import { useThemeStore } from '@/stores/theme'
import TagsView from '@/components/TagsView.vue'
import PlanReminderHost from '@/components/PlanReminder/PlanReminderHost.vue'
import TradingAlertHost from '@/components/TradingAlert/TradingAlertHost.vue'
import PreTradeReviewGate from '@/components/PreTradeReview/PreTradeReviewGate.vue'
import {
  HomeFilled, Grid, Document,
  Calendar, Setting, Fold, Collection, Notebook, MagicStick, TrendCharts, DataLine,
} from '@element-plus/icons-vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const chatStore = useChatStore()
const layoutStore = useLayoutStore()
const tabsStore = useTabsStore()
const themeStore = useThemeStore()
const isCollapse = ref(false)
/* 主题色弹窗显隐 */
const themeDialogVisible = ref(false)
/* 顶部栏最后更新时间 */
const lastUpdateTime = ref('')

const passwordDialogVisible = ref(false)
const passwordSubmitting = ref(false)
const passwordFormRef = ref<FormInstance>()
const passwordForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})
const passwordRules: FormRules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码长度不能少于 6 位', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== passwordForm.newPassword) {
          callback(new Error('两次输入的密码不一致'))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
}

function resetPasswordForm() {
  passwordForm.oldPassword = ''
  passwordForm.newPassword = ''
  passwordForm.confirmPassword = ''
  passwordFormRef.value?.clearValidate()
}

async function handleChangePassword() {
  if (!passwordFormRef.value) return
  await passwordFormRef.value.validate(async (valid) => {
    if (!valid) return
    passwordSubmitting.value = true
    try {
      await authStore.changePassword({
        oldPassword: passwordForm.oldPassword,
        newPassword: passwordForm.newPassword,
      })
      ElMessage.success('密码修改成功')
      passwordDialogVisible.value = false
    } catch {
      /* 错误已由 request 拦截器提示 */
    } finally {
      passwordSubmitting.value = false
    }
  })
}

const activeMenu = computed(() => {
  const path = route.path
  // 设置/记录/复盘/股池/AI 子路径：用完整路径高亮对应菜单项
  if (path.startsWith('/settings')) return path
  if (path.startsWith('/records')) return path
  if (path.startsWith('/investment')) {
    // 渠道商详情页高亮渠道商管理菜单项
    if (path.startsWith('/investment/channels')) return '/investment/channels'
    return path
  }
  if (path.startsWith('/plans')) return path
  // 复盘管理：日复盘/周复盘按自身路径高亮；新建/个人复盘/详情等子页归属「日复盘」
  if (path.startsWith('/reviews/daily') || path.startsWith('/reviews/weekly')) return path
  if (path.startsWith('/reviews')) return '/reviews/daily'
  if (path.startsWith('/stock-pool')) {
    if (path.startsWith('/stock-pool/concepts')) return '/stock-pool/concepts'
    if (path.startsWith('/stock-pool/cb')) return '/stock-pool/cb'
    if (path.startsWith('/stock-pool/etf')) return '/stock-pool/etf'
    if (path.startsWith('/stock-pool/stocks')) return '/stock-pool/stocks'
    // 详情页：按 query.securityType 高亮对应子菜单，默认股票
    if (path.startsWith('/stock-pool/detail')) {
      const type = String(route.query.securityType || 'STOCK').toUpperCase()
      if (type === 'CB') return '/stock-pool/cb'
      if (type === 'ETF') return '/stock-pool/etf'
      return '/stock-pool/stocks'
    }
    return '/stock-pool/stocks'
  }
  if (path.startsWith('/ai')) return path
  return path
})
/**
 * 顶栏标题：优先展示布局 store 中的动态标题（如个人复盘页跟随股票切换），
 * 为空时回退到路由静态 meta.title，确保其他页面标题不受影响
 */
const pageTitle = computed(() => layoutStore.pageTitle || (route.meta.title as string) || '')

/**
 * AppLayout 直接子路由的 key：用 matched[1].name（Layout 或叶子页）
 * 避免嵌套路由下 route.name 为叶子名导致 Layout 被反复销毁
 */
const viewKey = computed(() => {
  const record = route.matched[1]
  return record?.name ? String(record.name) : route.path
})

function updateTime() {
  const now = new Date()
  lastUpdateTime.value = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`
}

onMounted(() => {
  updateTime()
  tabsStore.addTab(route)
  // 登录后同步后端保存的全系统主题色（失败静默，保留本地缓存主题）
  themeStore.loadFromServer()
})

/* 路由切换时更新时间，并登记页签 */
watch(
  () => route.fullPath,
  () => {
    updateTime()
    tabsStore.addTab(route)
  },
)

async function handleLogout() {
  // 聊天窗数据挂在全局 store 上，退出登录必须显式清空：
  // 否则 SPA 内跳转不会重建 Pinia，下一个账号会看到上一个账号的会话内容
  chatStore.reset()
  await authStore.logout()
  router.push('/login')
}
</script>

<style scoped>
.app-aside {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--sidebar);
  transition: width 0.3s;
  overflow: hidden;
}

.sidebar-logo {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  padding: 9px 8px;
  border-bottom: 1px solid var(--sidebar-divider);
  cursor: pointer;
}

.sidebar-logo__text {
  font-size: 15px;
  color: white;
  font-weight: 500;
  margin-left: 8px;
}

/* 菜单超出视口时可纵向滚动；滚动条隐藏但仍可滚动 */
.sidebar-menu-scroll {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none; /* Firefox */
  -ms-overflow-style: none; /* IE / Edge Legacy */
}

.sidebar-menu-scroll::-webkit-scrollbar {
  width: 0;
  height: 0;
  display: none; /* Chrome / Safari / Edge */
}

.sidebar-menu {
  border-right: none;
}

.sidebar-divider-item {
  height: 1px !important;
  padding: 0 !important;
  background: var(--sidebar-divider) !important;
  cursor: default !important;
  opacity: 1 !important;
}

.el-menu-item.is-active {
  background: rgba(var(--primary-rgb), 0.15) !important;
  border-right: 3px solid var(--info);
}
</style>
