import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

/*
 * 路由结构：
 *   /login             → 公开路由，无布局
 *   / (AppLayout)      → 父布局，含侧边栏菜单 + 顶部导航栏
 *     ├── /dashboard   → 持仓看板
 *     ├── /trades      → 交易流水
 *     ├── /plans       → 计划管理
 *     └── /settings    → 系统设置
 */
const routes: RouteRecordRaw[] = [
  // 公开路由：无布局
  { path: '/login', name: 'Login', component: () => import('@/views/login/index.vue'), meta: { public: true } },

  // 认证路由：AppLayout 作为父布局，包裹侧边栏菜单和顶部导航栏
  {
    path: '/',
    component: () => import('@/components/AppLayout.vue'),
    redirect: '/dashboard',
    children: [
      { path: 'dashboard', name: 'Dashboard', component: () => import('@/views/dashboard/index.vue'), meta: { title: '持仓看板' } },
      { path: 'holding-detail', name: 'HoldingDetail', component: () => import('@/views/holding-detail/index.vue'), meta: { title: '持仓详情' } },
      { path: 'trades', name: 'Trades', component: () => import('@/views/trades/index.vue'), meta: { title: '上传记录' } },
      { path: 'stock-pool', name: 'StockPool', component: () => import('@/views/stock-pool/index.vue'), meta: { title: '股池管理' } },
      { path: 'stock-pool/detail', name: 'StockPoolDetail', component: () => import('@/views/stock-pool/StockDetail.vue'), meta: { title: '股池详情' } },
      { path: 'plans', name: 'Plans', component: () => import('@/views/plans/index.vue'), meta: { title: '计划管理' } },
      { path: 'reviews', name: 'Reviews', component: () => import('@/views/reviews/index.vue'), meta: { title: '复盘管理' } },
      { path: 'reviews/create', name: 'ReviewCreate', component: () => import('@/views/reviews/Create.vue'), meta: { title: '新建复盘' } },
      { path: 'reviews/personal', name: 'ReviewPersonal', component: () => import('@/views/reviews/PersonalReview.vue'), meta: { title: '个人复盘' } },
      { path: 'reviews/detail', name: 'ReviewDetail', component: () => import('@/views/reviews/Detail.vue'), meta: { title: '复盘详情' } },
      {
        path: 'settings',
        component: () => import('@/views/settings/Layout.vue'),
        meta: { title: '系统设置' },
        redirect: '/settings/common',
        children: [
          { path: 'common', name: 'SettingsCommon', component: () => import('@/views/settings/CommonSetting.vue'), meta: { title: '常用设置' } },
          { path: 'data-dict', name: 'SettingsDataDict', component: () => import('@/views/settings/DataDict.vue'), meta: { title: '数据字典' } },
          { path: 'data-dict/detail', name: 'SettingsDataDictDetail', component: () => import('@/views/settings/DataDictDetail.vue'), meta: { title: '字典值管理' } },
        ],
      },
      {
        path: 'ai',
        component: () => import('@/views/ai/Layout.vue'),
        meta: { title: 'AI 管理' },
        redirect: '/ai/settings',
        children: [
          { path: 'settings', name: 'AiSettings', component: () => import('@/views/ai/AISetting.vue'), meta: { title: 'AI 设置' } },
          { path: 'skills', name: 'AiSkills', component: () => import('@/views/ai/SkillsManage.vue'), meta: { title: 'skills 管理' } },
          { path: 'modes', name: 'AiModes', component: () => import('@/views/ai/AiModeList.vue'), meta: { title: 'AI 模式' } },
          { path: 'modes/detail', name: 'AiModeDetail', component: () => import('@/views/ai/AiModeDetail.vue'), meta: { title: 'AI 模式调试' } },
        ],
      },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

/* 路由守卫：未登录跳转到 /login，已有 token 则向后端校验有效性 */
router.beforeEach(async (to, _from, next) => {
  const authStore = useAuthStore()

  // 公开路由（如 /login）直接放行
  if (to.meta.public) {
    return next()
  }

  // 本地有 token 时，向后端校验是否有效
  if (authStore.token) {
    const isValid = await authStore.verifyToken()
    if (isValid) {
      return next()
    }
  }

  // token 无效或无 token，跳转到登录页
  next('/login')
})

export default router
