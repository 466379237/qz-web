import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'

/*
 * 路由结构：
 *   /login             → 公开路由，无布局
 *   / (AppLayout)      → 父布局，含侧边栏菜单 + 顶部导航栏 + 多页签
 *     ├── /dashboard   → 持仓看板
 *     ├── /trades      → 上传记录
 *     ├── /records     → 记录管理（操作记录等）
 *     ├── /plans       → 计划管理（日历 / 定时计划 / 备忘录）
 *     └── /settings    → 系统设置（含用户管理，仅 SUPER_ADMIN）
 */
const routes: RouteRecordRaw[] = [
  // 公开路由：无布局
  { path: '/login', name: 'Login', component: () => import('@/views/login/index.vue'), meta: { public: true } },

  // 认证路由：AppLayout 作为父布局，包裹侧边栏菜单和顶部导航栏
  {
    path: '/',
    component: () => import('@/components/AppLayout.vue'),
    redirect: '/home',
    children: [
      { path: 'home', name: 'Home', component: () => import('@/views/home/index.vue'), meta: { title: '首页' } },
      { path: 'home/weekly-analysis', name: 'HomeWeeklyAnalysis', component: () => import('@/views/home/WeeklyAnalysisDetail.vue'), meta: { title: '周分析报告', noCache: true } },
      { path: 'dashboard', name: 'Dashboard', component: () => import('@/views/dashboard/index.vue'), meta: { title: '持仓看板' } },
      // 股感训练：服务端撮合 + 全量落库，进度/条件单都在后端，刷新不丢，故不进 keep-alive
      { path: 'training', name: 'Training', component: () => import('@/views/training/index.vue'), meta: { title: '股感训练', noCache: true } },
      { path: 'holding-detail', name: 'HoldingDetail', component: () => import('@/views/holding-detail/index.vue'), meta: { title: '持仓详情', noCache: true } },
      { path: 'trades', name: 'Trades', component: () => import('@/views/trades/index.vue'), meta: { title: '上传记录' } },
      {
        path: 'records',
        name: 'RecordsLayout',
        component: () => import('@/views/records/Layout.vue'),
        meta: { title: '记录管理' },
        redirect: '/records/operations',
        children: [
          {
            path: 'operations',
            name: 'RecordOperations',
            component: () => import('@/views/records/Operations.vue'),
            meta: { title: '操作记录' },
          },
          {
            path: 'do-t',
            name: 'RecordDoT',
            component: () => import('@/views/records/do-t/index.vue'),
            meta: { title: '日内做T' },
          },
        ],
      },
      { path: 'stock-pool', redirect: '/stock-pool/stocks' },
      {
        path: 'stock-pool/stocks',
        name: 'StockPoolStocks',
        component: () => import('@/views/stock-pool/index.vue'),
        meta: { title: '股票', securityType: 'STOCK' },
      },
      {
        path: 'stock-pool/cb',
        name: 'StockPoolCb',
        component: () => import('@/views/stock-pool/index.vue'),
        meta: { title: '转债', securityType: 'CB' },
      },
      {
        path: 'stock-pool/etf',
        name: 'StockPoolEtf',
        component: () => import('@/views/stock-pool/index.vue'),
        meta: { title: 'ETF', securityType: 'ETF' },
      },
      {
        path: 'stock-pool/concepts',
        name: 'StockPoolConcepts',
        component: () => import('@/views/stock-pool/concepts/index.vue'),
        meta: { title: '概念板块' },
      },
      {
        path: 'stock-pool/concepts/detail',
        name: 'StockPoolConceptDetail',
        component: () => import('@/views/stock-pool/concepts/ConceptDetail.vue'),
        meta: { title: '概念板块详情', noCache: true },
      },
      { path: 'stock-pool/detail', name: 'StockPoolDetail', component: () => import('@/views/stock-pool/StockDetail.vue'), meta: { title: '股池详情', noCache: true } },
      {
        path: 'plans',
        name: 'PlansLayout',
        component: () => import('@/views/plans/Layout.vue'),
        meta: { title: '计划管理' },
        redirect: '/plans/calendar',
        children: [
          {
            path: 'calendar',
            name: 'PlanCalendar',
            component: () => import('@/views/plans/Calendar.vue'),
            meta: { title: '计划日历' },
          },
          {
            path: 'scheduled',
            name: 'ScheduledPlans',
            component: () => import('@/views/plans/ScheduledPlans.vue'),
            meta: { title: '定时计划' },
          },
          {
            path: 'memos',
            name: 'PlanMemos',
            component: () => import('@/views/plans/Memos.vue'),
            meta: { title: '备忘录' },
          },
        ],
      },
      {
        path: 'investment',
        name: 'InvestmentLayout',
        component: () => import('@/views/investment/Layout.vue'),
        meta: { title: '投资意向' },
        redirect: '/investment/hotspots',
        children: [
          { path: 'hotspots', name: 'InvestmentHotspots', component: () => import('@/views/investment/Hotspots.vue'), meta: { title: '热点风向' } },
          { path: 'sectors', name: 'InvestmentSectors', component: () => import('@/views/investment/Sectors.vue'), meta: { title: '投资板块' } },
          { path: 'events', name: 'InvestmentEvents', component: () => import('@/views/investment/Events.vue'), meta: { title: '关注事件' } },
          { path: 'channels', name: 'InvestmentChannels', component: () => import('@/views/investment/Channels.vue'), meta: { title: '渠道商管理' } },
          { path: 'channels/detail', name: 'InvestmentChannelDetail', component: () => import('@/views/investment/ChannelDetail.vue'), meta: { title: '渠道商股票管理', noCache: true } },
          { path: 'stocks/evaluate', name: 'InvestmentStockEvaluate', component: () => import('@/views/investment/StockEvaluate.vue'), meta: { title: '股票测评' } },
          { path: 'stocks', name: 'InvestmentStocks', component: () => import('@/views/investment/Stocks.vue'), meta: { title: '关注股票' } },
          { path: 'strategies', name: 'InvestmentStrategies', component: () => import('@/views/investment/Strategies.vue'), meta: { title: '战法管理' } },
        ],
      },
      {
        // 复盘管理拆分：日复盘（原复盘列表/新建/个人复盘）+ 周复盘（持仓周度复盘、投资方向）
        // 与「投资意向」同款父 Layout + 具名子路由结构，子路由 name 与组件 name 保持一致（keep-alive include 依赖）
        path: 'reviews',
        name: 'ReviewsLayout',
        component: () => import('@/views/reviews/Layout.vue'),
        meta: { title: '复盘管理' },
        redirect: '/reviews/daily',
        children: [
          { path: 'daily', name: 'ReviewDaily', component: () => import('@/views/reviews/index.vue'), meta: { title: '日复盘' } },
          { path: 'weekly', name: 'ReviewWeekly', component: () => import('@/views/reviews/WeeklyReview.vue'), meta: { title: '周复盘' } },
        ],
      },
      { path: 'reviews/create', name: 'ReviewCreate', component: () => import('@/views/reviews/Create.vue'), meta: { title: '新建复盘' } },
      {
        // 个人复盘拆分多路由改造：父壳具名（tabs 按具名父路由合并为 1 个页签、切环节父壳不重建），
        // 4 个环节为无名子路由（各环节页只加载本环节数据，个股数据仅在 individual 页加载）
        path: 'reviews/personal',
        name: 'ReviewPersonal',
        component: () => import('@/views/reviews/personal/PersonalReviewShell.vue'),
        meta: { title: '个人复盘', noCache: true },
        children: [
          {
            // 默认子路由：兼容旧 URL——?step=channel-confirm 分发到环节1，其余分发到环节2（个股复盘）
            path: '',
            redirect: (to) => ({
              path: `/reviews/personal/${to.query.step === 'channel-confirm' ? 'channel-confirm' : 'individual'}`,
              query: { ...to.query, step: undefined },
            }),
          },
          { path: 'channel-confirm', component: () => import('@/views/reviews/personal/ChannelConfirmPage.vue') },
          { path: 'individual', component: () => import('@/views/reviews/personal/IndividualReviewPage.vue') },
          { path: 'watchlist', component: () => import('@/views/reviews/personal/WatchlistCheckPage.vue') },
          { path: 'channel-check', component: () => import('@/views/reviews/personal/ChannelCheckPage.vue') },
          { path: 'active-etf', component: () => import('@/views/reviews/personal/ActiveEtfCheckPage.vue') },
        ],
      },
      { path: 'reviews/detail', name: 'ReviewDetail', component: () => import('@/views/reviews/Detail.vue'), meta: { title: '复盘详情', noCache: true } },
      { path: 'reviews/channel-holding-check', name: 'ReviewChannelHoldingCheck', component: () => import('@/views/reviews/ChannelHoldingCheckPage.vue'), meta: { title: '渠道商持仓检查', noCache: true } },
      {
        path: 'settings',
        name: 'SettingsLayout',
        component: () => import('@/views/settings/Layout.vue'),
        meta: { title: '系统设置' },
        redirect: '/settings/common',
        children: [
          { path: 'common', name: 'SettingsCommon', component: () => import('@/views/settings/CommonSetting.vue'), meta: { title: '常用设置' } },
          { path: 'pre-trade-review', name: 'SettingsPreTradeReview', component: () => import('@/views/settings/PreTradeReviewSetting.vue'), meta: { title: '交易前复习' } },
          { path: 'data-dict', name: 'SettingsDataDict', component: () => import('@/views/settings/DataDict.vue'), meta: { title: '数据字典' } },
          { path: 'data-dict/detail', name: 'SettingsDataDictDetail', component: () => import('@/views/settings/DataDictDetail.vue'), meta: { title: '字典值管理', noCache: true } },
          {
            path: 'users',
            name: 'SettingsUsers',
            component: () => import('@/views/settings/UserManage.vue'),
            meta: { title: '用户管理', roles: ['SUPER_ADMIN'] },
          },
          {
            path: 'sync',
            name: 'SettingsSync',
            component: () => import('@/views/settings/StockPoolSync.vue'),
            meta: { title: '数据同步', roles: ['SUPER_ADMIN'] },
          },
          {
            path: 'data-sources',
            name: 'SettingsDataSources',
            component: () => import('@/views/settings/DataSourceManage.vue'),
            meta: { title: '数据源管理', roles: ['SUPER_ADMIN'] },
          },
          /*
           * 使用分析：隐藏页 —— 侧边栏菜单刻意不挂，只能手输地址进入。
           * 短别名 /analytics 便于直接敲；权限走能力位 analytics:view
           * （后端 .env 的 ANALYTICS_ALLOWED_USERS 白名单，默认 ljc,admin）。
           */
          {
            path: 'analytics',
            alias: ['/analytics'],
            name: 'SettingsAnalytics',
            component: () => import('@/views/settings/Analytics.vue'),
            meta: { title: '使用分析', perm: 'analytics:view' },
          },
        ],
      },
      {
        path: 'ai',
        name: 'AiLayout',
        component: () => import('@/views/ai/Layout.vue'),
        meta: { title: 'AI 管理' },
        redirect: '/ai/settings',
        children: [
          { path: 'settings', name: 'AiSettings', component: () => import('@/views/ai/AISetting.vue'), meta: { title: 'AI 设置' } },
          { path: 'skills', name: 'AiSkills', component: () => import('@/views/ai/SkillsManage.vue'), meta: { title: 'skills 管理' } },
          // 数据库管理：个人 RAG 知识库（文档入库 + 向量检索，检索能力注册为只读工具 knowledge.search）
          { path: 'rag', name: 'AiRagKnowledge', component: () => import('@/views/ai/RagKnowledge.vue'), meta: { title: '数据库管理' } },
          { path: 'modes', name: 'AiModes', component: () => import('@/views/ai/AiModeList.vue'), meta: { title: 'AI 智能体' } },
          { path: 'modes/detail', name: 'AiModeDetail', component: () => import('@/views/ai/AiModeDetail.vue'), meta: { title: '智能体调试', noCache: true } },
          // AI 工作流注册表：列表 + 编辑入口（工作流/版本节点、run、step trace）
          { path: 'workflows', name: 'AiWorkflowRegistry', component: () => import('@/views/ai/WorkflowRegistry.vue'), meta: { title: 'AI 工作流' } },
          // AI 工具注册清单（只读）：与工作流并列，查看工作流节点可调用的工具能力
          { path: 'tools', name: 'AiToolRegistry', component: () => import('@/views/ai/AiToolRegistry.vue'), meta: { title: 'AI 工具注册' } },
          // AI 执行监控：工作流 / 智能体 / 技能的执行情况、次数、token 消耗与结果（只读，30s 轮询）
          { path: 'monitor', name: 'AiExecutionMonitor', component: () => import('@/views/ai/ExecutionMonitor.vue'), meta: { title: '执行监控' } },
          // AI 工作流审计查询（灰度期可观测入口，只读；支持 ?workflowKey= 预筛选）
          { path: 'workflows/audit-logs', name: 'AiWorkflowAuditLogs', component: () => import('@/views/ai/WorkflowAuditLogs.vue'), meta: { title: 'AI 工作流审计' } },
          // AI 工作流画布编辑器（E1：草稿不影响线上，发布在 E2）
          { path: 'workflows/:idOrKey/editor', name: 'AiWorkflowEditor', component: () => import('@/views/ai/workflow-editor/WorkflowEditor.vue'), meta: { title: 'AI 工作流编辑', noCache: true } },
        ],
      },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

/* 路由守卫：未登录跳转 /login；角色不足跳转 /dashboard */
router.beforeEach(async (to, _from, next) => {
  const authStore = useAuthStore()

  // 公开路由（如 /login）直接放行
  if (to.meta.public) {
    return next()
  }

  // 本地有 token 时，向后端校验是否有效
  if (authStore.token) {
    const isValid = await authStore.verifyToken()
    if (!isValid) {
      return next('/login')
    }

    // 角色校验：meta.roles 存在时必须匹配
    const requiredRoles = to.meta.roles as string[] | undefined
    if (requiredRoles && requiredRoles.length > 0) {
      const role = authStore.user?.role
      if (!role || !requiredRoles.includes(role)) {
        return next('/dashboard')
      }
    }

    // 能力位校验：meta.perm 存在时必须命中用户权限（如隐藏页 analytics:view）
    const requiredPerm = to.meta.perm as string | undefined
    if (requiredPerm && !(authStore.user?.permissions ?? []).includes(requiredPerm)) {
      ElMessage.warning('没有权限访问该页面')
      return next('/settings/common')
    }
    return next()
  }

  // token 无效或无 token，跳转到登录页
  next('/login')
})

export default router
