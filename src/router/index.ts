import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

/*
 * 路由结构：
 *   /login             → 公开路由，无布局
 *   / (AppLayout)      → 父布局，含侧边栏菜单 + 顶部导航栏
 *     ├── /dashboard   → 持仓看板
 *     ├── /trades      → 交易流水
 *     ├── /signals     → 信号中心
 *     ├── /sms-records → 短信记录
 *     ├── /plans       → 计划管理
 *     ├── /channels    → 订阅频道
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
      { path: 'holding-detail/:stockCode', name: 'HoldingDetail', component: () => import('@/views/holding-detail/index.vue'), meta: { title: '持仓详情' } },
      { path: 'trades', name: 'Trades', component: () => import('@/views/trades/index.vue'), meta: { title: '交易流水' } },
      { path: 'signals', name: 'Signals', component: () => import('@/views/signals/index.vue'), meta: { title: '信号中心' } },
      { path: 'sms-records', name: 'SmsRecords', component: () => import('@/views/sms-records/index.vue'), meta: { title: '短信记录' } },
      { path: 'plans', name: 'Plans', component: () => import('@/views/plans/index.vue'), meta: { title: '计划管理' } },
      { path: 'channels', name: 'Channels', component: () => import('@/views/channels/index.vue'), meta: { title: '订阅频道' } },
      {
        path: 'settings',
        component: () => import('@/views/settings/Layout.vue'),
        meta: { title: '系统设置' },
        redirect: '/settings/common',
        children: [
          { path: 'common', name: 'SettingsCommon', component: () => import('@/views/settings/CommonSetting.vue'), meta: { title: '常用设置' } },
          { path: 'data-dict', name: 'SettingsDataDict', component: () => import('@/views/settings/DataDict.vue'), meta: { title: '数据字典' } },
          { path: 'data-dict/:dictKey', name: 'SettingsDataDictDetail', component: () => import('@/views/settings/DataDictDetail.vue'), meta: { title: '字典值管理' } },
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
