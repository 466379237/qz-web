import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'Login', component: () => import('@/views/login/index.vue'), meta: { public: true } },
  { path: '/', redirect: '/dashboard' },
  { path: '/dashboard', name: 'Dashboard', component: () => import('@/views/dashboard/index.vue'), meta: { title: '持仓看板' } },
  { path: '/trades', name: 'Trades', component: () => import('@/views/trades/index.vue'), meta: { title: '交易流水' } },
  { path: '/signals', name: 'Signals', component: () => import('@/views/signals/index.vue'), meta: { title: '信号中心' } },
  { path: '/sms-records', name: 'SmsRecords', component: () => import('@/views/sms-records/index.vue'), meta: { title: '短信记录' } },
  { path: '/weekly-plans', name: 'WeeklyPlans', component: () => import('@/views/weekly-plans/index.vue'), meta: { title: '周计划管理' } },
  { path: '/channels', name: 'Channels', component: () => import('@/views/channels/index.vue'), meta: { title: '订阅频道' } },
  { path: '/settings', name: 'Settings', component: () => import('@/views/settings/index.vue'), meta: { title: '系统设置' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

/* 路由守卫：未登录跳转到 /login */
router.beforeEach((to, _from, next) => {
  const authStore = useAuthStore()
  if (to.meta.public || authStore.isAuthenticated) {
    next()
  } else {
    next('/login')
  }
})

export default router
